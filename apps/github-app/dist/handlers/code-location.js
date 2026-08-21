"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.queryCodeLocationsHandler = queryCodeLocationsHandler;
const db_1 = require("@picket/db");
const logger_js_1 = require("../utils/logger.js");
async function queryCodeLocationsHandler(req, res) {
    const { repositoryId } = req.params;
    const { vendor, symbol } = req.query;
    if (!repositoryId) {
        return res.status(400).json({ error: "Missing repositoryId parameter" });
    }
    try {
        // Look up repository to verify it exists
        const repository = await db_1.db.repository.findUnique({
            where: { id: repositoryId },
        });
        if (!repository) {
            return res.status(404).json({ error: "Repository not found" });
        }
        // Build the query where clause
        const whereClause = {
            repositoryId,
        };
        if (vendor) {
            // Find the vendor in db by name (case-insensitive)
            const dbVendor = await db_1.db.vendor.findFirst({
                where: {
                    name: {
                        equals: String(vendor).toLowerCase(),
                        mode: "insensitive",
                    },
                },
            });
            if (dbVendor) {
                whereClause.vendorId = dbVendor.id;
            }
            else {
                // If specified vendor doesn't exist, return empty results early
                return res.json({
                    repositoryId,
                    vendor,
                    symbol,
                    locations: [],
                });
            }
        }
        if (symbol) {
            whereClause.symbolPath = {
                contains: String(symbol),
                mode: "insensitive",
            };
        }
        const locations = await db_1.db.codeLocation.findMany({
            where: whereClause,
            include: {
                vendor: true,
            },
        });
        const formattedLocations = locations.map((loc) => ({
            filePath: loc.filePath,
            startLine: loc.startLine,
            endLine: loc.endLine,
            vendor: loc.vendor?.name,
            sdkVersion: loc.sdkVersion,
            symbolPath: loc.symbolPath,
            callSignature: loc.callSignature,
            surroundingContext: loc.surroundingContext,
        }));
        return res.json({
            repositoryId,
            vendor,
            symbol,
            locations: formattedLocations,
        });
    }
    catch (error) {
        logger_js_1.logger.error({ error, repositoryId, vendor, symbol }, "Failed to query code locations");
        return res.status(500).json({ error: "Internal server error" });
    }
}
