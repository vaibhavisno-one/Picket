import { Context } from "probot";
type WebhookRepository = {
    id: number | string;
    name: string;
    full_name: string;
    private: boolean;
    default_branch?: string | null;
    language?: string | null;
};
export declare class RepositoryService {
    syncInstallationRepositories(context: Context<"installation.created">, installationId: string): Promise<WebhookRepository[]>;
    handleRepositoriesAdded(context: Context<"installation_repositories.added">): Promise<void>;
    handleRepositoriesRemoved(context: Context<"installation_repositories.removed">): Promise<boolean>;
    handlePush(context: Context<"push">): Promise<void>;
    private getInstallationRecord;
    private ensureInstallationRecord;
    private listInstallationRepositories;
    private hydrateRepository;
    private upsertRepository;
}
export {};
//# sourceMappingURL=repository.d.ts.map