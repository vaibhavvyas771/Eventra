import { describe, expect, it } from "vitest";

import {
    parsePriceMinor,
    parseQuantity,
    buildSearchFilters,
    emptySearchForm
} from "./validation";

describe("Price conversion", () => {
    it.each([
        ["0", 0],
        ["500", 50000],
        ["499.99", 49999],
        ["0.50", 50],
        ["1.1", 110],
        ["21474836.47", 2147483647]
    ])("converts %s rupees into %s paise", (input, expected) => {
        expect(parsePriceMinor(input)).toBe(expected);
    });

    it.each([
        "", "-1", "1.001", "1e3",
        "abc", "21474836.48"
    ])("rejects invalid price %s", input => {
        expect(() => parsePriceMinor(input)).toThrow();
    });
});

describe("Quantity validation", () => {
    it("accepts exact remaining capacity", () => {
        expect(parseQuantity("5", 5)).toBe(5);
    });

    it.each([
        "", "0", "-1", "1.5",
        "1e2", "6", "abc"
    ])("rejects invalid quantity %s", input => {
        expect(() => parseQuantity(input, 5)).toThrow();
    });
});

describe("Search filter conversion", () => {
    it("omits empty filters", () => {
        expect(buildSearchFilters(emptySearchForm))
            .toEqual({});
    });

    it("combines text and exact price filters", () => {
        expect(buildSearchFilters({
            ...emptySearchForm,
            name: " Tech ",
            venue: "Mumbai",
            category: "conference",
            minPrice: "0",
            maxPrice: "499.99"
        })).toEqual({
            name: "Tech",
            venue: "Mumbai",
            category: "conference",
            minPriceMinor: 0,
            maxPriceMinor: 49999
        });
    });

    it("rejects reversed price ranges", () => {
        expect(() => buildSearchFilters({
            ...emptySearchForm,
            minPrice: "100",
            maxPrice: "50"
        })).toThrow();
    });

    it("rejects reversed date ranges", () => {
        expect(() => buildSearchFilters({
            ...emptySearchForm,
            dateFrom: "2027-02-01",
            dateTo: "2027-01-01"
        })).toThrow();
    });

    it("includes the complete selected end date", () => {
        const result = buildSearchFilters({
            ...emptySearchForm,
            dateFrom: "2027-01-20",
            dateTo: "2027-01-20"
        });

        expect(result.dateFrom).toBe(
            new Date(2027, 0, 20).toISOString()
        );

        expect(result.dateTo).toBe(
            new Date(2027, 0, 21).toISOString()
        );
    });
});
