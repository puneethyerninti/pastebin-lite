import { AppBackdrop } from "@/components/AppBackdrop";
import { CreatePasteForm } from "@/components/CreatePasteForm";
import { Header } from "@/components/Header";
import ShinyText from "@/components/reactbits/ShinyText";

export default function HomePage() {
  return (
    <div className="relative min-h-screen bg-zinc-950">
      <AppBackdrop />
      <div className="relative z-10">
        <Header />
        <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
              <ShinyText
                text="Share a text paste"
                color="#fafafa"
                shineColor="#61dca3"
                speed={2.5}
                delay={2.5}
                shineWidth={40}
                softness={0.85}
                glow={0.22}
              />
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Create an instant shareable link with optional time-based expiry
              and view-count limits.
            </p>
          </div>

          <CreatePasteForm />
        </main>
      </div>
    </div>
  );
}
