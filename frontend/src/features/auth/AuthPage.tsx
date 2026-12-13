import {
    useRef,
    useState,
    type FormEvent
} from "react";

import {
    Link,
    Navigate,
    useNavigate
} from "react-router";

import {
    Ticket,
    ArrowRight,
    Eye,
    EyeOff,
    LoaderCircle
} from "lucide-react";

import { useAuth } from "./auth-context";
import { authApi, getApiError } from "../../lib/api";

const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white " +
    "px-4 py-3 text-sm text-ink placeholder:text-slate-400 " +
    "focus:border-brand-500 focus:outline-none focus:ring-2 " +
    "focus:ring-brand-100";

export function AuthPage({
    mode
}: {
    mode: "login" | "register";
}) {
    const registering = mode === "register";

    const { login, isAuthenticated } = useAuth();

    const navigate = useNavigate();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const inFlight = useRef(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (inFlight.current) {
            return;
        }

        setError("");

        if (registering && !name.trim()) {
            setError("Please enter your name.");
            return;
        }

        if (
            registering &&
            (password.length < 15 || password.length > 128)
        ) {
            setError(
                "Password must contain 15 to 128 characters."
            );
            return;
        }

        inFlight.current = true;
        setSubmitting(true);

        try {
            const input = {
                email: email.trim().toLowerCase(),
                password
            };

            if (registering) {
                await authApi.register({
                    ...input,
                    name: name.trim()
                });

                navigate("/login", {
                    replace: true,
                    state: {
                        registered: true
                    }
                });
            } else {
                const established = await login(input);

                if (established) {
                    navigate("/", {
                        replace: true
                    });
                }
            }
        } catch (error) {
            setError(getApiError(error));
        } finally {
            inFlight.current = false;
            setSubmitting(false);
        }
    }

    if (isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    return (
        <main className="min-h-screen bg-page lg:grid lg:grid-cols-2">
            <aside className="relative hidden overflow-hidden bg-[#18132e] p-12 text-white lg:flex lg:flex-col lg:justify-between">
                <div className="absolute -right-20 -top-20 h-96 w-96 rounded-full bg-violet-600/30 blur-3xl" />

                <div className="absolute -bottom-24 -left-20 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl" />

                <div className="relative flex items-center gap-3">
                    <Ticket size={30} />

                    <span className="text-2xl font-bold tracking-tight">
                        eventra.
                    </span>
                </div>

                <div className="relative max-w-xl">
                    <span className="text-xs font-semibold tracking-[0.25em] text-violet-300">
                        DISCOVER. BOOK. EXPERIENCE.
                    </span>

                    <h2 className="mt-6 text-5xl font-semibold leading-tight tracking-tight xl:text-6xl">
                        Life happens beyond your screen.
                    </h2>

                    <p className="mt-6 max-w-md text-lg leading-relaxed text-violet-100/70">
                        Discover incredible events, secure your
                        tickets and make your next experience
                        unforgettable.
                    </p>

                    <div className="mt-10 flex flex-wrap gap-3">
                        {["Music", "Technology", "Sports", "Culture"]
                            .map(category => (
                                <span
                                    key={category}
                                    className="rounded-full border border-white/20 px-4 py-2 text-sm text-violet-100"
                                >
                                    {category}
                                </span>
                            ))}
                    </div>
                </div>

                <p className="relative text-sm text-violet-200/60">
                    Your next experience starts here.
                </p>
            </aside>

            <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-12">
                <div className="w-full max-w-md">
                    <div className="mb-10 flex items-center gap-3">
                        <span className="rounded-xl bg-brand-600 p-3 text-white">
                            <Ticket size={24} />
                        </span>

                        <h1 className="text-2xl font-bold tracking-tight">
                            Eventra
                        </h1>
                    </div>

                    <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                        {registering
                            ? "Create your account"
                            : "Welcome back"}
                    </h2>

                    <p className="mt-3 text-sm leading-relaxed text-slate-500">
                        {registering
                            ? "Start discovering experiences worth remembering."
                            : "Sign in to discover events and manage your bookings."}
                    </p>

                    <form
                        onSubmit={submit}
                        className="mt-8 space-y-5"
                        aria-busy={submitting}
                    >
                        {registering && (
                            <div>
                                <label
                                    htmlFor="name"
                                    className="mb-2 block text-sm font-medium"
                                >
                                    Full name
                                </label>

                                <input
                                    id="name"
                                    autoComplete="name"
                                    required
                                    maxLength={100}
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    placeholder="Your full name"
                                    className={inputClass}
                                />
                            </div>
                        )}

                        <div>
                            <label
                                htmlFor="email"
                                className="mb-2 block text-sm font-medium"
                            >
                                Email address
                            </label>

                            <input
                                id="email"
                                type="email"
                                autoComplete="email"
                                required
                                maxLength={254}
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label
                                htmlFor="password"
                                className="mb-2 block text-sm font-medium"
                            >
                                Password
                            </label>

                            <div className="relative">
                                <input
                                    id="password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete={
                                        registering
                                            ? "new-password"
                                            : "current-password"
                                    }
                                    required
                                    maxLength={128}
                                    minLength={registering ? 15 : 1}
                                    aria-describedby={
                                        registering
                                            ? "password-help"
                                            : undefined
                                    }
                                    value={password}
                                    onChange={e =>
                                        setPassword(e.target.value)
                                    }
                                    placeholder="Enter your password"
                                    className={`${inputClass} pr-12`}
                                />

                                <button
                                    type="button"
                                    aria-label={
                                        showPassword
                                            ? "Hide password"
                                            : "Show password"
                                    }
                                    onClick={() =>
                                        setShowPassword(value => !value)
                                    }
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500"
                                >
                                    {showPassword
                                        ? <EyeOff size={18} />
                                        : <Eye size={18} />}
                                </button>
                            </div>

                            {registering && (
                                <p
                                    id="password-help"
                                    className="mt-2 text-xs text-slate-500"
                                >
                                    Use at least 15 characters.
                                </p>
                            )}
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                            >
                                {error}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={submitting}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3.5 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                        >
                            {submitting ? (
                                <>
                                    <LoaderCircle
                                        size={18}
                                        className="animate-spin"
                                    />
                                    Please wait
                                </>
                            ) : (
                                <>
                                    {registering
                                        ? "Create account"
                                        : "Sign in"}

                                    <ArrowRight size={18} />
                                </>
                            )}
                        </button>
                    </form>

                    <p className="mt-7 text-center text-sm text-slate-600">
                        {registering
                            ? "Already have an account? "
                            : "New to Eventra? "}

                        <Link
                            to={registering ? "/login" : "/register"}
                            className="font-semibold text-brand-700 hover:underline"
                        >
                            {registering
                                ? "Sign in"
                                : "Create an account"}
                        </Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
