import { Request, Response } from "express";
export interface VendorWebhookPayload {
    vendor: "openai" | "anthropic" | "google-gemini";
    version: string;
    breakingChanges: Array<{
        symbol: string;
        oldSignature: Record<string, unknown>;
        newSignature: Record<string, unknown>;
        description: string;
    }>;
}
export declare function vendorWebhookHandler(req: Request, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function manualTriggerHandler(req: Request, res: Response): Promise<Response<any, Record<string, any>>>;
//# sourceMappingURL=vendor-webhook.d.ts.map