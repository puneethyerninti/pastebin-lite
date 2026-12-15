import Link from "next/link";
import ShinyText from "@/components/reactbits/ShinyText";

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-100 transition hover:opacity-90"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-emerald-400/30 bg-emerald-400/10 font-mono text-xs font-bold text-emerald-300"
          >
            &gt;_
          </span>
          <ShinyText
            text="Pastebin Lite"
            color="#e4e4e7"
            shineColor="#61dca3"
            speed={2.6}
            delay={2.2}
            shineWidth={38}
            softness={0.85}
            glow={0.2}
          />
        </Link>

        <nav aria-label="Primary navigation">
          <Link
            href="/"
            className="rounded-md border border-zinc-700/80 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-400/50 hover:bg-zinc-800 hover:text-white"
          >
            New Paste
          </Link>
        </nav>
      </div>
    </header>
  );
}
