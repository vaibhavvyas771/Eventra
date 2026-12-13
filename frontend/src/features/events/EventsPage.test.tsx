import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi
} from "vitest";

import {
    act,
    render,
    screen,
    within
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import { EventsPage } from "./EventsPage";
import { eventsApi, bookingsApi } from "../../lib/api";
import type { Event, Booking } from "../../types/api";

const event: Event = {
    id: 1,
    eventCode: "EVT001",
    name: "Tech Summit",
    venue: "Mumbai",
    category: "conference",
    startsAt: new Date(Date.now() + 864000000).toISOString(),
    ticketPriceMinor: 50000,
    totalSeats: 10,
    seatsAvailable: 5,
    createdAt: new Date().toISOString()
};

const booking: Booking = {
    id: 101,
    eventId: 1,
    userId: 5,
    tickets: 2,
    unitPriceMinor: 60000,
    totalPriceMinor: "120000",
    status: "confirmed",
    bookedAt: new Date().toISOString(),
    cancelledAt: null
};

function deferred<T>() {
    let resolve!: (value: T) => void;

    const promise = new Promise<T>(done => {
        resolve = done;
    });

    return { promise, resolve };
}

beforeEach(() => {
    vi.spyOn(eventsApi, "list").mockResolvedValue([event]);
    vi.spyOn(eventsApi, "search").mockResolvedValue([event]);
    vi.spyOn(bookingsApi, "book").mockResolvedValue(booking);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("Event discovery", () => {
    it("renders upcoming event information", async () => {
        render(<EventsPage />);

        expect(
            await screen.findByRole("heading", {
                name: "Tech Summit"
            })
        ).toBeInTheDocument();

        expect(screen.getByText("₹500.00"))
            .toBeInTheDocument();

        expect(screen.getByText("5 seats available"))
            .toBeInTheDocument();
    });

    it("displays loading before showing an empty result", async () => {
        const pending = deferred<Event[]>();

        vi.mocked(eventsApi.list)
            .mockReturnValue(pending.promise);

        render(<EventsPage />);

        expect(screen.getByText("Loading events…"))
            .toBeInTheDocument();

        expect(screen.queryByText("No events found"))
            .not.toBeInTheDocument();

        await act(async () => pending.resolve([]));

        expect(await screen.findByText("No events found"))
            .toBeInTheDocument();
    });

    it("disables booking for sold-out events", async () => {
        vi.mocked(eventsApi.list).mockResolvedValue([
            { ...event, seatsAvailable: 0 }
        ]);

        render(<EventsPage />);

        expect(await screen.findByRole("button", {
            name: "Sold out"
        })).toBeDisabled();
    });

    it("disables booking for started events", async () => {
        vi.mocked(eventsApi.list).mockResolvedValue([
            {
                ...event,
                startsAt: new Date(Date.now() - 1000).toISOString()
            }
        ]);

        render(<EventsPage />);

        expect(await screen.findByRole("button", {
            name: "Event started"
        })).toBeDisabled();
    });

    it("submits combined search filters", async () => {
        const user = userEvent.setup();

        render(<EventsPage />);

        await user.type(
            screen.getByLabelText("Event name"), "Tech"
        );

        await user.type(
            screen.getByLabelText("Venue"), "Mumbai"
        );

        await user.click(screen.getByRole("button", {
            name: "Search events"
        }));

        expect(eventsApi.search).toHaveBeenCalledWith(
            { name: "Tech", venue: "Mumbai" },
            expect.any(AbortSignal)
        );
    });

    it("does not allow older search results to overwrite newer results", async () => {
        const first = deferred<Event[]>();
        const second = deferred<Event[]>();

        vi.mocked(eventsApi.search)
            .mockReturnValueOnce(first.promise)
            .mockReturnValueOnce(second.promise);

        const user = userEvent.setup();

        render(<EventsPage />);

        const input = screen.getByLabelText("Event name");

        await user.type(input, "Tech");

        await user.click(screen.getByRole("button", {
            name: "Search events"
        }));

        await user.clear(input);
        await user.type(input, "Music");

        await user.click(screen.getByRole("button", {
            name: "Search events"
        }));

        await act(async () => second.resolve([
            { ...event, id: 2, name: "Music Festival" }
        ]));

        await act(async () => first.resolve([event]));

        expect(screen.getByRole("heading", {
            name: "Music Festival"
        })).toBeInTheDocument();

        expect(screen.queryByRole("heading", {
            name: "Tech Summit"
        })).not.toBeInTheDocument();
    });

    it("shows an error when event loading fails", async () => {
        vi.mocked(eventsApi.list)
            .mockRejectedValue(new Error("Network failure"));

        render(<EventsPage />);

        expect(await screen.findByRole("alert"))
            .toBeInTheDocument();

        expect(screen.getByRole("button", {
            name: "Retry"
        })).toBeInTheDocument();
    });
});

describe("Ticket booking", () => {
    it("displays the server-confirmed price and refreshes events", async () => {
        const user = userEvent.setup();

        render(<EventsPage />);

        await user.click(await screen.findByRole("button", {
            name: "Book tickets"
        }));

        const dialog = screen.getByRole("dialog");

        const quantity = within(dialog)
            .getByLabelText("Number of tickets");

        await user.clear(quantity);
        await user.type(quantity, "2");

        expect(within(dialog).getByText("₹1,000.00"))
            .toBeInTheDocument();

        await user.click(within(dialog).getByRole("button", {
            name: "Confirm booking"
        }));

        expect(bookingsApi.book).toHaveBeenCalledWith(1, 2);

        expect(await screen.findByText(
            "Booking confirmed: 2 tickets · ₹1,200.00"
        )).toBeInTheDocument();

        expect(eventsApi.list).toHaveBeenCalledTimes(2);
    });

    it("disables confirmation for an invalid ticket quantity", async () => {
        const user = userEvent.setup();

        render(<EventsPage />);

        await user.click(await screen.findByRole("button", {
            name: "Book tickets"
        }));

        const dialog = screen.getByRole("dialog");

        const quantity = within(dialog)
            .getByLabelText("Number of tickets");

        await user.clear(quantity);
        await user.type(quantity, "6");

        expect(within(dialog).getByRole("button", {
            name: "Confirm booking"
        })).toBeDisabled();

        expect(bookingsApi.book).not.toHaveBeenCalled();
    });

    it("prevents duplicate submissions while a booking is pending", async () => {
        const pending = deferred<Booking>();

        vi.mocked(bookingsApi.book)
            .mockReturnValue(pending.promise);

        const user = userEvent.setup();

        render(<EventsPage />);

        await user.click(await screen.findByRole("button", {
            name: "Book tickets"
        }));

        const button = within(screen.getByRole("dialog"))
            .getByRole("button", {
                name: "Confirm booking"
            });

        await user.dblClick(button);

        expect(bookingsApi.book).toHaveBeenCalledTimes(1);

        await act(async () => pending.resolve(booking));
    });
});
