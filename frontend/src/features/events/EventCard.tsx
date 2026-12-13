import {
    CalendarDays,
    MapPin,
    Music2,
    Code2,
    Trophy,
    Palette,
    Ticket,
    ArrowUpRight
} from "lucide-react";

import type { Event } from "../../types/api";

import { formatMoneyMinor } from "../../lib/money";
import { formatEventDate } from "../../lib/format";

function categoryStyle(category: string) {
    const value = category.toLowerCase();

    if (/music|concert/.test(value)) {
        return {
            gradient: "from-indigo-950 to-violet-600",
            Icon: Music2
        };
    }

    if (/tech|conference|workshop/.test(value)) {
        return {
            gradient: "from-cyan-950 to-cyan-600",
            Icon: Code2
        };
    }

    if (/sport/.test(value)) {
        return {
            gradient: "from-emerald-950 to-emerald-600",
            Icon: Trophy
        };
    }

    if (/art|culture|theatre/.test(value)) {
        return {
            gradient: "from-orange-950 to-rose-500",
            Icon: Palette
        };
    }

    return {
        gradient: "from-slate-900 to-brand-600",
        Icon: Ticket
    };
}

export function EventCard({
    event,
    now,
    bookingPending,
    onBook
}: {
    event: Event;
    now: number;
    bookingPending: boolean;
    onBook: (event: Event) => void;
}) {
    const started = Date.parse(event.startsAt) <= now;
    const soldOut = event.seatsAvailable === 0;

    const { gradient, Icon } = categoryStyle(event.category);

    return (
        <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-lg">
            <div className={`relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-br ${gradient}`}>
                <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full border border-white/20" />
                <div className="absolute -bottom-14 -left-12 h-44 w-44 rounded-full border border-white/20" />

                <Icon
                    aria-hidden="true"
                    size={65}
                    strokeWidth={1.25}
                    className="text-white/85"
                />

                <span className="absolute left-4 top-4 rounded-full bg-black/25 px-3 py-1 text-xs font-semibold capitalize text-white">
                    {event.category}
                </span>
            </div>

            <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-medium text-brand-700">
                    {event.eventCode}
                </p>

                <h2 className="mt-2 break-words text-xl font-bold tracking-tight">
                    {event.name}
                </h2>

                <div className="mt-4 space-y-2 text-sm text-slate-600">
                    <p className="flex items-start gap-2">
                        <CalendarDays size={16} className="mt-0.5 shrink-0" />
                        {formatEventDate(event.startsAt)}
                    </p>

                    <p className="flex items-start gap-2 break-all">
                        <MapPin size={16} className="mt-0.5 shrink-0" />
                        {event.venue}
                    </p>
                </div>

                <p className={`mt-5 text-xs font-semibold ${
                    started || soldOut
                        ? "text-red-700"
                        : "text-emerald-700"
                }`}>
                    {started
                        ? "This event has started"
                        : soldOut
                            ? "No seats remaining"
                            : `${event.seatsAvailable} seats available`}
                </p>

                <div className="mt-auto pt-5">
                    <p className="text-xs text-slate-500">
                        Per ticket
                    </p>

                    <p className="mt-1 break-all text-xl font-bold">
                        {formatMoneyMinor(event.ticketPriceMinor)}
                    </p>

                    <button
                        type="button"
                        disabled={started || soldOut || bookingPending}
                        onClick={() => onBook(event)}
                        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:bg-slate-100 disabled:text-slate-500"
                    >
                        {started
                            ? "Event started"
                            : soldOut
                                ? "Sold out"
                                : "Book tickets"}

                        {!started && !soldOut && (
                            <ArrowUpRight size={16} />
                        )}
                    </button>
                </div>
            </div>
        </article>
    );
}
