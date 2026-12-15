'use client';

import LetterGlitch from "@/components/reactbits/LetterGlitch";

interface AppBackdropProps {
  variant?: "default" | "danger";
}

export function AppBackdrop({ variant = "default" }: AppBackdropProps) {
  const glitchColors =
    variant === "danger"
      ? ["#fb7185", "#f97316", "#ffffff"]
      : ["#ffffff", "#61dca3", "#34d399"];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <LetterGlitch
        glitchColors={glitchColors}
        baseColor="#d4d4d8"
        baseOpacity={0.12}
        glitchAmount={0.38}
        speed={0.85}
        flow={0.55}
        density={0.85}
        fontSize={14}
        spacing={0.65}
        edgeFade={0.12}
        centerFade={0.78}
        clickEffect="tear"
        cursorRadius={150}
        backgroundColor="#09090b"
      />
    </div>
  );
}
