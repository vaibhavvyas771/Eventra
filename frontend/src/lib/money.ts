const moneyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    numberingSystem: "latn",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

export function formatMoneyMinor(
    amount: number | string
): string {
    let minorUnits: bigint;

    if (typeof amount === "number") {
        if (!Number.isSafeInteger(amount) || amount < 0) {
            throw new RangeError(
                "Amount must be a non-negative safe integer."
            );
        }

        minorUnits = BigInt(amount);
    } else if (
        typeof amount === "string" &&
        /^(0|[1-9][0-9]*)$/.test(amount)
    ) {
        minorUnits = BigInt(amount);
    } else {
        throw new RangeError(
            "Amount must be a non-negative decimal integer string."
        );
    }

    const wholeUnits = minorUnits / 100n;

    const fractionalUnits = (minorUnits % 100n)
        .toString()
        .padStart(2, "0");

    return moneyFormatter
        .formatToParts(wholeUnits)
        .map(part =>
            part.type === "fraction"
                ? fractionalUnits
                : part.value
        )
        .join("");
}
