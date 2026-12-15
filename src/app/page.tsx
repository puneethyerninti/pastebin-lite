import { CreatePasteForm } from "@/components/CreatePasteForm";
import { Header } from "@/components/Header";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Share a text paste
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Create an instant shareable link with optional time-based expiry and
            view-count limits.
          </p>
        </div>

        <CreatePasteForm />
      </main>
    </div>
  );
}
