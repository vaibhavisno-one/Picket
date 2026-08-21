import { VendorName } from "@picket/shared";
import { Octokit } from "@octokit/rest";
export interface BreakingChangeInput {
    symbol: string;
    oldSignature: Record<string, unknown>;
    newSignature: Record<string, unknown>;
    description: string;
}
export interface VendorNotificationPayload {
    vendor: VendorName;
    version: string;
    breakingChanges: BreakingChangeInput[];
}
export declare class NotificationProcessor {
    private octokit;
    constructor(octokit: Octokit);
    processNotification(notificationId: string): Promise<void>;
    private scanRepositoryForBreakingChanges;
    scanAllRepositoriesForVendor(vendorName: VendorName, breakingChanges: BreakingChangeInput[], octokit: Octokit): Promise<void>;
}
//# sourceMappingURL=notification-processor.d.ts.map