
import "dotenv/config";
import { Pool } from "pg";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

async function migrate(): Promise<void> {
    const isTest = process.argv.includes("--test");

    const connectionString = isTest
        ? process.env.TEST_DATABASE_URL
        : process.env.DATABASE_URL;

    if (!connectionString) {
        throw new Error("Database connection URL is missing");
    }

    if (
        isTest &&
        new URL(connectionString).pathname !== "/eventra_test"
    ) {
        throw new Error("Invalid test database");
    }

    const pool = new Pool({
        connectionString,
        connectionTimeoutMillis: 5000
    });

    try {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            await client.query(
                "SELECT pg_advisory_xact_lock($1)",
                [20261213]
            );

            await client.query(`
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    filename TEXT PRIMARY KEY,
                    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            `);

            const migrationDirectory = path.resolve("migrations");

            const files = (await readdir(migrationDirectory))
                .filter(file => file.endsWith(".sql"))
                .sort();

            for (const file of files) {
                const existing = await client.query(
                    `SELECT filename FROM schema_migrations
                     WHERE filename = $1`,
                    [file]
                );

                if (existing.rows.length > 0) {
                    console.log(`Skipped: ${file}`);
                    continue;
                }

                const sql = await readFile(
                    path.join(migrationDirectory, file),
                    "utf8"
                );

                await client.query(sql);

                await client.query(
                    `INSERT INTO schema_migrations (filename)
                     VALUES ($1)`,
                    [file]
                );

                console.log(`Applied: ${file}`);
            }

            await client.query("COMMIT");
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    } finally {
        await pool.end();
    }
}

migrate().catch(error => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
});
