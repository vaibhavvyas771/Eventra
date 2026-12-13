import type { Pool, PoolClient } from "pg";

export async function withTransaction<T>(
    _pool: Pool,
    _operation: (client: PoolClient) => Promise<T>
): Promise<T> {
    throw new Error("Transaction handling not implemented");
}