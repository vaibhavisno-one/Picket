import { describe, expect, it, vi, beforeEach } from "vitest";
import { ReleaseWatcher } from "./release-watcher.js";

// We mock db to test the Phase 6 classifier integration in diffAndDetectBreakingChanges
const mockDb = vi.hoisted(() => ({
  vendorRelease: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
  },
  apiSurface: {
    findUnique: vi.fn(),
  },
  breakingChange: {
    create: vi.fn().mockResolvedValue({ id: "bc-1" }),
  },
  auditLog: {
    create: vi.fn().mockResolvedValue({ id: "audit-1" }),
  },
}));

vi.mock("@picket/db", () => ({ db: mockDb }));
vi.mock("../utils/logger.js", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    child: vi.fn(function (this: any) { return this; }),
  },
}));

describe("ReleaseWatcher Phase 6 - classifier integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NODE_ENV = "test";
  });

  it("creates breaking changes via classifier for removed + signature + deprecated", async () => {
    const watcher = new ReleaseWatcher();

    const oldSymbols = [
      { name: "OpenAI.chat.completions.create", kind: "method", signature: "(model: string) => void", deprecated: false },
      { name: "OpenAI.Legacy.foo", kind: "method", signature: "() => void", deprecated: false },
      { name: "OpenAI.chat.completions.old", kind: "method", signature: "() => void", deprecated: false },
    ];
    const newSymbols = [
      // signature changed
      { name: "OpenAI.chat.completions.create", kind: "method", signature: "(model_name: string) => void", deprecated: false },
      // old removed, new added not relevant
      // deprecated added
      { name: "OpenAI.chat.completions.old", kind: "method", signature: "() => void", deprecated: true },
    ];

    // Mock DB lookups inside diffAndDetectBreakingChanges
    mockDb.vendorRelease.findUnique
      .mockResolvedValueOnce({ releasedAt: new Date("2025-05-02") }) // currentRelease
      .mockResolvedValueOnce({ changelogText: "## Breaking Changes\n- Renamed model -> model_name" }); // release changelog
    mockDb.vendorRelease.findFirst.mockResolvedValue({ id: "prev-id", releasedAt: new Date("2025-05-01") });
    mockDb.apiSurface.findUnique.mockResolvedValue({ symbols: oldSymbols });

    // newSurface simulates new version extracted
    const newSurface = { version: "2.0.0", symbols: newSymbols };

    await (watcher as any).diffAndDetectBreakingChanges("release-123", "vendor-1", newSurface);

    // Should have created at least 3 breaking changes: removed + signature changed + deprecated
    expect(mockDb.breakingChange.create).toHaveBeenCalled();
    const calls = mockDb.breakingChange.create.mock.calls;

    // Find the removed one
    const removedCall = calls.find((c: any) => c[0].data.symbol === "OpenAI.Legacy.foo");
    expect(removedCall).toBeDefined();
    expect(removedCall![0].data.classification).toBe("breaking");
    expect(removedCall![0].data.confidence).toBeGreaterThanOrEqual(0.9);

    // Signature changed one should be breaking via heuristic (signature change)
    const sigCall = calls.find((c: any) => c[0].data.symbol === "OpenAI.chat.completions.create");
    expect(sigCall).toBeDefined();
    expect(sigCall![0].data.classification).toBe("breaking");
    expect(sigCall![0].data.confidence).toBeGreaterThanOrEqual(0.85);

    // Deprecated one should be unsure and trigger audit log
    const depCall = calls.find((c: any) => c[0].data.symbol === "OpenAI.chat.completions.old");
    expect(depCall).toBeDefined();
    expect(depCall![0].data.classification).toBe("unsure");
  });

  it("handles first release gracefully (no previous surface)", async () => {
    const watcher = new ReleaseWatcher();
    mockDb.vendorRelease.findUnique.mockResolvedValueOnce({ releasedAt: new Date("2025-05-02") });
    mockDb.vendorRelease.findFirst.mockResolvedValue(null); // no previous

    const newSurface = { version: "1.0.0", symbols: [{ name: "X", kind: "method", signature: "() => void" }] };
    await (watcher as any).diffAndDetectBreakingChanges("release-1", "vendor-1", newSurface);
    expect(mockDb.breakingChange.create).not.toHaveBeenCalled();
  });

  it("handles previous release without API surface", async () => {
    const watcher = new ReleaseWatcher();
    mockDb.vendorRelease.findUnique
      .mockResolvedValueOnce({ releasedAt: new Date("2025-05-02") })
      .mockResolvedValueOnce({ changelogText: "" });
    mockDb.vendorRelease.findFirst.mockResolvedValue({ id: "prev", releasedAt: new Date("2025-05-01") });
    mockDb.apiSurface.findUnique.mockResolvedValue(null);

    const newSurface = { version: "1.1.0", symbols: [{ name: "X", kind: "method", signature: "() => void" }] };
    await (watcher as any).diffAndDetectBreakingChanges("release-2", "vendor-1", newSurface);
    expect(mockDb.breakingChange.create).not.toHaveBeenCalled();
  });
});
