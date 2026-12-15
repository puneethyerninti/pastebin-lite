import Link from "next/link";
import { AppBackdrop } from "@/components/AppBackdrop";
import { Header } from "@/components/Header";
import ShinyText from "@/components/reactbits/ShinyText";

export default function PasteNotFound() {
  return (
    <div className="relative min-h-screen bg-zinc-950">
      <AppBackdrop variant="danger" />
      <div className="relative z-10">
        <Header />
        <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          <div className="rounded-xl border border-rose-500/30 bg-zinc-900/85 p-8 text-center shadow-2xl backdrop-blur-md">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-rose-400">
              404 · Unavailable
            </p>
            <h1 className="mt-2 text-xl font-semibold text-zinc-50">
              <ShinyText
                text="Paste not found or expired"
                color="#fafafa"
                shineColor="#fb7185"
                speed={2.4}
                delay={1.5}
                shineWidth={42}
                glow={0.25}
              />
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              This paste does not exist, has reached its time expiration, or has
              exhausted its maximum number of views.
            </p>
            <div className="mt-6">
              <Link
                href="/"
                className="inline-flex items-center justify-center rounded-md bg-emerald-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300"
              >
                Create a New Paste
              </Link>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
