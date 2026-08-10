import { db } from "@picket/db";
import { VendorName, VendorConfig } from "@picket/shared";

export class VendorRegistry {
  private static cache: Map<string, VendorConfig> = new Map();
  private static initialized = false;

  static async initialize(): Promise<void> {
    if (this.initialized) return;

    const vendors = await db.vendor.findMany();
    for (const vendor of vendors) {
      this.cache.set(vendor.name, {
        name: vendor.name as VendorName,
        displayName: vendor.displayName,
        packageNames: vendor.packageNames,
        repoUrl: vendor.repoUrl,
        releaseSources: vendor.releaseSources as VendorConfig["releaseSources"],
      });
    }
    this.initialized = true;
  }

  static getAll(): VendorConfig[] {
    return Array.from(this.cache.values());
  }

  static getByName(name: VendorName): VendorConfig | undefined {
    return this.cache.get(name);
  }

  static getByPackageName(packageName: string): VendorConfig | undefined {
    for (const vendor of this.cache.values()) {
      if (vendor.packageNames.includes(packageName)) {
        return vendor;
      }
    }
    return undefined;
  }

  static async refresh(): Promise<void> {
    this.cache.clear();
    this.initialized = false;
    await this.initialize();
  }
}