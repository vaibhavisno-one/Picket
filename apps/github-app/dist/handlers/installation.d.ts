import { Context } from "probot";
export declare const installationHandler: {
    created(context: Context<"installation.created">): Promise<void>;
    deleted(context: Context<"installation.deleted">): Promise<void>;
    suspended(context: Context<"installation.suspend">): Promise<void>;
    unsuspended(context: Context<"installation.unsuspend">): Promise<void>;
};
//# sourceMappingURL=installation.d.ts.map