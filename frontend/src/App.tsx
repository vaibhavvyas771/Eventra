import { Ticket } from "lucide-react";

export default function App() {
    return (
        <main className="min-h-screen bg-page flex items-center justify-center px-6">
            <section className="max-w-md text-center">
                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg">
                    <Ticket size={32} />
                </div>

                <h1 className="text-4xl font-bold tracking-tight text-ink">
                    Eventra
                </h1>

                <p className="mt-4 text-lg text-slate-500">
                    Discover events. Book tickets.
                    Create memories.
                </p>

                <p className="mt-8 text-sm font-medium text-brand-600">
                    Your next experience starts here.
                </p>
            </section>
        </main>
    );
}
