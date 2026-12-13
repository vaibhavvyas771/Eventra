import { describe, expect, it } from "vitest";
import { formatMoneyMinor } from "./money";

describe("formatMoneyMinor", () => {
    it.each([
        [0, "₹0.00"],
        [1, "₹0.01"],
        [5, "₹0.05"],
        [99, "₹0.99"],
        [100, "₹1.00"],
        [105, "₹1.05"],
        [150050, "₹1,500.50"],
        [123456789, "₹12,34,567.89"]
    ] as const)(
        "formats %s minor units as %s",
        (amount, expected) => {
            expect(formatMoneyMinor(amount)).toBe(expected);
        }
    );

    it("supports PostgreSQL decimal strings", () => {
        expect(formatMoneyMinor("150050"))
            .toBe("₹1,500.50");
    });

    it("supports zero as a string", () => {
        expect(formatMoneyMinor("0"))
            .toBe("₹0.00");
    });

    it("supports the maximum safe integer", () => {
        expect(formatMoneyMinor(Number.MAX_SAFE_INTEGER))
            .toBe("₹9,00,71,99,25,47,409.91");
    });

    it("preserves amounts above the safe integer range", () => {
        expect(formatMoneyMinor("9007199254740993"))
            .toBe("₹9,00,71,99,25,47,409.93");
    });

    it("preserves the maximum booking calculation", () => {
        expect(formatMoneyMinor("4611686014132420609"))
            .toBe("₹46,11,68,60,14,13,24,206.09");
    });

    it("supports the PostgreSQL BIGINT maximum", () => {
        expect(formatMoneyMinor("9223372036854775807"))
            .toBe("₹92,23,37,20,36,85,47,758.07");
    });

    it("formats equivalent numbers and strings identically", () => {
        expect(formatMoneyMinor(49999))
            .toBe(formatMoneyMinor("49999"));
    });

    it.each([
        -1,
        1.5,
        NaN,
        Infinity,
        -Infinity,
        Number.MAX_SAFE_INTEGER + 1
    ])("rejects invalid number %s", amount => {
        expect(() => formatMoneyMinor(amount))
            .toThrow(RangeError);
    });

    it.each([
        "",
        " ",
        "-100",
        "+100",
        "1.50",
        "1e3",
        "01",
        " 100 ",
        "₹100",
        "1,000",
        "abc"
    ])("rejects invalid string %s", amount => {
        expect(() => formatMoneyMinor(amount))
            .toThrow(RangeError);
    });
});
