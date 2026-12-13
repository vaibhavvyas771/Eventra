import type { Pool } from "pg";

export async function provisionAdmin(
    _pool: Pool,
    _input: unknown
): Promise<void> {
    throw new Error("Administrator provisioning not implemented");
}
