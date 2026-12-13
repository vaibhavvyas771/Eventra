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
    fireEvent,
    render,
    screen
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import { AdminPage } from "./AdminPage";
import { eventsApi } from "../../lib/api";
import type { Event } from "../../types/api";

const event: Event = {
    id: 42,
    eventCode: "EVT001",
    name: "Tech Summit",
    venue: "Mumbai",
    category: "conference",
    startsAt: new Date(
        Date.now() + 864000000
    ).toISOString(),
    ticketPriceMinor: 50000,
    totalSeats: 100,
    seatsAvailable: 80,
    createdAt: new Date().toISOString()
};

beforeEach(() => {
    vi.spyOn(eventsApi, "list")
        .mockResolvedValue([event]);

    vi.spyOn(eventsApi, "create")
        .mockResolvedValue(event);

    vi.spyOn(eventsApi, "update")
        .mockResolvedValue(event);

    vi.spyOn(eventsApi, "remove")
        .mockResolvedValue(undefined);

    vi.spyOn(eventsApi, "addSeats")
        .mockResolvedValue({
            ...event,
            totalSeats: 150,
            seatsAvailable: 130
        });

    vi.spyOn(window, "confirm")
        .mockReturnValue(true);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("Administrator event management", () => {
    it("loads upcoming events", async () => {
        render(<AdminPage />);

        expect(await screen.findByRole("heading", {
            name: "Tech Summit"
        })).toBeInTheDocument();

        expect(screen.getByText("80 / 100 seats"))
            .toBeInTheDocument();
    });

    it("creates an event with exact integer price", async () => {
        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(screen.getByRole("button", {
            name: "Create event"
        }));

        await user.type(
            screen.getByLabelText("Event code"),
            "NEW001"
        );

        await user.type(
            screen.getByLabelText("Event name"),
            "New Conference"
        );

        await user.type(
            screen.getByLabelText("Venue"),
            "Delhi"
        );

        await user.type(
            screen.getByLabelText("Category"),
            "conference"
        );

        const date = new Date(
            Date.now() + 864000000
        );

        const local = new Date(
            date.getTime() - date.getTimezoneOffset() * 60000
        ).toISOString().slice(0, 16);

        fireEvent.change(
            screen.getByLabelText("Start date and time"),
            { target: { value: local } }
        );

        await user.type(
            screen.getByLabelText("Ticket price (₹)"),
            "499.99"
        );

        await user.type(
            screen.getByLabelText("Initial capacity"),
            "100"
        );

        await user.click(screen.getByRole("button", {
            name: "Save event"
        }));

        expect(eventsApi.create).toHaveBeenCalledWith({
            eventCode: "NEW001",
            name: "New Conference",
            venue: "Delhi",
            category: "conference",
            startsAt: new Date(local).toISOString(),
            ticketPriceMinor: 49999,
            totalSeats: 100
        });

        expect(await screen.findByText(
            "Event created successfully."
        )).toBeInTheDocument();
    });

    it("populates edit fields and excludes inventory from updates", async () => {
        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(await screen.findByRole("button", {
            name: "Edit Tech Summit"
        }));

        expect(screen.getByLabelText("Event code"))
            .toHaveValue("EVT001");

        expect(screen.queryByLabelText("Initial capacity"))
            .not.toBeInTheDocument();

        const name = screen.getByLabelText("Event name");

        await user.clear(name);
        await user.type(name, "Updated Summit");

        await user.click(screen.getByRole("button", {
            name: "Save event"
        }));

        expect(eventsApi.update).toHaveBeenCalledWith(42, {
            eventCode: event.eventCode,
            name: "Updated Summit",
            venue: event.venue,
            category: event.category,
            startsAt: event.startsAt,
            ticketPriceMinor: event.ticketPriceMinor
        });
    });

    it("adds seats using the dedicated endpoint", async () => {
        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(await screen.findByRole("button", {
            name: "Add seats to Tech Summit"
        }));

        await user.type(
            screen.getByLabelText("Additional seats"),
            "50"
        );

        await user.click(screen.getByRole("button", {
            name: "Confirm seat addition"
        }));

        expect(eventsApi.addSeats)
            .toHaveBeenCalledWith(42, 50);

        expect(await screen.findByText(
            "Seats added successfully."
        )).toBeInTheDocument();
    });

    it("rejects invalid seat quantities", async () => {
        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(await screen.findByRole("button", {
            name: "Add seats to Tech Summit"
        }));

        await user.type(
            screen.getByLabelText("Additional seats"),
            "1.5"
        );

        await user.click(screen.getByRole("button", {
            name: "Confirm seat addition"
        }));

        expect(screen.getByRole("alert"))
            .toHaveTextContent("Enter a positive whole number.");

        expect(eventsApi.addSeats)
            .not.toHaveBeenCalled();
    });

    it("deletes events after confirmation", async () => {
        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(await screen.findByRole("button", {
            name: "Delete Tech Summit"
        }));

        expect(eventsApi.remove)
            .toHaveBeenCalledWith(42);

        expect(await screen.findByText(
            "Event deleted successfully."
        )).toBeInTheDocument();
    });

    it("does not delete when confirmation is declined", async () => {
        vi.mocked(window.confirm)
            .mockReturnValue(false);

        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(await screen.findByRole("button", {
            name: "Delete Tech Summit"
        }));

        expect(eventsApi.remove)
            .not.toHaveBeenCalled();
    });

    it("preserves events when deletion is rejected", async () => {
        vi.mocked(eventsApi.remove)
            .mockRejectedValue({
                isAxiosError: true,
                response: {
                    status: 409,
                    data: {
                        error: {
                            message: "Cannot delete an upcoming event with confirmed bookings."
                        }
                    }
                }
            });

        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(await screen.findByRole("button", {
            name: "Delete Tech Summit"
        }));

        expect(await screen.findByRole("alert"))
            .toHaveTextContent("confirmed bookings");

        expect(await screen.findByRole("heading", {
            name: "Tech Summit"
        })).toBeInTheDocument();
    });

    it("prevents repeated seat-addition submissions", async () => {
        let resolve!: (value: Event) => void;

        vi.mocked(eventsApi.addSeats)
            .mockReturnValue(new Promise(done => {
                resolve = done;
            }));

        const user = userEvent.setup();

        render(<AdminPage />);

        await user.click(await screen.findByRole("button", {
            name: "Add seats to Tech Summit"
        }));

        await user.type(
            screen.getByLabelText("Additional seats"),
            "50"
        );

        await user.dblClick(screen.getByRole("button", {
            name: "Confirm seat addition"
        }));

        expect(eventsApi.addSeats)
            .toHaveBeenCalledTimes(1);

        await act(async () => resolve(event));
    });
});
