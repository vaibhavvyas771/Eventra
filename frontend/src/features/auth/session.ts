import type { LoginResponse, User } from "../../types/api";

export interface AuthSession {
    generation: number;
    accessToken: string;
    expiresAt: number;
    user: User;
}

let session: AuthSession | null = null;
let generation = 0;

const listeners = new Set<() => void>();

function publish(next: AuthSession | null): void {
    session = next;

    listeners.forEach(listener => listener());
}

export function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

export function getSession(): AuthSession | null {
    return session;
}

export function beginLogin(): number {
    generation += 1;

    publish(null);

    return generation;
}

function readExpiration(token: string): number {
    const parts = token.split(".");

    if (parts.length !== 3 || !parts[1]) {
        throw new Error("Invalid authentication token");
    }

    const payload = parts[1]
        .replace(/-/g, "+")
        .replace(/_/g, "/");

    const padded = payload.padEnd(
        Math.ceil(payload.length / 4) * 4,
        "="
    );

    const claims = JSON.parse(atob(padded));

    if (
        !Number.isSafeInteger(claims.exp) ||
        claims.exp <= 0 ||
        !Number.isSafeInteger(claims.exp * 1000)
    ) {
        throw new Error("Invalid token expiration");
    }

    return claims.exp * 1000;
}

export function completeLogin(
    attempt: number,
    response: LoginResponse
): boolean {
    if (attempt !== generation) {
        return false;
    }

    const expiresAt = readExpiration(response.token);

    if (expiresAt <= Date.now()) {
        throw new Error("Authentication token has expired");
    }

    publish({
        generation: attempt,
        accessToken: response.token,
        expiresAt,
        user: response.user
    });

    return true;
}

export function logout(): void {
    generation += 1;

    publish(null);
}

export function expireSession(attempt: number): void {
    if (session?.generation === attempt) {
        logout();
    }
}

export function getValidSession(
    now = Date.now()
): AuthSession | null {
    if (session && session.expiresAt <= now) {
        expireSession(session.generation);
    }

    return session;
}
