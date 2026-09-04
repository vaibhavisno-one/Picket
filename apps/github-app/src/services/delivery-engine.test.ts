import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { DeliveryEngine } from "./delivery-engine.js";
import type { FilePatch } from "@picket/shared";

vi.mock("@picket/db", () => ({
  db: {
    repository: { findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    proposedFix: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    delivery: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    breakingChange: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    vendorRelease: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    vendor: { findUnique: vi.fn() },
    installationSettings: { findUnique: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  },
}));

function makePatch(overrides: Partial<FilePatch> = {}): FilePatch {
  const filePath = overrides.filePath ?? "src/app.ts";
  const oldContent = overrides.oldContent ?? `import { OpenAI } from "openai";\nconst client = new OpenAI();\nawait client.completions.create({ prompt: "hi" });`;
  const newContent = overrides.newContent ?? `import { OpenAI } from "openai";\nconst client = new OpenAI();\nawait client.chat.completions.create({ messages: [{ role: "user", content: "hi" }] });`;
  const unifiedDiff = overrides.unifiedDiff ?? `--- a/${filePath}\n+++ b/${filePath}\n@@ -1,3 +1,3 @@\n-prompt\n+messages`;
  return { filePath, oldContent, newContent, unifiedDiff, ...overrides };
}

function createMockOctokit() {
  const mock = {
    rest: {
      repos: {
        getBranch: vi.fn().mockResolvedValue({
          data: {
            commit: {
              sha: "base-commit-sha-abc123",
              commit: { tree: { sha: "base-tree-sha" } },
            },
          },
        }),
      },
      git: {
        getRef: vi.fn().mockRejectedValue({ status: 404 }),
        createRef: vi.fn().mockResolvedValue({}),
        updateRef: vi.fn().mockResolvedValue({}),
        createBlob: vi.fn().mockResolvedValue({ data: { sha: "blob-sha-123" } }),
        createTree: vi.fn().mockResolvedValue({ data: { sha: "new-tree-sha" } }),
        createCommit: vi.fn().mockResolvedValue({ data: { sha: "new-commit-sha" } }),
        getCommit: vi.fn().mockResolvedValue({ data: { tree: { sha: "base-tree-sha" } } }),
      },
      issues: {
        create: vi.fn().mockResolvedValue({ data: { number: 42, html_url: "https://github.com/test/repo/issues/42" } }),
        listForRepo: vi.fn().mockResolvedValue({ data: [] }),
        addLabels: vi.fn().mockResolvedValue({}),
      },
      pulls: {
        create: vi.fn().mockResolvedValue({ data: { number: 99, html_url: "https://github.com/test/repo/pull/99" } }),
        list: vi.fn().mockResolvedValue({ data: [] }),
      },
    },
  };
  return mock as unknown as any;
}

describe("DeliveryEngine — Phase 9", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PICKET_VALIDATOR_USE_LLM = "false";
    process.env.PICKET_FIX_USE_LLM = "false";
    process.env.NODE_ENV = "test";
  });

  afterEach(() => vi.restoreAllMocks());

  describe("decideDeliveryMode", () => {
    it("defaults to notify-only for new installs", () => {
      const d = DeliveryEngine.decideDeliveryMode(null, null);
      expect(d.effectiveMode).toBe("notify-only");
      expect(d.requestedMode).toBe("notify-only");
    });
    it("honors auto-pr when validation passed", () => {
      const repo = { mode: "auto-pr", autoPrEnabled: true };
      const passed = { passed: true, issues: [] };
      const d = DeliveryEngine.decideDeliveryMode(repo, passed);
      expect(d.effectiveMode).toBe("auto-pr");
      expect(d.wasDowngraded).toBe(false);
    });
    it("auto-downgrades to notify-only when validation failed", () => {
      const repo = { mode: "auto-pr", autoPrEnabled: true };
      const failed = { passed: false, issues: ["syntax error"] };
      const d = DeliveryEngine.decideDeliveryMode(repo, failed);
      expect(d.effectiveMode).toBe("notify-only");
      expect(d.wasDowngraded).toBe(true);
      expect(d.reason).toContain("Auto-downgraded");
    });
    it("respects explicit notify-only even when validation passed", () => {
      const repo = { mode: "notify-only", autoPrEnabled: false };
      const passed = { passed: true, issues: [] };
      expect(DeliveryEngine.decideDeliveryMode(repo, passed).effectiveMode).toBe("notify-only");
    });
  });

  describe("markdown builders", () => {
    it("buildIssueTitle contains vendor, symbol, version", () => {
      const title = DeliveryEngine.buildIssueTitle({ vendor: "openai", version: "6.29.0", symbol: "OpenAI.chat.completions.create" });
      expect(title).toContain("openai");
      expect(title).toContain("OpenAI.chat.completions.create");
      expect(title).toContain("6.29.0");
      expect(title.startsWith("[Picket]")).toBe(true);
    });

    it("buildIssueBody contains breaking change summary, affected files, patch collapsed, upgrade button, validation", () => {
      const body = DeliveryEngine.buildIssueBody({
        vendor: "openai",
        version: "6.29.0",
        breakingChange: {
          symbol: "OpenAI.chat.completions.create",
          reason: "Signature changed prompt->messages",
          confidence: 0.92,
          classification: "breaking",
          oldSignature: "(prompt: string)",
          newSignature: "(messages: Message[])",
          evidence: { diff: "Old: prompt New: messages", changelogExcerpt: "Breaking: prompt renamed" },
        },
        patches: [makePatch()],
        codeLocations: [{ filePath: "src/app.ts", symbolPath: "OpenAI.chat.completions.create", startLine: 42, endLine: 45 }],
        repository: { fullName: "test/repo" },
        validationResult: { passed: true, issues: [] },
        wasDowngraded: false,
        effectiveMode: "notify-only",
      });
      expect(body).toContain("openai");
      expect(body).toContain("6.29.0");
      expect(body).toContain("OpenAI.chat.completions.create");
      expect(body).toContain("src/app.ts:42-45");
      expect(body).toContain("Proposed Patch");
      expect(body).toContain("<details>");
      expect(body).toContain("View patch");
      expect(body).toContain("Upgrade to auto-PR");
      expect(body).toContain("Validation");
      expect(body).toContain("picket:ignore");
      // Check that body contains old/new signature and evidence
      expect(body).toContain("prompt");
      expect(body).toContain("messages");
    });

    it("buildIssueBody shows downgrade banner when wasDowngraded", () => {
      const body = DeliveryEngine.buildIssueBody({
        vendor: "openai",
        version: "1.0.0",
        breakingChange: { symbol: "OpenAI.test", reason: "test" },
        patches: [makePatch()],
        codeLocations: [],
        validationResult: { passed: false, issues: ["bad"] },
        wasDowngraded: true,
        downgradeReason: "Auto-downgraded to notify-only: validation failed — bad",
        effectiveMode: "notify-only",
      });
      expect(body).toContain("Auto-downgraded to notify-only");
      expect(body).toContain("bad");
    });

    it("buildPRBody contains test plan, checklist, validation, label hint", () => {
      const body = DeliveryEngine.buildPRBody({
        vendor: "anthropic",
        version: "0.20.0",
        breakingChange: {
          symbol: "Anthropic.messages.create",
          reason: "model param renamed",
          oldSignature: "(model: string)",
          newSignature: "(model_name: string)",
          evidence: { diff: "model -> model_name", changelogExcerpt: "" },
        },
        patches: [makePatch({ filePath: "src/ai.ts" })],
        codeLocations: [{ filePath: "src/ai.ts", symbolPath: "Anthropic.messages.create", startLine: 10, endLine: 12 }],
        validationResult: { passed: true, issues: [] },
        wasDowngraded: false,
      });
      expect(body).toContain("Picket Auto-Fix");
      expect(body).toContain("anthropic");
      expect(body).toContain("Affected Files");
      expect(body).toContain("Test Plan");
      expect(body).toContain("Checklist for Reviewer");
      expect(body).toContain("Validation");
      expect(body).toContain("picket:auto-fix");
      expect(body).toContain("src/ai.ts:10-12");
    });
  });

  describe("mode switching", () => {
    it("updateRepositoryMode persists and audits", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", mode: "notify-only", autoPrEnabled: false });
      (db.repository.update as any).mockResolvedValue({ id: "repo-1", mode: "auto-pr", autoPrEnabled: true });

      const res = await DeliveryEngine.updateRepositoryMode("repo-1", { mode: "auto-pr" });
      expect(res.mode).toBe("auto-pr");
      expect(res.autoPrEnabled).toBe(true);
      expect(db.repository.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "repo-1" }, data: { mode: "auto-pr", autoPrEnabled: true } }));
      expect(db.auditLog.create).toHaveBeenCalled();
    });

    it("updateRepositoryMode throws on invalid mode", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", mode: "notify-only", autoPrEnabled: false });
      await expect(DeliveryEngine.updateRepositoryMode("repo-1", { mode: "invalid" as any })).rejects.toThrow("Invalid mode");
    });

    it("updateRepositoryMode throws if repo not found", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue(null);
      await expect(DeliveryEngine.updateRepositoryMode("missing", { mode: "notify-only" })).rejects.toThrow("not found");
    });

    it("updateInstallationMode persists and audits", async () => {
      const { db } = await import("@picket/db");
      (db.installationSettings.findUnique as any).mockResolvedValue({ id: "set-1", installationId: "inst-1", mode: "notify-only", autoPrEnabled: false });
      (db.installationSettings.update as any).mockResolvedValue({ id: "set-1", mode: "auto-pr", autoPrEnabled: true });
      const res = await DeliveryEngine.updateInstallationMode("inst-1", { mode: "auto-pr" });
      expect(res.mode).toBe("auto-pr");
      expect(db.installationSettings.update).toHaveBeenCalled();
    });
  });

  describe("createDelivery — DB idempotency", () => {
    it("returns existing delivery if fix+repo already exists (idempotent)", async () => {
      const { db } = await import("@picket/db");
      const existing = {
        id: "del-1",
        fixId: "fix-1",
        repositoryId: "repo-1",
        mode: "notify-only",
        status: "delivered",
        githubIssueNumber: 42,
        githubPrNumber: null,
        githubUrl: "https://github.com/test/repo/issues/42",
      };
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-1",
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any)
        .mockResolvedValueOnce(existing) // first call fix+repo check
      ;

      const res = await DeliveryEngine.createDelivery("fix-1", "repo-1", { passed: true, issues: [] });
      expect(res.id).toBe("del-1");
      expect(res.githubIssueNumber).toBe(42);
      expect(db.delivery.create).not.toHaveBeenCalled();
    });

    it("dedupes by breakingChange when same symbol already delivered to repo", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-2-new",
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any)
        .mockResolvedValueOnce(null) // no existing for fix-2-new+repo
        .mockResolvedValueOnce({ id: "del-old", fixId: "fix-1-old", repositoryId: "repo-1", mode: "notify-only", status: "delivered", githubIssueNumber: 10, githubUrl: "https://github.com/test/repo/issues/10", fix: { breakingChangeId: "bc-1" } }); // dup by breakingChange

      const res = await DeliveryEngine.createDelivery("fix-2-new", "repo-1", { passed: true, issues: [] });
      expect(res.id).toBe("del-old");
      expect(db.delivery.create).not.toHaveBeenCalled();
    });

    it("creates new delivery when no dup and returns pending if no octokit", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-new",
        breakingChangeId: "bc-new",
        patch: [makePatch()],
        breakingChange: { id: "bc-new", symbol: "OpenAI.chat.completions.create", reason: "test", confidence: 0.9, classification: "breaking", oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any).mockResolvedValue(null); // no dup by fix+repo, no dup by breakingChange
      (db.delivery.findFirst as any).mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      // Need to mock second dedup call separately: jest mockResolvedValueOnce chain
      // For simplicity, make findFirst always return null for this test via implementation
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-new", mode: "notify-only", status: "pending", githubIssueNumber: null, githubPrNumber: null, githubUrl: null });

      const res = await DeliveryEngine.createDelivery("fix-new", "repo-1", { passed: true, issues: [] });
      expect(res.id).toBe("del-new");
      expect(res.mode).toBe("notify-only");
      expect(res.status).toBe("pending");
      expect(db.delivery.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ fixId: "fix-new", mode: "notify-only" }) }));
    });
  });

  describe("createDelivery — GitHub Issue (notify-only)", () => {
    it("creates GitHub Issue with correct title/body and updates delivery to delivered", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-1",
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.chat.completions.create", reason: "prompt->messages", classification: "breaking", confidence: 0.92, oldSignature: { signature: "(prompt: string)" }, newSignature: { signature: "(messages: Message[])" }, evidence: { diff: "Old prompt New messages", changelogExcerpt: "Breaking: prompt renamed" } },
      });
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-1", mode: "notify-only", status: "pending" });
      (db.delivery.update as any).mockResolvedValue({ id: "del-1", mode: "notify-only", status: "delivered", githubIssueNumber: 42, githubUrl: "https://github.com/test/repo/issues/42" });

      const octokit: any = createMockOctokit();
      const res = await DeliveryEngine.createDelivery("fix-1", "repo-1", { passed: true, issues: [] }, "notify-only", {
        octokit,
        vendorName: "openai",
        version: "6.29.0",
        breakingChange: { symbol: "OpenAI.chat.completions.create", reason: "prompt->messages", confidence: 0.92, classification: "breaking", oldSignature: { signature: "(prompt: string)" }, newSignature: { signature: "(messages: Message[])" }, evidence: { diff: "Old prompt New messages", changelogExcerpt: "Breaking: prompt renamed" } },
        codeLocations: [{ filePath: "src/app.ts", symbolPath: "OpenAI.chat.completions.create", startLine: 42, endLine: 45 }],
      });

      expect(res.githubIssueNumber).toBe(42);
      expect(res.status).toBe("delivered");
      expect(octokit.rest.issues.create).toHaveBeenCalledTimes(1);
      const createArgs = (octokit.rest.issues.create as any).mock.calls[0][0];
      expect(createArgs.owner).toBe("test");
      expect(createArgs.repo).toBe("repo");
      expect(createArgs.title).toContain("openai");
      expect(createArgs.title).toContain("6.29.0");
      expect(createArgs.body).toContain("OpenAI.chat.completions.create");
      expect(createArgs.body).toContain("src/app.ts:42-45");
      expect(createArgs.body).toContain("<details>");
      expect(db.delivery.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "del-1" }, data: expect.objectContaining({ githubIssueNumber: 42, status: "delivered" }) }));
    });

    it("is idempotent at GitHub level — does not create duplicate issue if title already exists", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-dup",
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-dup", mode: "notify-only", status: "pending" });
      (db.delivery.update as any).mockResolvedValue({ id: "del-dup", mode: "notify-only", status: "delivered", githubIssueNumber: 10, githubUrl: "https://github.com/test/repo/issues/10" });

      const octokit: any = createMockOctokit();
      // Simulate existing issue with same title
      (octokit.rest.issues.listForRepo as any).mockResolvedValue({ data: [{ title: "[Picket] Breaking change: openai OpenAI.test v1.0.0", number: 10, html_url: "https://github.com/test/repo/issues/10" }] });
      // The DeliveryEngine will call findExistingIssue which lists and finds match, so create should not be called

      const res = await DeliveryEngine.createDelivery("fix-dup", "repo-1", { passed: true, issues: [] }, "notify-only", {
        octokit,
        vendorName: "openai",
        version: "1.0.0",
        breakingChange: { symbol: "OpenAI.test", reason: "test" },
      });

      expect(octokit.rest.issues.create).not.toHaveBeenCalled();
      expect(res.githubIssueNumber).toBe(10);
      expect(res.githubUrl).toBe("https://github.com/test/repo/issues/10");
    });

    it("auto-downgrades to notify-only (Issue) even when requested auto-pr and validation failed", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "auto-pr", autoPrEnabled: true });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-downgrade",
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-dg", mode: "notify-only", status: "pending" });
      (db.delivery.update as any).mockResolvedValue({ id: "del-dg", mode: "notify-only", status: "delivered", githubIssueNumber: 55, githubUrl: "https://github.com/test/repo/issues/55" });

      const octokit: any = createMockOctokit();
      const res = await DeliveryEngine.createDelivery("fix-downgrade", "repo-1", { passed: false, issues: ["syntax error"] }, "auto-pr", {
        octokit,
        vendorName: "openai",
        version: "1.0.0",
        breakingChange: { symbol: "OpenAI.test", reason: "test" },
      });

      expect(res.mode).toBe("notify-only");
      expect(res.wasDowngraded).toBe(true);
      expect(octokit.rest.issues.create).toHaveBeenCalled();
      expect(octokit.rest.pulls.create).not.toHaveBeenCalled();
    });

    it("handles GitHub Issue creation failure — marks delivery failed", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-fail",
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-fail", mode: "notify-only", status: "pending" });
      (db.delivery.update as any).mockImplementation(async (args: any) => ({ id: args.where.id, mode: "notify-only", status: args.data.status, githubIssueNumber: null }));

      const octokit: any = createMockOctokit();
      (octokit.rest.issues.create as any).mockRejectedValue(new Error("GitHub API rate limited"));

      const res = await DeliveryEngine.createDelivery("fix-fail", "repo-1", { passed: true, issues: [] }, "notify-only", {
        octokit,
        vendorName: "openai",
        version: "1.0.0",
        breakingChange: { symbol: "OpenAI.test", reason: "test" },
      });

      expect(res.status).toBe("failed");
      expect(db.delivery.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "failed", errorMessage: expect.stringContaining("rate limited") }) }));
    });
  });

  describe("createDelivery — GitHub PR (auto-pr)", () => {
    it("creates branch, commits patches, opens PR with label and correct title", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "acme/myapp", defaultBranch: "main", mode: "auto-pr", autoPrEnabled: true });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-pr",
        breakingChangeId: "bc-pr-12345678",
        patch: [makePatch({ filePath: "src/app.ts" }), makePatch({ filePath: "src/lib.ts", oldContent: "old lib", newContent: "new lib" })],
        breakingChange: { id: "bc-pr-12345678", symbol: "OpenAI.chat.completions.create", reason: "prompt->messages", classification: "breaking", confidence: 0.92, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-pr", mode: "auto-pr", status: "pending" });
      (db.delivery.update as any).mockResolvedValue({ id: "del-pr", mode: "auto-pr", status: "delivered", githubPrNumber: 99, githubUrl: "https://github.com/acme/myapp/pull/99" });

      const octokit: any = createMockOctokit();
      const res = await DeliveryEngine.createDelivery("fix-pr", "repo-1", { passed: true, issues: [] }, "auto-pr", {
        octokit,
        vendorName: "openai",
        version: "6.29.0",
        breakingChange: { symbol: "OpenAI.chat.completions.create", reason: "prompt->messages" },
        codeLocations: [{ filePath: "src/app.ts", symbolPath: "OpenAI.chat.completions.create", startLine: 1, endLine: 3 }],
      });

      expect(res.mode).toBe("auto-pr");
      expect(res.githubPrNumber).toBe(99);
      expect(octokit.rest.git.createBlob).toHaveBeenCalledTimes(2);
      expect(octokit.rest.git.createTree).toHaveBeenCalledTimes(1);
      expect(octokit.rest.git.createCommit).toHaveBeenCalledTimes(1);
      expect(octokit.rest.git.createRef).toHaveBeenCalledTimes(1);
      const createRefArgs = (octokit.rest.git.createRef as any).mock.calls[0][0];
      expect(createRefArgs.ref).toMatch(/^refs\/heads\/picket\/fix-openai-6\.29\.0-/);
      expect(octokit.rest.pulls.create).toHaveBeenCalledTimes(1);
      const prArgs = (octokit.rest.pulls.create as any).mock.calls[0][0];
      expect(prArgs.owner).toBe("acme");
      expect(prArgs.repo).toBe("myapp");
      expect(prArgs.base).toBe("main");
      expect(prArgs.title).toContain("openai");
      expect(prArgs.title).toContain("6.29.0");
      expect(prArgs.body).toContain("Validation");
      expect(prArgs.body).toContain("Test Plan");
      expect(octokit.rest.issues.addLabels).toHaveBeenCalledWith(expect.objectContaining({ labels: ["picket:auto-fix"] }));
    });

    it("is idempotent for PR — returns existing PR if branch already has open PR", async () => {
      const { db } = await import("@picket/db");
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "auto-pr", autoPrEnabled: true });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-pr2",
        breakingChangeId: "bc-2",
        patch: [makePatch()],
        breakingChange: { id: "bc-2", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-pr2", mode: "auto-pr", status: "pending" });
      (db.delivery.update as any).mockResolvedValue({ id: "del-pr2", mode: "auto-pr", status: "delivered", githubPrNumber: 77, githubUrl: "https://github.com/test/repo/pull/77" });

      const octokit: any = createMockOctokit();
      (octokit.rest.pulls.list as any).mockResolvedValue({ data: [{ number: 77, html_url: "https://github.com/test/repo/pull/77" }] });

      const res = await DeliveryEngine.createDelivery("fix-pr2", "repo-1", { passed: true, issues: [] }, "auto-pr", {
        octokit,
        vendorName: "openai",
        version: "1.0.0",
        breakingChange: { symbol: "OpenAI.test", reason: "test" },
      });

      expect(octokit.rest.pulls.create).not.toHaveBeenCalled();
      expect(res.githubPrNumber).toBe(77);
    });
  });

  describe("deliverFix", () => {
    it("loads fix + validatorResult and delegates to createDelivery", async () => {
      const { db } = await import("@picket/db");
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-1",
        repositoryId: "repo-1",
        validatorResult: { passed: true, issues: [] },
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
        repository: { id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false },
      });
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.delivery.findFirst as any).mockImplementation(async () => null);
      (db.delivery.create as any).mockResolvedValue({ id: "del-1", mode: "notify-only", status: "pending" });

      const res = await DeliveryEngine.deliverFix("fix-1");
      expect(res.deliveryId).toBe("del-1");
      expect(res.mode).toBe("notify-only");
    });

    it("throws if fix not found", async () => {
      const { db } = await import("@picket/db");
      (db.proposedFix.findUnique as any).mockResolvedValue(null);
      await expect(DeliveryEngine.deliverFix("missing")).rejects.toThrow("not found");
    });
  });

  describe("deliverPendingForRepository", () => {
    it("delivers all pending for repo", async () => {
      const { db } = await import("@picket/db");
      (db.delivery.findMany as any).mockResolvedValue([
        { id: "del-1", fixId: "fix-1", repositoryId: "repo-1", mode: "notify-only", status: "pending", fix: { id: "fix-1", patch: [makePatch()], validatorResult: { passed: true, issues: [] }, breakingChangeId: "bc-1", breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null } } },
      ]);
      (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", defaultBranch: "main", mode: "notify-only", autoPrEnabled: false });
      (db.proposedFix.findUnique as any).mockResolvedValue({
        id: "fix-1",
        breakingChangeId: "bc-1",
        patch: [makePatch()],
        breakingChange: { id: "bc-1", symbol: "OpenAI.test", reason: "test", classification: "breaking", confidence: 0.9, oldSignature: null, newSignature: null, evidence: null },
      });
      (db.delivery.findFirst as any).mockImplementation(async (args: any) => {
        // first dedup by fix+repo: no existing beyond the pending itself? Simulate that we already have pending so findFirst for deliver's first check would find the pending? But we are testing deliverPending which loops and calls createDelivery — createDelivery will find existing (the same pending) and return it without creating duplicate.
        // To allow createDelivery to return pending as existing, we mock findFirst to return the pending for first call
        if (args.where.fixId === "fix-1") return { id: "del-1", fixId: "fix-1", repositoryId: "repo-1", mode: "notify-only", status: "pending", githubIssueNumber: null } as any;
        return null;
      });
      const octokit: any = createMockOctokit();
      // Override to make createDelivery succeed via existing path (no new create)
      const results = await DeliveryEngine.deliverPendingForRepository("repo-1", octokit);
      expect(results).toHaveLength(1);
      expect(results[0].deliveryId).toBe("del-1");
    });
  });
});
