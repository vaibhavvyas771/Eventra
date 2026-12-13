
import "dotenv/config";
import { Pool } from "pg";

export function createPool(connectionString: string): Pool {
    if (!connectionString) {
        throw new Error("Database connection URL is required");
    }

    return new Pool({
        connectionString,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000
    });
}
