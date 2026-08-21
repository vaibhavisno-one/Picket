import { describe, expect, it, vi, beforeEach } from "vitest";
import { vendorWebhookHandler, manualTriggerHandler } from "./vendor-webhook.js";

const dbMock = vi.hoisted(() => ({
  vendor: {
    findUnique: vi.fn(),
  },
  vendorNotification: {
    create: vi.fn(),
    update: vi.fn(),
  },
  notificationImpact: {
    create: vi.fn(),
    findMany: vi.fn(),
  },
  repositoryVendor: {
    findMany: vi.fn(),
  },
  codeLocation: {
    findMany: vi.fn(),
  },
}));

vi.mock("@picket/db", () => ({
  db: dbMock,
}));

const loggerMock = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  child: vi.fn(() => loggerMock),
}));

vi.mock("../utils/logger.js", () => ({
  logger: loggerMock,
}));

describe("Vendor Webhook Handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VENDOR_WEBHOOK_SECRET = "test-secret";
  });

  const createReq = (body: any, headers: Record<string, string> = {}) => ({
    body,
    headers,
  });

  const createRes = () => {
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    return res;
  };

  it("returns 401 for invalid signature", async () => {
    // Generate a wrong signature with correct length (64 hex chars)
    const crypto = await import("crypto");
    const wrongPayload = { vendor: "openai", version: "1.0.0", breakingChanges: [], extra: "data" };
    const wrongSignature = "sha256=" + crypto.createHmac("sha256", "test-secret").update(JSON.stringify(wrongPayload)).digest("hex");
    
    const req = createReq({ vendor: "openai", version: "1.0.0", breakingChanges: [] }, {
      "x-picket-signature": wrongSignature,
    });
    const res = createRes();

    await vendorWebhookHandler(req as any, res as any);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "Invalid signature" }));
  });

  it("returns 401 for missing signature", async () => {
    const req = createReq({ vendor: "openai", version: "1.0.0", breakingChanges: [] }, {});
    const res = createRes();

    await vendorWebhookHandler(req as any, res as any);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "Invalid signature" }));
  });

  it("returns 404 for unknown vendor", async () => {
    const payload = { vendor: "unknown", version: "1.0.0", breakingChanges: [] };
    const crypto = await import("crypto");
    const signature = "sha256=" + crypto.createHmac("sha256", "test-secret").update(JSON.stringify(payload)).digest("hex");
    
    const req = createReq(payload, { "x-picket-signature": signature });
    const res = createRes();
    
    dbMock.vendor.findUnique.mockResolvedValue(null);

    await vendorWebhookHandler(req as any, res as any);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "Vendor not found" }));
  });

  it("creates notification and returns success for valid payload", async () => {
    const payload = { 
      vendor: "openai", 
      version: "6.29.0", 
      breakingChanges: [{ symbol: "OpenAI.chat.completions.create", oldSignature: {}, newSignature: {}, description: "test" }] 
    };
    const crypto = await import("crypto");
    const signature = "sha256=" + crypto.createHmac("sha256", "test-secret").update(JSON.stringify(payload)).digest("hex");
    
    const req = createReq(payload, { "x-picket-signature": signature });
    const res = createRes();
    
    dbMock.vendor.findUnique.mockResolvedValue({ id: "vendor-id", name: "openai" });
    dbMock.vendorNotification.create.mockResolvedValue({ id: "notification-id" });

    await vendorWebhookHandler(req as any, res as any);

    expect(dbMock.vendorNotification.create).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      notificationId: "notification-id",
    }));
  });
});

describe("Manual Trigger Handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VENDOR_WEBHOOK_SECRET = "test-secret";
  });

  const createReq = (body: any, headers: Record<string, string> = {}) => ({
    body,
    headers,
  });

  const createRes = () => {
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    return res;
  };

  it("returns 401 for invalid admin secret", async () => {
    const req = createReq({ vendor: "openai", version: "1.0.0", breakingChanges: [] }, {
      "x-admin-secret": "wrong-secret",
    });
    const res = createRes();

    await manualTriggerHandler(req as any, res as any);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "Invalid admin secret" }));
  });

  it("creates notification for valid admin secret", async () => {
    const payload = { 
      vendor: "openai", 
      version: "6.29.0", 
      breakingChanges: [] 
    };
    
    const req = createReq(payload, { "x-admin-secret": "test-secret" });
    const res = createRes();
    
    dbMock.vendor.findUnique.mockResolvedValue({ id: "vendor-id", name: "openai" });
    dbMock.vendorNotification.create.mockResolvedValue({ id: "notification-id" });

    await manualTriggerHandler(req as any, res as any);

    expect(dbMock.vendorNotification.create).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      notificationId: "notification-id",
    }));
  });
});