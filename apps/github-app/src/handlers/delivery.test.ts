import { describe, it, expect, vi, beforeEach } from "vitest";
import { updateRepositoryModeHandler, getRepositoryModeHandler } from "./delivery.js";

vi.mock("@picket/db", () => ({
  db: {
    repository: { findUnique: vi.fn(), update: vi.fn() },
    installationSettings: { findUnique: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  },
}));

vi.mock("../services/delivery-engine.js", async () => {
  const actual = await vi.importActual("../services/delivery-engine.js");
  return {
    ...actual,
    DeliveryEngine: {
      ...(actual as any).DeliveryEngine,
      updateRepositoryMode: vi.fn().mockResolvedValue({ id: "repo-1", mode: "auto-pr", autoPrEnabled: true }),
      updateInstallationMode: vi.fn(),
    },
  };
});

describe("delivery handlers — Phase 9 mode switching", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VENDOR_WEBHOOK_SECRET = "test-secret";
  });

  it("updateRepositoryModeHandler rejects invalid mode", async () => {
    const req: any = {
      params: { repositoryId: "repo-1" },
      body: { mode: "invalid" },
      headers: { "x-admin-secret": "test-secret" },
    };
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    await updateRepositoryModeHandler(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.stringContaining("Invalid mode") }));
  });

  it("updateRepositoryModeHandler requires admin secret", async () => {
    const req: any = {
      params: { repositoryId: "repo-1" },
      body: { mode: "auto-pr" },
      headers: { "x-admin-secret": "wrong" },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await updateRepositoryModeHandler(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it("getRepositoryModeHandler returns repo mode when authorized", async () => {
    const { db } = await import("@picket/db");
    (db.repository.findUnique as any).mockResolvedValue({ id: "repo-1", fullName: "test/repo", mode: "notify-only", autoPrEnabled: false });
    const req: any = { params: { repositoryId: "repo-1" }, headers: { "x-admin-secret": "test-secret" } };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    // Need to mock json response capturing
    res.json = vi.fn((data) => data);
    res.status = vi.fn().mockReturnValue(res);
    await getRepositoryModeHandler(req, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ repository: expect.objectContaining({ mode: "notify-only" }) }));
  });
});
