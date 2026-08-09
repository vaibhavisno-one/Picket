import { Context } from "probot";
export declare const repositoryHandler: {
    added(context: Context<"installation_repositories.added">): Promise<void>;
    removed(context: Context<"installation_repositories.removed">): Promise<void>;
    push(context: Context<"push">): Promise<void>;
};
//# sourceMappingURL=repository.d.ts.map