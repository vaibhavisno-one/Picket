import { Context } from "probot";
export declare class InstallationService {
    private repositoryService;
    handleInstallationCreated(context: Context<"installation.created">): Promise<void>;
    handleInstallationDeleted(context: Context<"installation.deleted">): Promise<void>;
    handleInstallationSuspended(context: Context<"installation.suspend">): Promise<void>;
    handleInstallationUnsuspended(context: Context<"installation.unsuspend">): Promise<void>;
}
//# sourceMappingURL=installation.d.ts.map