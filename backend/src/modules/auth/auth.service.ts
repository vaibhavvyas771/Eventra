import { AuthRepository } from "./auth.repository.js";

import type {
    RegisterInput,
    LoginInput
} from "./auth.schema.js";

import {
    hashPassword,
    verifyPassword
} from "./password.js";

import { signToken } from "./token.js";
import { AppError } from "../../shared/app-error.js";

export class AuthService {
    private dummyHash?: Promise<string>;

    constructor(
        private readonly repository: AuthRepository,
        private readonly jwtSecret: string
    ) {}

    async register(input: RegisterInput) {
        const passwordHash = await hashPassword(
            input.password
        );

        try {
            return await this.repository.createUser(
                input.name,
                input.email,
                passwordHash
            );
        } catch (error) {
            if (
                typeof error === "object" &&
                error !== null &&
                "code" in error &&
                "constraint" in error &&
                error.code === "23505" &&
                error.constraint === "users_email_unique"
            ) {
                throw new AppError(
                    409,
                    "REGISTRATION_CONFLICT",
                    "Unable to register with the supplied details."
                );
            }

            throw error;
        }
    }

    async login(input: LoginInput) {
        const user = await this.repository.findByEmail(
            input.email
        );

        this.dummyHash ??= hashPassword(
            "eventra-dummy-password-not-for-login"
        );

        const dummyHash = await this.dummyHash;

        const passwordMatches = await verifyPassword(
            user?.password_hash ?? dummyHash,
            input.password
        );

        if (!user || !passwordMatches) {
            throw new AppError(
                401,
                "INVALID_CREDENTIALS",
                "Invalid email or password."
            );
        }

        return {
            token: signToken(user.id, this.jwtSecret),
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        };
    }
}
