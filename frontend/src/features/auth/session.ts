import type { LoginResponse, User } from "../../types/api";

export interface AuthSession {
    generation: number;
    accessToken: string;
    expiresAt: number;
    user: User;
}

export function beginLogin(): number {
    return 0;
}

export function completeLogin(
    _generation: number,
    _response: LoginResponse
): boolean {
    return false;
}

export function getSession(): AuthSession | null {
    return null;
}

export function logout(): void {}

export function expireSession(_generation: number): void {}

export function getValidSession(
    _now = Date.now()
): AuthSession | null {
    return null;
}
