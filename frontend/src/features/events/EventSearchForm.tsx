import {
    useState,
    type FormEvent
} from "react";

import {
    Search,
    SlidersHorizontal,
    RotateCcw
} from "lucide-react";

import {
    emptySearchForm,
    buildSearchFilters,
    type SearchForm
} from "../../lib/validation";

import type { EventSearchFilters } from "../../types/api";

const inputClass =
    "w-full min-w-0 rounded-xl border border-slate-200 " +
    "bg-white px-3 py-3 text-sm focus:border-brand-500";

export function EventSearchForm({
    onSearch
}: {
    onSearch: (filters: EventSearchFilters) => void;
}) {
    const [form, setForm] = useState<SearchForm>({
        ...emptySearchForm
    });

    const [advanced, setAdvanced] = useState(false);
    const [error, setError] = useState("");

    function update(field: keyof SearchForm, value: string) {
        setForm(previous => ({
            ...previous,
            [field]: value
        }));
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            const filters = buildSearchFilters(form);

            setError("");
            onSearch(filters);
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Invalid search filters."
            );
        }
    }

    function reset() {
        setForm({ ...emptySearchForm });
        setError("");
        onSearch({});
    }

    return (
        <form
            onSubmit={submit}
            className="relative -mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-md"
        >
            <div className="grid gap-4 md:grid-cols-3">
                <div>
                    <label htmlFor="search-name" className="mb-2 block text-sm font-medium">
                        Event name
                    </label>

                    <input
                        id="search-name"
                        value={form.name}
                        maxLength={200}
                        onChange={e => update("name", e.target.value)}
                        placeholder="Search by name"
                        className={inputClass}
                    />
                </div>

                <div>
                    <label htmlFor="search-venue" className="mb-2 block text-sm font-medium">
                        Venue
                    </label>

                    <input
                        id="search-venue"
                        value={form.venue}
                        maxLength={200}
                        onChange={e => update("venue", e.target.value)}
                        placeholder="City or venue"
                        className={inputClass}
                    />
                </div>

                <div>
                    <label htmlFor="search-category" className="mb-2 block text-sm font-medium">
                        Category
                    </label>

                    <input
                        id="search-category"
                        value={form.category}
                        maxLength={64}
                        onChange={e => update("category", e.target.value)}
                        placeholder="e.g. concert"
                        className={inputClass}
                    />
                </div>
            </div>

            {advanced && (
                <div
                    id="advanced-search"
                    className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4"
                >
                    {([
                        ["dateFrom", "From date", "date"],
                        ["dateTo", "To date", "date"],
                        ["minPrice", "Minimum price (₹)", "text"],
                        ["maxPrice", "Maximum price (₹)", "text"]
                    ] as const).map(([field, label, type]) => (
                        <div key={field}>
                            <label
                                htmlFor={field}
                                className="mb-2 block text-sm font-medium"
                            >
                                {label}
                            </label>

                            <input
                                id={field}
                                type={type}
                                inputMode={
                                    type === "text"
                                        ? "decimal"
                                        : undefined
                                }
                                value={form[field]}
                                onChange={e => update(field, e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    ))}

                    <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">
                        Dates use your local timezone. The selected end date is included.
                    </p>
                </div>
            )}

            {error && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                    {error}
                </p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button
                    type="button"
                    aria-expanded={advanced}
                    aria-controls={advanced ? "advanced-search" : undefined}
                    onClick={() => setAdvanced(value => !value)}
                    className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700"
                >
                    <SlidersHorizontal size={17} />
                    Advanced filters
                </button>

                <div className="flex flex-wrap gap-3">
                    <button
                        type="button"
                        onClick={reset}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
                    >
                        <RotateCcw size={15} />
                        Reset
                    </button>

                    <button
                        type="submit"
                        className="flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                        <Search size={17} />
                        Search events
                    </button>
                </div>
            </div>
        </form>
    );
}
