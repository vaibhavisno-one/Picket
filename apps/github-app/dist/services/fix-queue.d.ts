export interface FixQueueItem {
    impactId: string;
    repositoryId: string;
    vendorId: string;
    breakingChanges: Array<{
        symbol: string;
        oldSignature: Record<string, unknown>;
        newSignature: Record<string, unknown>;
        description: string;
    }>;
    codeLocations: Array<{
        filePath: string;
        symbolPath: string;
        startLine: number;
        endLine: number;
        surroundingContext: string;
        callSignature: Record<string, unknown>;
    }>;
}
export declare class FixQueue {
    private static queue;
    private static processing;
    static enqueue(item: FixQueueItem): void;
    static dequeue(): FixQueueItem | undefined;
    static isProcessing(): boolean;
    static setProcessing(value: boolean): void;
    static getQueueLength(): number;
    static processQueue(processor: (item: FixQueueItem) => Promise<void>): Promise<void>;
    static createFixQueueItems(notificationId: string): Promise<number>;
}
//# sourceMappingURL=fix-queue.d.ts.map