import "dotenv/config";
import { Pool } from "pg";

const connectionString = process.env.TEST_DATABASE_URL;

if (!connectionString) {
    throw new Error("TEST_DATABASE_URL is required");
}

const databaseName = new URL(connectionString).pathname;

if (databaseName !== "/eventra_test") {
    throw new Error("Tests must use the eventra_test database");
}

export const testPool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5000
});