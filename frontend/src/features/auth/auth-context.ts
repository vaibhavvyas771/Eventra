import { createContext, useContext } from "react";

import type { LoginInput } from "../../types/api";
import type { AuthSession } from "./session";

export interface AuthContextValue {
    session: AuthSession | null;
    isAuthenticated: boolean;
    isAdmin: boolean;
    login: (input: LoginInput) => Promise<boolean>;
    logout: () => void;
}

export const AuthContext =
    createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuth must be used within AuthProvider"
        );
    }

    return context;
}
