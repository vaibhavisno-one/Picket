import { describe, expect, it, vi, beforeEach } from "vitest";
import { FixGenerator, type FixGeneratorInput } from "./fix-generator.js";

vi.mock("@picket/db", () => ({
  db: {
    proposedFix: { create: vi.fn().mockResolvedValue({ id: "fix-1" }) },
    notificationImpact: { findUnique: vi.fn(), update: vi.fn() },
    codeLocation: { findMany: vi.fn() },
  },
}));

describe("FixGenerator - Phase 7", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PICKET_FIX_USE_LLM = "false";
  });

  function makeInput(overrides: Partial<FixGeneratorInput> = {}): FixGeneratorInput {
    return {
      breakingChange: {
        symbol: "OpenAI.chat.completions.create",
        oldSignature: { signature: '(model: string, prompt: string) => void' },
        newSignature: { signature: '(model: string, messages: Message[]) => void' },
        description: "completions.create deprecated, use chat.completions.create with messages array",
        vendor: "openai",
        version: "4.0.0",
        evidence: { diff: "Old: prompt -> New: messages", changelogExcerpt: "Breaking: completions removed" },
      },
      repository: {
        id: "repo-1",
        fullName: "test/repo",
        defaultBranch: "main",
      },
      codeLocations: [
        {
          filePath: "src/app.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 10,
          endLine: 12,
          surroundingContext: `import { OpenAI } from "openai";
const client = new OpenAI();
const resp = await client.completions.create({
  model: "gpt-3.5-turbo",
  prompt: "Hello"
});`,
          callSignature: { model: "gpt-3.5-turbo", prompt: "Hello" },
        },
      ],
      ...overrides,
    };
  }

  it("heuristic: maps completions.create -> chat.completions.create", async () => {
    const input = makeInput();
    const result = await FixGenerator.generate(input, { useLLM: false });
    expect(result.heuristicUsed).toBe(true);
    expect(result.patches).toHaveLength(1);
    expect(result.patches[0].filePath).toBe("src/app.ts");
    expect(result.patches[0].newContent).toContain("chat.completions.create");
    expect(result.patches[0].newContent).not.toContain("client.completions.create({");
    // should still contain model param
    expect(result.patches[0].newContent).toContain("gpt-3.5-turbo");
    expect(result.patches[0].unifiedDiff).toContain("chat.completions.create");
    expect(result.explanation).toContain("OpenAI.chat.completions.create");
  });

  it("heuristic: maps prompt -> messages array", async () => {
    const input = makeInput();
    const result = await FixGenerator.generate(input, { useLLM: false });
    // prompt should be replaced with messages
    expect(result.patches[0].newContent).toContain("messages:");
    expect(result.patches[0].newContent).toContain('role');
    expect(result.patches[0].newContent).not.toMatch(/prompt:\s*"Hello"/);
    expect(result.explanation).toContain("Affected");
  });

  it("groups multi-file code locations into separate patches", async () => {
    const input = makeInput({
      codeLocations: [
        {
          filePath: "src/a.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 5,
          endLine: 5,
          surroundingContext: `import { OpenAI } from "openai";\nconst c = new OpenAI();\nc.completions.create({ prompt: "hi" })`,
          callSignature: { prompt: "hi" },
        },
        {
          filePath: "src/b.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 10,
          endLine: 12,
          surroundingContext: `import { OpenAI } from "openai";\nconst c = new OpenAI();\nc.completions.create({ prompt: "hello" })`,
          callSignature: { prompt: "hello" },
        },
        {
          filePath: "src/a.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 20,
          endLine: 22,
          surroundingContext: `import { OpenAI } from "openai";\nconst c = new OpenAI();\nc.completions.create({ prompt: "hi" })`, // same file duplicate context will be merged via grouping
          callSignature: { prompt: "hi" },
        },
      ],
    });
    // Provide fileContents to ensure grouping uses full file per path, not per location
    const fileContents = new Map<string, string>([
      ["src/a.ts", `import { OpenAI } from "openai";\nconst c = new OpenAI();\nc.completions.create({ prompt: "hi" })\nc.completions.create({ prompt: "second" })`],
      ["src/b.ts", `import { OpenAI } from "openai";\nconst c = new OpenAI();\nc.completions.create({ prompt: "hello" })`],
    ]);
    const result = await FixGenerator.generate({ ...input, fileContents }, { useLLM: false });
    // Should produce 2 patches (one per file), not 3
    expect(result.patches).toHaveLength(2);
    expect(result.patches.map((p) => p.filePath).sort()).toEqual(["src/a.ts", "src/b.ts"]);
    expect(result.fileCount).toBe(2);
    expect(result.locationCount).toBe(3);
    // Each patch should contain chat.completions
    for (const p of result.patches) {
      expect(p.newContent).toContain("chat.completions.create");
      expect(p.unifiedDiff).toContain("chat.completions.create");
    }
  });

  it("uses surroundingContext when fileContents not provided (fallback)", async () => {
    const input = makeInput({
      codeLocations: [
        {
          filePath: "src/only.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 2,
          endLine: 2,
          surroundingContext: `const x = 1;\nawait client.completions.create({ prompt: "x" })\nconst y = 2;`,
          callSignature: {},
        },
      ],
    });
    const result = await FixGenerator.generate(input, { useLLM: false });
    expect(result.patches).toHaveLength(1);
    expect(result.patches[0].newContent).toContain("chat.completions.create");
  });

  it("generic param rename: temperature -> temp", async () => {
    const input = makeInput({
      breakingChange: {
        symbol: "OpenAI.chat.completions.create",
        oldSignature: "(model: string, temperature: number) => void",
        newSignature: "(model: string, temp: number) => void",
        description: "renamed temperature to temp",
        vendor: "openai",
        version: "4.0.1",
      },
      codeLocations: [
        {
          filePath: "src/app.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 3,
          endLine: 3,
          surroundingContext: `await client.chat.completions.create({ model: "gpt-4", temperature: 0.9 })`,
          callSignature: { model: "gpt-4", temperature: 0.9 },
        },
      ],
    });
    const result = await FixGenerator.generate(input, { useLLM: false });
    expect(result.patches[0].newContent).toContain("temp:");
    expect(result.patches[0].newContent).not.toContain("temperature:");
    expect(result.patches[0].unifiedDiff).toContain("temp");
  });

  it("buildPrompt includes vendor few-shot and file contexts", () => {
    const input = makeInput();
    const byFile = FixGenerator.groupByFile(input.codeLocations);
    const fileContents = new Map<string, string>([["src/app.ts", input.codeLocations[0].surroundingContext]]);
    const prompt = FixGenerator.buildPrompt(input, fileContents, byFile);
    // Should contain vendor, symbol, few-shot example title
    expect(prompt).toContain("openai");
    expect(prompt).toContain("OpenAI.chat.completions.create");
    expect(prompt).toContain("completions.create → chat.completions.create");
    expect(prompt).toContain("prompt → messages");
    expect(prompt).toContain("src/app.ts");
    expect(prompt).toContain("Few-shot patterns");
    expect(prompt).toContain("Affected files");
  });

  it("python file handling: prompt= -> messages", async () => {
    const input = makeInput({
      breakingChange: {
        symbol: "OpenAI.chat.completions.create",
        oldSignature: `(prompt: string)`,
        newSignature: `(messages: Message[])`,
        description: "prompt to messages",
        vendor: "openai",
      },
      codeLocations: [
        {
          filePath: "app.py",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 5,
          endLine: 5,
          surroundingContext: `from openai import OpenAI\nclient = OpenAI()\nclient.chat.completions.create(prompt="hello")`,
          callSignature: { prompt: "hello" },
        },
      ],
    });
    const result = await FixGenerator.generate(input, { useLLM: false });
    expect(result.patches[0].newContent).toContain("messages=");
    expect(result.patches[0].filePath).toBe("app.py");
  });

  it("anthropic Bearer prefix heuristic", async () => {
    const input = makeInput({
      breakingChange: {
        symbol: "Anthropic.Anthropic",
        oldSignature: `Anthropic({ apiKey: string })`,
        newSignature: `Anthropic({ apiKey: string })`, // Bearer required in header
        description: "auth header now requires 'Bearer ' prefix",
        vendor: "anthropic",
        evidence: { diff: "", changelogExcerpt: "Bearer prefix" },
      },
      codeLocations: [
        {
          filePath: "src/auth.ts",
          symbolPath: "Anthropic.Anthropic",
          startLine: 2,
          endLine: 2,
          surroundingContext: `const client = new Anthropic({ apiKey: "sk-ant-123" });\nheaders = { "x-api-key": "sk-ant-123" }`,
          callSignature: {},
        },
      ],
    });
    const result = await FixGenerator.generate(input, { useLLM: false });
    // Should add Bearer
    expect(result.patches[0].newContent).toContain("Bearer");
  });

  it("explanation mentions symbol, vendor, file counts", async () => {
    const input = makeInput();
    const result = await FixGenerator.generate(input, { useLLM: false });
    expect(result.explanation).toMatch(/OpenAI\.chat\.completions\.create/);
    expect(result.explanation).toMatch(/Affected .* call site/);
    expect(result.explanation).toMatch(/file/);
  });

  it("empty codeLocations returns no patches with informative explanation", async () => {
    const input = makeInput({ codeLocations: [] });
    const result = await FixGenerator.generate(input, { useLLM: false });
    expect(result.patches).toHaveLength(0);
    expect(result.explanation).toContain("No code locations");
    expect(result.fileCount).toBe(0);
  });

  it("shouldUseLLM respects env", () => {
    process.env.PICKET_FIX_USE_LLM = "true";
    expect(FixGenerator.shouldUseLLM()).toBe(true);
    process.env.PICKET_FIX_USE_LLM = "false";
    expect(FixGenerator.shouldUseLLM()).toBe(false);
    delete process.env.PICKET_FIX_USE_LLM;
    process.env.NODE_ENV = "test";
    expect(FixGenerator.shouldUseLLM()).toBe(false);
  });

  it("groupByFile groups correctly", () => {
    const locs: any[] = [
      { filePath: "a.ts", symbolPath: "x" },
      { filePath: "b.ts", symbolPath: "x" },
      { filePath: "a.ts", symbolPath: "y" },
    ];
    const grouped = FixGenerator.groupByFile(locs);
    expect(grouped.size).toBe(2);
    expect(grouped.get("a.ts")?.length).toBe(2);
    expect(grouped.get("b.ts")?.length).toBe(1);
  });

  it("generateUnifiedDiff produces valid unified diff", async () => {
    const input = makeInput({
      codeLocations: [
        {
          filePath: "src/diff.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 1,
          endLine: 1,
          surroundingContext: "line1\nold line\nline3",
          callSignature: {},
        },
      ],
      fileContents: new Map([["src/diff.ts", "line1\nold line\nline3"]]),
    });
    // Mock fileContents via input
    const result = await FixGenerator.generate(input, { useLLM: false });
    // Since heuristic will try to change completions, but this file doesn't contain it, it will fallback to TODO patch
    // Let's use a file that will actually change
    const input2 = makeInput({
      codeLocations: [
        {
          filePath: "src/diff2.ts",
          symbolPath: "OpenAI.chat.completions.create",
          startLine: 1,
          endLine: 1,
          surroundingContext: `await client.completions.create({ prompt: "hi" })`,
          callSignature: {},
        },
      ],
      fileContents: new Map([["src/diff2.ts", `await client.completions.create({ prompt: "hi" })`]]),
    });
    const result2 = await FixGenerator.generate(input2, { useLLM: false });
    expect(result2.patches[0].unifiedDiff).toMatch(/--- a\/src\/diff2\.ts/);
    expect(result2.patches[0].unifiedDiff).toMatch(/\+\+\+ b\/src\/diff2\.ts/);
    expect(result2.patches[0].unifiedDiff).toMatch(/@@/);
  });
});
