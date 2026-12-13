import {
    useEffect,
    useRef,
    useState
} from "react";

import {
    Ticket,
    CalendarDays,
    MapPin,
    LoaderCircle,
    ClipboardList
} from "lucide-react";

import type { BookingHistory } from "../../types/api";

import {
    bookingsApi,
    getApiError,
    isUnknownMutationOutcome
} from "../../lib/api";

import { formatMoneyMinor } from "../../lib/money";
import { formatEventDate } from "../../lib/format";

type HistoryResult =
    | {
        version: number;
        status: "success";
        bookings: BookingHistory[];
    }
    | {
        version: number;
        status: "error";
        message: string;
    };

export function BookingsPage() {
    const [version, setVersion] = useState(0);

    const [result, setResult] =
        useState<HistoryResult | null>(null);

    const [pendingId, setPendingId] =
        useState<number | null>(null);

    const [notice, setNotice] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);

    const [now, setNow] = useState(Date.now);

    const inFlight = useRef(false);

    const current =
        result?.version === version ? result : null;

    const bookings =
        current?.status === "success"
            ? current.bookings
            : [];

    useEffect(() => {
        const controller = new AbortController();
        let active = true;

        bookingsApi.history(controller.signal)
            .then(bookings => {
                if (active) {
                    setResult({
                        version,
                        status: "success",
                        bookings
                    });
                }
            })
            .catch(error => {
                if (active && !controller.signal.aborted) {
                    setResult({
                        version,
                        status: "error",
                        message: getApiError(error)
                    });
                }
            });

        return () => {
            active = false;
            controller.abort();
        };
    }, [version]);

    useEffect(() => {
        const tick = () => setNow(Date.now());

        const timer = window.setInterval(tick, 1000);

        window.addEventListener("focus", tick);
        document.addEventListener("visibilitychange", tick);

        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", tick);
            document.removeEventListener("visibilitychange", tick);
        };
    }, []);

    function refresh() {
        setVersion(value => value + 1);
    }

    async function cancelBooking(
        booking: BookingHistory,
        decisionTime: number
    ) {
        if (
            inFlight.current ||
            !booking.canCancel ||
            booking.status !== "confirmed" ||
            booking.event.isDeleted ||
            decisionTime >= Date.parse(booking.event.startsAt)
        ) {
            return;
        }

        if (!window.confirm(
            `Cancel your ${booking.tickets} ticket(s) for ${booking.event.name}?`
        )) {
            return;
        }

        inFlight.current = true;
        setPendingId(booking.id);
        setNotice(null);

        try {
            await bookingsApi.cancel(booking.id);

            setNotice({
                type: "success",
                message: "Booking cancelled successfully."
            });
        } catch (error) {
            setNotice({
                type: "error",
                message: isUnknownMutationOutcome(error)
                    ? "We couldn't confirm the cancellation result. Check your updated booking history before retrying."
                    : getApiError(error)
            });
        } finally {
            inFlight.current = false;
            setPendingId(null);
            refresh();
        }
    }

    const confirmed = bookings.filter(
        booking => booking.status === "confirmed"
    ).length;

    const cancelled = bookings.filter(
        booking => booking.status === "cancelled"
    ).length;

    return (
        <section>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">
                        My bookings
                    </h1>

                    <p className="mt-2 text-sm text-slate-500">
                        Manage your tickets and upcoming experiences.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={refresh}
                    disabled={pendingId !== null}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                    Refresh
                </button>
            </div>

            {notice && (
                <p
                    role={notice.type === "error" ? "alert" : "status"}
                    className={`mt-5 rounded-xl border p-4 text-sm ${
                        notice.type === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-red-200 bg-red-50 text-red-800"
                    }`}
                >
                    {notice.message}
                </p>
            )}

            {!current && (
                <div role="status" className="flex items-center justify-center gap-3 py-20 text-slate-500">
                    <LoaderCircle
                        size={22}
                        className="animate-spin"
                    />
                    Loading bookings…
                </div>
            )}

            {current?.status === "error" && (
                <div className="mt-6 rounded-2xl border bg-white p-8 text-center">
                    <p role="alert" className="text-red-700">
                        {current.message}
                    </p>

                    <button
                        type="button"
                        onClick={refresh}
                        className="mt-4 rounded-lg bg-brand-600 px-5 py-2.5 text-white"
                    >
                        Retry
                    </button>
                </div>
            )}

            {current?.status === "success" && (
                <>
                    <div className="my-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {[
                            ["Total bookings", bookings.length],
                            ["Confirmed", confirmed],
                            ["Cancelled", cancelled]
                        ].map(([label, value]) => (
                            <div
                                key={label}
                                className="rounded-2xl border border-slate-200 bg-white p-5"
                            >
                                <p className="text-sm text-slate-500">
                                    {label}
                                </p>

                                <p className="mt-2 text-3xl font-bold">
                                    {value}
                                </p>
                            </div>
                        ))}
                    </div>

                    {bookings.length === 0 && (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                            <ClipboardList
                                size={40}
                                className="mx-auto text-brand-500"
                            />

                            <h2 className="mt-4 text-xl font-semibold">
                                No bookings yet
                            </h2>

                            <p className="mt-2 text-sm text-slate-500">
                                Your booked tickets will appear here.
                            </p>
                        </div>
                    )}

                    <div className="space-y-4">
                        {bookings.map(booking => {
                            const eligible =
                                booking.canCancel &&
                                booking.status === "confirmed" &&
                                !booking.event.isDeleted &&
                                Date.parse(booking.event.startsAt) > now;

                            return (
                                <article
                                    key={booking.id}
                                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="flex min-w-0 flex-1 gap-4">
                                            <div className="h-fit rounded-xl bg-brand-50 p-3 text-brand-700">
                                                <Ticket size={25} />
                                            </div>

                                            <div className="min-w-0">
                                                <p className="text-xs font-medium text-slate-500">
                                                    Booking #{booking.id}
                                                </p>

                                                <h2 className="mt-1 break-words text-xl font-bold">
                                                    {booking.event.name}
                                                </h2>

                                                <p className="mt-2 flex items-start gap-2 text-sm text-slate-600">
                                                    <MapPin size={16} className="shrink-0" />
                                                    {booking.event.venue}
                                                </p>

                                                <p className="mt-2 flex items-start gap-2 text-sm text-slate-600">
                                                    <CalendarDays size={16} className="shrink-0" />
                                                    {formatEventDate(
                                                        booking.event.startsAt
                                                    )}
                                                </p>
                                            </div>
                                        </div>

                                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                            booking.status === "confirmed"
                                                ? "bg-emerald-50 text-emerald-700"
                                                : "bg-slate-100 text-slate-600"
                                        }`}>
                                            {booking.status === "confirmed"
                                                ? "Confirmed"
                                                : "Cancelled"}
                                        </span>
                                    </div>

                                    {booking.event.isDeleted && (
                                        <p className="mt-4 text-xs font-medium text-slate-500">
                                            Archived event
                                        </p>
                                    )}

                                    <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-5">
                                        <div className="min-w-0">
                                            <p className="text-sm text-slate-500">
                                                {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"}
                                            </p>

                                            <p className="mt-1 break-all text-xl font-bold">
                                                {formatMoneyMinor(
                                                    booking.totalPriceMinor
                                                )}
                                            </p>

                                            <p className="mt-2 text-xs text-slate-500">
                                                Booked {formatEventDate(
                                                    booking.bookedAt
                                                )}
                                            </p>
                                        </div>

                                        {eligible && (
                                            <button
                                                type="button"
                                                disabled={pendingId !== null}
                                                onClick={() => {
                                                    void cancelBooking(booking, Date.now());
                                                }}
                                                className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                            >
                                                {pendingId === booking.id
                                                    ? "Cancelling…"
                                                    : "Cancel booking"}
                                            </button>
                                        )}

                                        {!eligible &&
                                            booking.status === "confirmed" && (
                                                <p className="text-xs text-slate-500">
                                                    Cancellation unavailable
                                                </p>
                                            )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </>
            )}
        </section>
    );
}
