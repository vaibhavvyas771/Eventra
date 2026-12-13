import type { Pool } from "pg";

export interface PublicUser {
    id: number;
    name: string;
    email: string;
    role: "user" | "admin";
}

export interface StoredUser extends PublicUser {
    password_hash: string;
}

export class AuthRepository {
    constructor(private readonly pool: Pool) {}

    async createUser(
        name: string,
        email: string,
        passwordHash: string
    ): Promise<PublicUser> {
        const result = await this.pool.query<PublicUser>(
            `INSERT INTO users (
                name, email, password_hash, role
             )
             VALUES ($1, $2, $3, 'user')
             RETURNING id, name, email, role`,
            [name, email, passwordHash]
        );

        return result.rows[0]!;
    }

    async findByEmail(
        email: string
    ): Promise<StoredUser | undefined> {
        const result = await this.pool.query<StoredUser>(
            `SELECT id, name, email, role, password_hash
             FROM users WHERE email = $1`,
            [email]
        );

        return result.rows[0];
    }

    async findById(
        id: number
    ): Promise<PublicUser | undefined> {
        const result = await this.pool.query<PublicUser>(
            `SELECT id, name, email, role
             FROM users WHERE id = $1`,
            [id]
        );

        return result.rows[0];
    }
}
