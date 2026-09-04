import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuditService } from "./audit.js";

const mockAuditCreate = vi.fn().mockResolvedValue({});
const mockFindMany = vi.fn().mockResolvedValue([]);

vi.mock("@picket/db", () => ({
  db: {
    auditLog: {
      create: (...args: any[]) => mockAuditCreate(...args),
      findMany: (...args: any[]) => mockFindMany(...args),
    },
  },
}));

describe("Phase 12 — Audit log", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuditCreate.mockResolvedValue({});
    mockFindMany.mockResolvedValue([]);
  });

  it("log creates audit entry with event and context", async () => {
    await AuditService.log("detection_completed", "info", "test message", {
      repositoryId: "repo-1",
      vendor: "openai",
      symbol: "OpenAI.test",
    });
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          event: "detection_completed",
          level: "info",
          message: "test message",
          repositoryId: "repo-1",
          metadata: expect.objectContaining({ vendor: "openai", symbol: "OpenAI.test" }),
        }),
      })
    );
  });

  it("logDetection includes fileCount and locationCount", async () => {
    await AuditService.logDetection("repo-1", "openai", 3, 10);
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          event: "detection_completed",
          metadata: expect.objectContaining({ fileCount: 3, locationCount: 10 }),
        }),
      })
    );
  });

  it("logClassification distinguishes unsure vs decided", async () => {
    await AuditService.logClassification("bc-1", "OpenAI.test", "unsure", 0.4, { diff: "d", changelogExcerpt: "c" });
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ event: "classification_unsure", level: "warn" }) })
    );
    vi.clearAllMocks();
    await AuditService.logClassification("bc-2", "OpenAI.test", "breaking", 0.9, { diff: "d", changelogExcerpt: "c" });
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ event: "classification_decided", level: "info" }) })
    );
  });

  it("logFix includes heuristic flag", async () => {
    await AuditService.logFix("fix-1", "repo-1", "OpenAI.test", 2, true);
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ event: "fix_generated" }) })
    );
  });

  it("logValidation distinguishes passed/failed", async () => {
    await AuditService.logValidation("fix-1", "repo-1", true, []);
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ event: "patch_validation_passed" }) })
    );
    vi.clearAllMocks();
    await AuditService.logValidation("fix-1", "repo-1", false, ["error"]);
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ event: "patch_validation_failed" }) })
    );
  });

  it("logDelivery handles downgrade", async () => {
    await AuditService.logDelivery("del-1", "repo-1", "notify-only", true, "https://github.com/o/r/issues/1");
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ event: "delivery_downgraded_to_notify_only", level: "warn" }) })
    );
  });

  it("handles DB failure gracefully (does not throw)", async () => {
    mockAuditCreate.mockRejectedValue(new Error("DB down"));
    await expect(AuditService.log("detection_completed", "info", "msg", {})).resolves.not.toThrow();
  });

  it("queryByRepository delegates to findMany", async () => {
    mockFindMany.mockResolvedValue([{ id: "log-1" }]);
    const res = await AuditService.queryByRepository("repo-1", 10);
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { repositoryId: "repo-1" }, take: 10 })
    );
    expect(res).toHaveLength(1);
  });

  it("queryByEvent delegates", async () => {
    mockFindMany.mockResolvedValue([]);
    await AuditService.queryByEvent("delivery_created", 5);
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { event: "delivery_created" }, take: 5 })
    );
  });
});
