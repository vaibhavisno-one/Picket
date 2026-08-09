import { Context } from "probot";
export declare class RepositoryService {
    handleRepositoriesAdded(context: Context<"installation_repositories.added">): Promise<void>;
    handleRepositoriesRemoved(context: Context<"installation_repositories.removed">): Promise<void>;
    handlePush(context: Context<"push">): Promise<void>;
    private upsertRepository;
}
//# sourceMappingURL=repository.d.ts.map