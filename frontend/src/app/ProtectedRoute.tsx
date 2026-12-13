import { Navigate, Outlet } from "react-router";
import { useAuth } from "../features/auth/auth-context";

export function ProtectedRoute() {
    const { isAuthenticated } = useAuth();

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return <Outlet />;
}

export function AdminRoute() {
    const { isAuthenticated, isAdmin } = useAuth();

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    if (!isAdmin) {
        return (
            <section className="mx-auto max-w-lg py-20 text-center">
                <h1 className="text-3xl font-bold">
                    Access denied
                </h1>

                <p className="mt-3 text-slate-600">
                    Administrator privileges are required.
                </p>
            </section>
        );
    }

    return <Outlet />;
}
