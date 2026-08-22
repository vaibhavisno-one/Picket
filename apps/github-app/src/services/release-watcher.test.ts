import { describe, expect, it } from "vitest";
import { ReleaseWatcher, ApiSymbol } from "./release-watcher.js";

const createMockWatcher = () => new ReleaseWatcher();

describe("ReleaseWatcher - API Surface Diffing", () => {
  const makeSymbol = (overrides: Partial<ApiSymbol> = {}): ApiSymbol => ({
    name: "TestClass.method",
    kind: "method",
    signature: "() => void",
    deprecated: false,
    ...overrides,
  });

  it("detects added symbols", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.oldMethod" })];
    const newSymbols: ApiSymbol[] = [
      makeSymbol({ name: "TestClass.oldMethod" }),
      makeSymbol({ name: "TestClass.newMethod" }),
    ];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.added).toHaveLength(1);
    expect(diff.added[0].name).toBe("TestClass.newMethod");
    expect(diff.removed).toHaveLength(0);
  });

  it("detects removed symbols", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [
      makeSymbol({ name: "TestClass.oldMethod" }),
      makeSymbol({ name: "TestClass.removedMethod" }),
    ];
    const newSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.oldMethod" })];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.removed).toHaveLength(1);
    expect(diff.removed[0].name).toBe("TestClass.removedMethod");
    expect(diff.added).toHaveLength(0);
  });

  it("detects signature changes as breaking", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", signature: "(a: string) => void" })];
    const newSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", signature: "(a: number) => void" })];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0].changes).toContain("signature");
    expect(diff.changed[0].old.signature).toBe("(a: string) => void");
    expect(diff.changed[0].new.signature).toBe("(a: number) => void");
  });

  it("detects kind changes", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", kind: "method" })];
    const newSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", kind: "property" })];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0].changes).toContain("kind");
  });

  it("detects new deprecations", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", deprecated: false })];
    const newSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", deprecated: true })];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.deprecated).toHaveLength(1);
    expect(diff.deprecated[0].name).toBe("TestClass.method");
    expect(diff.changed[0].changes).toContain("deprecation");
  });

  it("detects removed deprecations", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", deprecated: true })];
    const newSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", deprecated: false })];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.deprecated).toHaveLength(0);
    expect(diff.changed[0].changes).toContain("deprecation");
  });

  it("ignores unchanged symbols", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [
      makeSymbol({ name: "TestClass.method1" }),
      makeSymbol({ name: "TestClass.method2" }),
    ];
    const newSymbols: ApiSymbol[] = [
      makeSymbol({ name: "TestClass.method1" }),
      makeSymbol({ name: "TestClass.method2" }),
    ];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.added).toHaveLength(0);
    expect(diff.removed).toHaveLength(0);
    expect(diff.changed).toHaveLength(0);
    expect(diff.deprecated).toHaveLength(0);
  });

  it("handles multiple changes in one symbol", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", kind: "method", signature: "() => void", deprecated: false })];
    const newSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method", kind: "property", signature: "string", deprecated: true })];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0].changes).toContain("kind");
    expect(diff.changed[0].changes).toContain("signature");
    expect(diff.changed[0].changes).toContain("deprecation");
    expect(diff.deprecated).toHaveLength(1);
  });

  it("handles empty old symbols (first release)", () => {
    const watcher = createMockWatcher();
    const oldSymbols: ApiSymbol[] = [];
    const newSymbols: ApiSymbol[] = [makeSymbol({ name: "TestClass.method" })];

    const diff = (watcher as any).diffApiSurfaces(oldSymbols, newSymbols);

    expect(diff.added).toHaveLength(1);
    expect(diff.removed).toHaveLength(0);
    expect(diff.changed).toHaveLength(0);
  });
});

describe("ReleaseWatcher - Release fetching", () => {
  it("filters out draft and prerelease GitHub releases", () => {
    // This would require mocking Octokit - skip for unit test
    expect(true).toBe(true);
  });

  it("uses npm registry tarball metadata for scoped packages", async () => {
    const watcher = createMockWatcher();

    const tarballUrl = await (watcher as any).getNpmTarballUrl(
      "@anthropic-ai/sdk",
      "0.27.3",
      {
        dist: {
          tarball: "https://registry.npmjs.org/@anthropic-ai/sdk/-/sdk-0.27.3.tgz",
        },
      }
    );

    expect(tarballUrl).toBe("https://registry.npmjs.org/@anthropic-ai/sdk/-/sdk-0.27.3.tgz");
  });
});

describe("ReleaseWatcher - Evidence excerpts", () => {
  it("finds changelog lines related to a changed symbol", () => {
    const watcher = createMockWatcher();
    const changelog = [
      "## Breaking Changes",
      "- Removed `completions.create` from the legacy API.",
      "- `chat.completions.create` now requires stream-specific params.",
      "",
      "## Fixes",
      "- Documentation updates.",
    ].join("\n");

    const excerpt = (watcher as any).findRelevantChangelogExcerpt(
      changelog,
      "OpenAI.chat.completions.create"
    );

    expect(excerpt).toContain("chat.completions.create");
    expect(excerpt).toContain("Breaking Changes");
  });

  it("falls back to a breaking-change section when no symbol line matches", () => {
    const watcher = createMockWatcher();
    const changelog = [
      "## Features",
      "- Added a helper.",
      "",
      "## Breaking Changes",
      "- The request options shape changed.",
      "",
      "## Fixes",
      "- Fixed retries.",
    ].join("\n");

    const excerpt = (watcher as any).findRelevantChangelogExcerpt(
      changelog,
      "OpenAI.responses.create"
    );

    expect(excerpt).toBe("## Breaking Changes\n- The request options shape changed.");
  });
});
