import { beforeEach, describe, expect, it, vi } from "vitest";
import { DependencyDetector } from "./dependency-detector.js";

const dbMock = vi.hoisted(() => ({
  repository: {
    update: vi.fn(),
  },
  vendor: {
    findUnique: vi.fn(),
  },
  repositoryVendor: {
    upsert: vi.fn(),
  },
  codeLocation: {
    deleteMany: vi.fn(),
    create: vi.fn(),
  },
  $transaction: vi.fn().mockImplementation((callback) => callback(dbMock)),
}));

const loggerMock = vi.hoisted(() => ({
  child: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  debug: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@picket/db", () => ({
  db: dbMock,
}));

vi.mock("../utils/logger.js", () => ({
  logger: {
    ...loggerMock,
    child: vi.fn(() => loggerMock),
  },
}));

vi.mock("./vendor-registry.js", () => ({
  VendorRegistry: {
    getByName: vi.fn((name: string) =>
      name === "openai"
        ? {
            name: "openai",
            displayName: "OpenAI",
            packageNames: ["openai"],
            repoUrl: "https://github.com/openai/openai-node",
            releaseSources: {},
          }
        : undefined
    ),
    getByPackageName: vi.fn((packageName: string) =>
      packageName === "openai"
        ? {
            name: "openai",
            displayName: "OpenAI",
            packageNames: ["openai"],
            repoUrl: "https://github.com/openai/openai-node",
            releaseSources: {},
          }
        : undefined
    ),
  },
}));

describe("DependencyDetector", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    dbMock.vendor.findUnique.mockResolvedValue({ id: "openai-vendor-id", name: "openai" });
    dbMock.repositoryVendor.upsert.mockResolvedValue({});
    dbMock.repository.update.mockResolvedValue({});
  });

  it("detects vendor dependencies from nested package.json manifests", async () => {
    const packageJson = JSON.stringify({
      dependencies: {
        express: "^4.18.2",
        openai: "^6.29.0",
      },
    });

    const octokit = {
      rest: {
        git: {
          getTree: vi.fn().mockResolvedValue({
            data: {
              tree: [
                { type: "blob", path: "README.md" },
                { type: "blob", path: "backend/package.json" },
                { type: "blob", path: "backend/node_modules/openai/package.json" },
              ],
            },
          }),
          getCommit: vi.fn().mockResolvedValue({
            data: { tree: { sha: "abc123treesha" } },
          }),
        },
        repos: {
          getBranch: vi.fn().mockResolvedValue({
            data: { commit: { sha: "abc123commitsha" } },
          }),
          getContent: vi.fn().mockResolvedValue({
            data: {
              content: Buffer.from(packageJson).toString("base64"),
            },
          }),
        },
      },
    };

    const detector = new DependencyDetector(octokit as any);
    const detected = await detector.detectAndStore("repository-id", "installation-id", "vaibhavisno-one", "IITR", "main");

    expect(detected).toEqual([{ vendor: "openai", packageName: "openai", version: "^6.29.0" }]);
    expect(octokit.rest.repos.getContent).toHaveBeenCalledWith({
      owner: "vaibhavisno-one",
      repo: "IITR",
      path: "backend/package.json",
      ref: "main",
    });
    expect(dbMock.repositoryVendor.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          repositoryId_vendorId: {
            repositoryId: "repository-id",
            vendorId: "openai-vendor-id",
          },
        },
        create: expect.objectContaining({
          repositoryId: "repository-id",
          vendorId: "openai-vendor-id",
          version: "^6.29.0",
        }),
      })
    );
  });
});
