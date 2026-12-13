import { describe, expect, it } from "vitest";

import {
    buildEventSearchQuery
} from "../src/modules/events/event-search.query.js";

describe("Event search query builder", () => {
    it("excludes deleted and started events", () => {
        const query = buildEventSearchQuery({});

        expect(query.text).toContain("deleted_at IS NULL");

        expect(query.text).toContain(
            "starts_at > statement_timestamp()"
        );

        expect(query.text).toContain(
            "ORDER BY starts_at ASC, id ASC"
        );

        expect(query.values).toEqual([]);
    });

    it("parameterizes name searches", () => {
        const query = buildEventSearchQuery({
            name: "Tech"
        });

        expect(query.text).toContain(
            "name ILIKE $1 ESCAPE '!'"
        );

        expect(query.values).toEqual(["%Tech%"]);
    });

    it("parameterizes venue searches", () => {
        const query = buildEventSearchQuery({
            venue: "Mumbai"
        });

        expect(query.text).toContain(
            "venue ILIKE $1 ESCAPE '!'"
        );

        expect(query.values).toEqual(["%Mumbai%"]);
    });

    it("uses exact case-insensitive category matching", () => {
        const query = buildEventSearchQuery({
            category: "Conference"
        });

        expect(query.text).toContain(
            "LOWER(category) = LOWER($1::text)"
        );

        expect(query.values).toEqual(["Conference"]);
    });

    it("combines filters using AND", () => {
        const query = buildEventSearchQuery({
            name: "Tech",
            venue: "Mumbai",
            category: "conference",
            minPriceMinor: 50000
        });

        expect(query.text).toContain(
            "AND name ILIKE $1 ESCAPE '!'"
        );

        expect(query.text).toContain(
            "AND venue ILIKE $2 ESCAPE '!'"
        );

        expect(query.text).toContain(
            "AND LOWER(category) = LOWER($3::text)"
        );

        expect(query.text).toContain(
            "AND ticket_price_minor >= $4"
        );

        expect(query.values).toEqual([
            "%Tech%",
            "%Mumbai%",
            "conference",
            50000
        ]);
    });

    it("uses inclusive lower and exclusive upper date boundaries", () => {
        const dateFrom = "2027-01-01T00:00:00Z";
        const dateTo = "2027-02-01T00:00:00Z";

        const query = buildEventSearchQuery({
            dateFrom,
            dateTo
        });

        expect(query.text).toContain(
            "starts_at >= $1::timestamptz"
        );

        expect(query.text).toContain(
            "starts_at < $2::timestamptz"
        );

        expect(query.values).toEqual([
            dateFrom,
            dateTo
        ]);
    });

    it("supports inclusive price boundaries", () => {
        const query = buildEventSearchQuery({
            minPriceMinor: 50000,
            maxPriceMinor: 100000
        });

        expect(query.text).toContain(
            "ticket_price_minor >= $1"
        );

        expect(query.text).toContain(
            "ticket_price_minor <= $2"
        );

        expect(query.values).toEqual([
            50000,
            100000
        ]);
    });

    it("preserves zero-valued price filters", () => {
        const query = buildEventSearchQuery({
            minPriceMinor: 0,
            maxPriceMinor: 0
        });

        expect(query.text).toContain(
            "ticket_price_minor >= $1"
        );

        expect(query.text).toContain(
            "ticket_price_minor <= $2"
        );

        expect(query.values).toEqual([0, 0]);
    });

    it("generates continuous parameter placeholders", () => {
        const query = buildEventSearchQuery({
            venue: "Delhi",
            maxPriceMinor: 100000
        });

        expect(query.text).toContain(
            "venue ILIKE $1 ESCAPE '!'"
        );

        expect(query.text).toContain(
            "ticket_price_minor <= $2"
        );

        expect(query.values).toEqual([
            "%Delhi%",
            100000
        ]);
    });

    it.each([
        ["100%", "%100!%%"],
        ["Stage_1", "%Stage!_1%"],
        ["Wow!", "%Wow!!%"],
        ["!%_", "%!!!%!_%"],
        ["a\\b", "%a\\b%"]
    ])("escapes literal characters in %s", (input, expected) => {
        const query = buildEventSearchQuery({
            name: input
        });

        expect(query.values).toEqual([expected]);

        expect(query.text).toContain("ESCAPE '!'");
    });

    it("does not interpolate untrusted input into SQL", () => {
        const input = "' OR 1=1 --";

        const query = buildEventSearchQuery({
            name: input
        });

        expect(query.text).not.toContain(input);

        expect(query.values).toEqual([
            "%' OR 1=1 --%"
        ]);
    });

    it("does not retain filters between invocations", () => {
        buildEventSearchQuery({
            name: "Tech",
            minPriceMinor: 100
        });

        const query = buildEventSearchQuery({});

        expect(query.values).toEqual([]);
        expect(query.text).not.toContain("$1");
        expect(query.text).not.toContain("ILIKE");
    });

    it("supports all seven optional filters", () => {
        const filters = {
            name: "Tech",
            venue: "Mumbai",
            category: "conference",
            dateFrom: "2027-01-01T00:00:00Z",
            dateTo: "2027-02-01T00:00:00Z",
            minPriceMinor: 0,
            maxPriceMinor: 200000
        };

        const query = buildEventSearchQuery(filters);

        expect(query.text.match(/\$\d+/g)).toEqual([
            "$1", "$2", "$3", "$4",
            "$5", "$6", "$7"
        ]);

        expect(query.values).toEqual([
            "%Tech%",
            "%Mumbai%",
            "conference",
            filters.dateFrom,
            filters.dateTo,
            0,
            200000
        ]);
    });
});
