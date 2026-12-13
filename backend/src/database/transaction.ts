
import type { Pool, PoolClient } from "pg";

export async function withTransaction<T>(
    pool: Pool,
    operation: (client: PoolClient) => Promise<T>
): Promise<T> {
    const client = await pool.connect();

    let discardConnection = false;

    try {
        await client.query("BEGIN");

        const result = await operation(client);

        await client.query("COMMIT");

        return result;
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch {
            discardConnection = true;
        }

        throw error;
    } finally {
        client.release(discardConnection);
    }
}
