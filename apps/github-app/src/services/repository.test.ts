import { beforeEach, describe, expect, it, vi } from "vitest";
import { RepositoryService } from "./repository.js";

const dbMock = vi.hoisted(() => ({
  installation: {
    upsert: vi.fn(),
    findUnique: vi.fn(),
  },
  installationSettings: {
    upsert: vi.fn(),
    findUnique: vi.fn(),
  },
  repository: {
    upsert: vi.fn(),
    deleteMany: vi.fn(),
    findUnique: vi.fn(),
  },
  repositoryVendor: {
    findMany: vi.fn(),
  },
  codeLocation: {
    deleteMany: vi.fn(),
    create: vi.fn(),
  },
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

vi.mock("./dependency-detector.js", () => ({
  DependencyDetector: vi.fn().mockImplementation(() => ({
    detectAndStore: vi.fn().mockResolvedValue([]),
  })),
}));

describe("RepositoryService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    dbMock.installation.upsert.mockResolvedValue({ id: "installation-row-id" });
    dbMock.installation.findUnique.mockResolvedValue({ id: "installation-row-id" });
    dbMock.installationSettings.upsert.mockResolvedValue({});
    dbMock.installationSettings.findUnique.mockResolvedValue({
      mode: "notify-only",
      autoPrEnabled: false,
    });
    dbMock.repository.upsert.mockResolvedValue({});
    dbMock.repository.findUnique.mockResolvedValue({
      id: "repo-row-id",
      defaultBranch: "main",
    });
    dbMock.repositoryVendor.findMany.mockResolvedValue([
      { vendor: { name: "openai", id: "openai-vendor-id" }, version: "6.0.0" },
    ]);
  });

  it("creates a missing installation before storing repositories from an add event", async () => {
    const service = new RepositoryService();
    const context = {
      payload: {
        installation: {
          id: 152680187,
          account: {
            id: 123,
            login: "vaibhavisno-one",
            type: "User",
          },
          target_type: "User",
          permissions: {
            contents: "read",
            issues: "write",
            metadata: "read",
            pull_requests: "write",
          },
          events: ["installation_repositories", "push"],
          suspended_at: null,
          created_at: "2026-08-10T16:00:00.000Z",
          updated_at: "2026-08-10T16:00:00.000Z",
        },
        repositories_added: [
          {
            id: 987,
            name: "Picket",
            full_name: "vaibhavisno-one/Picket",
            private: true,
          },
        ],
      },
      octokit: {
        request: vi.fn().mockResolvedValue({
          data: {
            default_branch: "main",
            language: "TypeScript",
          },
        }),
      },
    };

    await service.handleRepositoriesAdded(context as any);

    expect(dbMock.installation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { githubInstallationId: "152680187" },
      })
    );
    expect(dbMock.installationSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { installationId: "installation-row-id" },
      })
    );
    expect(dbMock.repository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          installationId_githubRepoId: {
            installationId: "installation-row-id",
            githubRepoId: "987",
          },
        },
        create: expect.objectContaining({
          installationId: "installation-row-id",
          fullName: "vaibhavisno-one/Picket",
          defaultBranch: "main",
          language: "TypeScript",
        }),
      })
    );
  });

  it("skips repository removal when the installation is not stored locally", async () => {
    dbMock.installation.findUnique.mockResolvedValue(null);

    const service = new RepositoryService();
    const context = {
      payload: {
        installation: {
          id: 152680187,
        },
        repositories_removed: [
          {
            id: 987,
            name: "Picket",
            full_name: "vaibhavisno-one/Picket",
            private: true,
          },
        ],
      },
    };

    await expect(service.handleRepositoriesRemoved(context as any)).resolves.toBe(false);
    expect(dbMock.repository.deleteMany).not.toHaveBeenCalled();
  });

  describe("handlePush - Incremental analysis", () => {
    it("Test 6 & 7: deletes stale code locations on push and inserts new ones for modified files", async () => {
      const service = new RepositoryService();
      
      const fileContent = `
        import { OpenAI } from "openai";
        const client = new OpenAI();
        client.chat.completions.create({ model: "gpt-4" });
      `;

      const context = {
        payload: {
          before: "1111111111111111111111111111111111111111",
          after: "2222222222222222222222222222222222222222",
          repository: {
            id: 987,
            full_name: "vaibhavisno-one/Picket",
          },
          installation: {
            id: 152680187,
          },
        },
        octokit: {
          repos: {
            compareCommits: vi.fn().mockResolvedValue({
              data: {
                files: [
                  { filename: "src/deleted.ts", status: "removed" },
                  { filename: "src/modified.ts", status: "modified" },
                ],
              },
            }),
            getContent: vi.fn().mockResolvedValue({
              data: {
                content: Buffer.from(fileContent).toString("base64"),
              },
            }),
          },
        },
      };

      await service.handlePush(context as any);

      // Verify stale files were deleted
      expect(dbMock.codeLocation.deleteMany).toHaveBeenCalledWith({
        where: {
          repositoryId: "repo-row-id",
          filePath: { in: ["src/deleted.ts", "src/modified.ts"] },
        },
      });

      // Verify that code location for modified.ts was scanned and inserted
      expect(dbMock.codeLocation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            repositoryId: "repo-row-id",
            vendorId: "openai-vendor-id",
            filePath: "src/modified.ts",
            symbolPath: "OpenAI.chat.completions.create",
          }),
        })
      );
    });

    it("Test 10: ensures idempotency by clearing and recreating records on repeat push", async () => {
      // Running handlePush multiple times should cleanly wipe out old file records and write new ones
      const service = new RepositoryService();
      
      const fileContent = `
        import { OpenAI } from "openai";
        const client = new OpenAI();
        client.chat.completions.create({ model: "gpt-4" });
      `;

      const context = {
        payload: {
          before: "1111111111111111111111111111111111111111",
          after: "2222222222222222222222222222222222222222",
          repository: {
            id: 987,
            full_name: "vaibhavisno-one/Picket",
          },
          installation: {
            id: 152680187,
          },
        },
        octokit: {
          repos: {
            compareCommits: vi.fn().mockResolvedValue({
              data: {
                files: [
                  { filename: "src/modified.ts", status: "modified" },
                ],
              },
            }),
            getContent: vi.fn().mockResolvedValue({
              data: {
                content: Buffer.from(fileContent).toString("base64"),
              },
            }),
          },
        },
      };

      // Call twice
      await service.handlePush(context as any);
      await service.handlePush(context as any);

      // Should call deleteMany twice to guarantee idempotency
      expect(dbMock.codeLocation.deleteMany).toHaveBeenCalledTimes(2);
      expect(dbMock.codeLocation.create).toHaveBeenCalledTimes(2);
    });
  });
});
