import { VendorName, VendorConfig } from "@picket/shared";
export declare class VendorRegistry {
    private static cache;
    private static initialized;
    static initialize(): Promise<void>;
    static getAll(): VendorConfig[];
    static getByName(name: VendorName): VendorConfig | undefined;
    static getByPackageName(packageName: string): VendorConfig | undefined;
    static refresh(): Promise<void>;
}
//# sourceMappingURL=vendor-registry.d.ts.map