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

describe("RepositoryService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    dbMock.installation.upsert.mockResolvedValue({ id: "installation-row-id" });
    dbMock.installationSettings.upsert.mockResolvedValue({});
    dbMock.installationSettings.findUnique.mockResolvedValue({
      mode: "notify-only",
      autoPrEnabled: false,
    });
    dbMock.repository.upsert.mockResolvedValue({});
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
});
