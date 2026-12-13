import {
    useEffect,
    useRef,
    useState
} from "react";

import {
    CalendarDays,
    Sparkles,
    LoaderCircle,
    SearchX,
    AlertCircle
} from "lucide-react";

import type {
    Event,
    EventSearchFilters
} from "../../types/api";

import {
    eventsApi,
    bookingsApi,
    getApiError,
    isUnknownMutationOutcome
} from "../../lib/api";

import { formatMoneyMinor } from "../../lib/money";

import { EventCard } from "./EventCard";
import { EventSearchForm } from "./EventSearchForm";
import { BookingDialog } from "./BookingDialog";

interface SearchRequest {
    filters: EventSearchFilters;
}

type SearchResult =
    | {
        request: SearchRequest;
        status: "success";
        events: Event[];
    }
    | {
        request: SearchRequest;
        status: "error";
        message: string;
    };

export function EventsPage() {
    const [query, setQuery] = useState<SearchRequest>({
        filters: {}
    });

    const [result, setResult] =
        useState<SearchResult | null>(null);

    const [selected, setSelected] =
        useState<Event | null>(null);

    const [bookingPending, setBookingPending] =
        useState(false);

    const [notice, setNotice] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);

    const [now, setNow] = useState(Date.now);

    const inFlight = useRef(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const bookingTrigger = useRef<HTMLElement | null>(null);

    const currentResult =
        result?.request === query ? result : null;

    const loading = currentResult === null;

    useEffect(() => {
        const controller = new AbortController();

        let active = true;

        async function loadEvents() {
            try {
                const events =
                    Object.keys(query.filters).length === 0
                        ? await eventsApi.list(controller.signal)
                        : await eventsApi.search(
                            query.filters,
                            controller.signal
                        );

                if (active) {
                    setResult({
                        request: query,
                        status: "success",
                        events
                    });
                }
            } catch (error) {
                if (active && !controller.signal.aborted) {
                    setResult({
                        request: query,
                        status: "error",
                        message: getApiError(error)
                    });
                }
            }
        }

        void loadEvents();

        return () => {
            active = false;
            controller.abort();
        };
    }, [query]);

    useEffect(() => {
        const tick = () => setNow(Date.now());

        const timer = window.setInterval(tick, 1000);

        window.addEventListener("focus", tick);
        document.addEventListener("visibilitychange", tick);

        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", tick);
            document.removeEventListener(
                "visibilitychange",
                tick
            );
        };
    }, []);

    function search(filters: EventSearchFilters) {
        setQuery({ filters });
    }

    function refresh() {
        setQuery(previous => ({
            filters: previous.filters
        }));
    }

    function openBooking(event: Event) {
        if (
            inFlight.current ||
            event.seatsAvailable === 0 ||
            Date.now() >= Date.parse(event.startsAt)
        ) {
            return;
        }

        bookingTrigger.current =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;

        setNow(Date.now());
        setNotice(null);
        setSelected(event);
    }

    function dismissBooking() {
        setSelected(null);

        window.requestAnimationFrame(() => {
            const trigger = bookingTrigger.current;

            if (
                trigger?.isConnected &&
                !trigger.matches(":disabled")
            ) {
                trigger.focus();
            } else {
                heading.current?.focus();
            }
        });
    }

    async function confirmBooking(tickets: number) {
        const event = selected;

        if (
            !event ||
            inFlight.current ||
            Date.now() >= Date.parse(event.startsAt)
        ) {
            return;
        }

        inFlight.current = true;
        setBookingPending(true);
        setNotice(null);

        try {
            const booking = await bookingsApi.book(
                event.id,
                tickets
            );

            setNotice({
                type: "success",
                message:
                    `Booking confirmed: ${booking.tickets} tickets · ` +
                    formatMoneyMinor(booking.totalPriceMinor)
            });
        } catch (error) {
            setNotice({
                type: "error",
                message: isUnknownMutationOutcome(error)
                    ? "We couldn't confirm the booking result. Please check My Bookings before trying again."
                    : getApiError(error)
            });
        } finally {
            inFlight.current = false;
            setBookingPending(false);

            dismissBooking();
            refresh();
        }
    }

    return (
        <section>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#18132e] via-[#30205e] to-[#6036b1] px-6 pb-14 pt-10 text-white sm:px-12 sm:pt-14">
                <div className="absolute -right-16 -top-24 h-80 w-80 rounded-full border border-white/10" />

                <div className="relative max-w-2xl">
                    <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-violet-200">
                        <Sparkles size={15} />
                        MAKE EVERY MOMENT COUNT
                    </p>

                    <h2 className="mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
                        Find your next unforgettable experience.
                    </h2>

                    <p className="mt-4 max-w-lg text-sm leading-relaxed text-violet-100/80 sm:text-base">
                        Discover upcoming events, book your tickets
                        and make memories worth keeping.
                    </p>
                </div>
            </div>

            <div className="mx-2 sm:mx-6">
                <EventSearchForm onSearch={search} />
            </div>

            {notice && (
                <p
                    role={notice.type === "error" ? "alert" : "status"}
                    className={`mt-6 break-words rounded-xl border p-4 text-sm font-medium ${
                        notice.type === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-red-200 bg-red-50 text-red-800"
                    }`}
                >
                    {notice.message}
                </p>
            )}

            <div className="mb-6 mt-10 flex items-end justify-between gap-4">
                <div>
                    <h1
                        ref={heading}
                        tabIndex={-1}
                        className="text-2xl font-bold tracking-tight sm:text-3xl"
                    >
                        Upcoming events
                    </h1>

                    <p className="mt-2 text-sm text-slate-500">
                        Find something extraordinary to experience.
                    </p>
                </div>

                {currentResult?.status === "success" && (
                    <p className="shrink-0 text-sm font-medium text-slate-500">
                        {currentResult.events.length} events
                    </p>
                )}
            </div>

            {loading && (
                <div
                    role="status"
                    className="flex min-h-52 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-slate-500"
                >
                    <LoaderCircle
                        size={22}
                        className="animate-spin text-brand-600"
                    />

                    Loading events…
                </div>
            )}

            {currentResult?.status === "error" && (
                <div className="rounded-2xl border border-red-100 bg-white p-10 text-center">
                    <AlertCircle
                        size={35}
                        className="mx-auto text-red-500"
                    />

                    <p
                        role="alert"
                        className="mt-4 text-sm text-red-700"
                    >
                        {currentResult.message}
                    </p>

                    <button
                        type="button"
                        onClick={refresh}
                        className="mt-5 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white"
                    >
                        Retry
                    </button>
                </div>
            )}

            {currentResult?.status === "success" &&
                currentResult.events.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                        <SearchX
                            size={40}
                            className="mx-auto text-slate-400"
                        />

                        <h2 className="mt-4 text-lg font-semibold">
                            No events found
                        </h2>

                        <p className="mt-2 text-sm text-slate-500">
                            Try changing your search filters or check back later.
                        </p>
                    </div>
                )}

            {currentResult?.status === "success" &&
                currentResult.events.length > 0 && (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {currentResult.events.map(event => (
                            <EventCard
                                key={event.id}
                                event={event}
                                now={now}
                                bookingPending={bookingPending}
                                onBook={openBooking}
                            />
                        ))}
                    </div>
                )}

            <div className="mt-10 flex items-center justify-center gap-2 border-t border-slate-200 pt-6 text-xs text-slate-500">
                <CalendarDays size={15} />
                All event times are displayed in your local timezone.
            </div>

            {selected && (
                <BookingDialog
                    key={selected.id}
                    event={selected}
                    now={now}
                    pending={bookingPending}
                    onDismiss={dismissBooking}
                    onConfirm={tickets => {
                        void confirmBooking(tickets);
                    }}
                />
            )}
        </section>
    );
}
