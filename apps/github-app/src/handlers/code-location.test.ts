import { describe, expect, it, vi, beforeEach } from "vitest";
import { queryCodeLocationsHandler } from "./code-location.js";

const dbMock = vi.hoisted(() => ({
  repository: {
    findUnique: vi.fn(),
  },
  vendor: {
    findFirst: vi.fn(),
  },
  codeLocation: {
    findMany: vi.fn(),
  },
}));

vi.mock("@picket/db", () => ({
  db: dbMock,
}));

const loggerMock = vi.hoisted(() => ({
  error: vi.fn(),
}));

vi.mock("../utils/logger.js", () => ({
  logger: loggerMock,
}));

describe("Query API Handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 if repositoryId is missing", async () => {
    const req = { params: {}, query: {} };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    await queryCodeLocationsHandler(req as any, res as any);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "Missing repositoryId parameter" }));
  });

  it("returns 404 if repository does not exist", async () => {
    const req = { params: { repositoryId: "missing-repo" }, query: {} };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    dbMock.repository.findUnique.mockResolvedValue(null);

    await queryCodeLocationsHandler(req as any, res as any);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "Repository not found" }));
  });

  it("queries database and returns matching locations", async () => {
    const req = {
      params: { repositoryId: "repo-id" },
      query: { vendor: "openai", symbol: "chat.completions.create" },
    };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    dbMock.repository.findUnique.mockResolvedValue({ id: "repo-id" });
    dbMock.vendor.findFirst.mockResolvedValue({ id: "openai-vendor-id", name: "openai" });
    dbMock.codeLocation.findMany.mockResolvedValue([
      {
        vendor: { name: "openai" },
        sdkVersion: "6.29.0",
        filePath: "src/service.ts",
        startLine: 10,
        endLine: 15,
        symbolPath: "OpenAI.chat.completions.create",
        callSignature: { model: "gpt-4o" },
        surroundingContext: "client.chat.completions.create({ model: \"gpt-4o\" })",
      },
    ]);

    await queryCodeLocationsHandler(req as any, res as any);

    expect(dbMock.repository.findUnique).toHaveBeenCalledWith({ where: { id: "repo-id" } });
    expect(dbMock.vendor.findFirst).toHaveBeenCalled();
    expect(dbMock.codeLocation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          repositoryId: "repo-id",
          vendorId: "openai-vendor-id",
        }),
      })
    );
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        repositoryId: "repo-id",
        vendor: "openai",
        symbol: "chat.completions.create",
        locations: [
          {
            filePath: "src/service.ts",
            startLine: 10,
            endLine: 15,
            vendor: "openai",
            sdkVersion: "6.29.0",
            symbolPath: "OpenAI.chat.completions.create",
            callSignature: { model: "gpt-4o" },
            surroundingContext: "client.chat.completions.create({ model: \"gpt-4o\" })",
          },
        ],
      })
    );
  });
});
