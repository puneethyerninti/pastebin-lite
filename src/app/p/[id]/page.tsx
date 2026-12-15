import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { PasteViewer } from "@/components/PasteViewer";
import { consumePasteView } from "@/lib/paste-service";
import { InvalidTestTimeError, resolveLogicalNow } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "View Paste — Pastebin Lite",
};

interface PastePageProps {
  params: Promise<{ id: string }>;
}

export default async function PastePage({ params }: PastePageProps) {
  const { id } = await params;
  const requestHeaders = await headers();

  let logicalNow: Date;
  try {
    logicalNow = resolveLogicalNow(requestHeaders);
  } catch (error) {
    if (error instanceof InvalidTestTimeError) {
      return (
        <div className="min-h-screen bg-zinc-50">
          <Header />
          <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-white p-6 shadow-sm"
            >
              <h1 className="text-lg font-semibold text-zinc-900">
                Invalid Request Timestamp
              </h1>
              <p className="mt-1 text-sm text-red-700">{error.message}</p>
              <Link
                href="/"
                className="mt-4 inline-flex rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
              >
                Create a new paste
              </Link>
            </div>
          </main>
        </div>
      );
    }
    throw error;
  }

  const paste = await consumePasteView(id, logicalNow);
  if (!paste) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-zinc-50">
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <PasteViewer pasteId={id} paste={paste} />
      </main>
    </div>
  );
}
