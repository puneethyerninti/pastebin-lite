import Link from "next/link";
import { Header } from "@/components/Header";

export default function PasteNotFound() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center shadow-sm">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500">
            404 · Unavailable
          </p>
          <h1 className="mt-2 text-xl font-semibold text-zinc-900">
            Paste not found or expired
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600">
            This paste does not exist, has reached its time expiration, or has
            exhausted its maximum number of views.
          </p>
          <div className="mt-6">
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
            >
              Create a New Paste
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
