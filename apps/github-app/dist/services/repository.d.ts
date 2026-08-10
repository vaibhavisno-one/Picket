import { Context } from "probot";
export declare class RepositoryService {
    syncInstallationRepositories(context: Context<"installation.created">, installationId: string): Promise<void>;
    handleRepositoriesAdded(context: Context<"installation_repositories.added">): Promise<void>;
    handleRepositoriesRemoved(context: Context<"installation_repositories.removed">): Promise<boolean>;
    handlePush(context: Context<"push">): Promise<void>;
    private getInstallationRecord;
    private ensureInstallationRecord;
    private listInstallationRepositories;
    private hydrateRepository;
    private upsertRepository;
}
//# sourceMappingURL=repository.d.ts.map