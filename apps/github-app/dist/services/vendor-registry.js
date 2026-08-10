"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VendorRegistry = void 0;
const db_1 = require("@picket/db");
class VendorRegistry {
    static cache = new Map();
    static initialized = false;
    static async initialize() {
        if (this.initialized)
            return;
        const vendors = await db_1.db.vendor.findMany();
        for (const vendor of vendors) {
            this.cache.set(vendor.name, {
                name: vendor.name,
                displayName: vendor.displayName,
                packageNames: vendor.packageNames,
                repoUrl: vendor.repoUrl,
                releaseSources: vendor.releaseSources,
            });
        }
        this.initialized = true;
    }
    static getAll() {
        return Array.from(this.cache.values());
    }
    static getByName(name) {
        return this.cache.get(name);
    }
    static getByPackageName(packageName) {
        for (const vendor of this.cache.values()) {
            if (vendor.packageNames.includes(packageName)) {
                return vendor;
            }
        }
        return undefined;
    }
    static async refresh() {
        this.cache.clear();
        this.initialized = false;
        await this.initialize();
    }
}
exports.VendorRegistry = VendorRegistry;
