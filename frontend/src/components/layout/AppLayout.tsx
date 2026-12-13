import {
    NavLink,
    Outlet
} from "react-router";

import {
    Ticket,
    CalendarDays,
    ClipboardList,
    LayoutDashboard,
    LogOut
} from "lucide-react";

import { useAuth } from "../../features/auth/auth-context";

const navClass = ({ isActive }: { isActive: boolean }) =>
    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm " +
    "font-medium transition " +
    (isActive
        ? "bg-brand-50 text-brand-700"
        : "text-slate-600 hover:bg-slate-100");

export function AppLayout() {
    const { session, isAdmin, logout } = useAuth();

    return (
        <div className="min-h-screen bg-page">
            <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
                    <NavLink
                        to="/"
                        className="flex items-center gap-2 text-xl font-bold tracking-tight text-ink"
                    >
                        <span className="rounded-lg bg-brand-600 p-2 text-white">
                            <Ticket size={22} />
                        </span>

                        eventra.
                    </NavLink>

                    <nav
                        aria-label="Main navigation"
                        className="order-3 flex w-full flex-wrap gap-1 sm:order-none sm:w-auto"
                    >
                        <NavLink
                            to="/"
                            end
                            className={navClass}
                        >
                            <CalendarDays size={17} />
                            Explore
                        </NavLink>

                        <NavLink
                            to="/my-bookings"
                            className={navClass}
                        >
                            <ClipboardList size={17} />
                            My bookings
                        </NavLink>

                        {isAdmin && (
                            <NavLink
                                to="/admin"
                                className={navClass}
                            >
                                <LayoutDashboard size={17} />
                                Admin
                            </NavLink>
                        )}
                    </nav>

                    <div className="flex items-center gap-3">
                        <span className="hidden max-w-40 truncate text-sm font-medium text-slate-600 md:block">
                            {session?.user.name}
                        </span>

                        <button
                            type="button"
                            onClick={logout}
                            aria-label="Log out"
                            title="Log out"
                            className="rounded-lg border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100"
                        >
                            <LogOut size={18} />
                        </button>
                    </div>
                </div>
            </header>

            <main
                key={session?.generation}
                className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
            >
                <Outlet />
            </main>

            <footer className="mx-auto max-w-7xl px-6 py-8 text-center text-sm text-slate-500">
                Eventra — Discover. Book. Experience.
            </footer>
        </div>
    );
}
