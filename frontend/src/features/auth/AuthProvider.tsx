import {
    useEffect,
    useSyncExternalStore,
    type ReactNode
} from "react";

import { AuthContext } from "./auth-context";

import {
    subscribe,
    getSession,
    getValidSession,
    beginLogin,
    completeLogin,
    expireSession,
    logout
} from "./session";

import { authApi } from "../../lib/api";
import type { LoginInput } from "../../types/api";

async function login(input: LoginInput): Promise<boolean> {
    const attempt = beginLogin();

    const response = await authApi.login(input);

    return completeLogin(attempt, response);
}

export function AuthProvider({
    children
}: {
    children: ReactNode;
}) {
    const session = useSyncExternalStore(
        subscribe,
        getSession
    );

    useEffect(() => {
        if (!session) {
            return;
        }

        const remaining = Math.max(
            0,
            session.expiresAt - Date.now()
        );

        const timer = window.setTimeout(() => {
            expireSession(session.generation);
        }, Math.min(remaining, 2147483647));

        const checkExpiration = () => {
            getValidSession();
        };

        window.addEventListener(
            "focus",
            checkExpiration
        );

        document.addEventListener(
            "visibilitychange",
            checkExpiration
        );

        return () => {
            window.clearTimeout(timer);

            window.removeEventListener(
                "focus",
                checkExpiration
            );

            document.removeEventListener(
                "visibilitychange",
                checkExpiration
            );
        };
    }, [session]);

    return (
        <AuthContext.Provider value={{
            session,
            isAuthenticated: session !== null,
            isAdmin: session?.user.role === "admin",
            login,
            logout
        }}>
            {children}
        </AuthContext.Provider>
    );
}
