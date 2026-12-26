import type { ReactNode } from "react";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";

const SECURITY_POINTS = [
  {
    icon: ShieldCheck,
    title: "End-to-end encrypted",
    description: "AES-256 encryption runs entirely in your browser.",
  },
  {
    icon: KeyRound,
    title: "Zero-knowledge storage",
    description: "Keys are never sent to the server.",
  },
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full flex bg-[#44485d] text-[#f4f5f9] font-sans">
      {/* Left Brand Panel */}
      <aside className="hidden md:flex md:w-[54%] xl:w-[58%] relative flex-col justify-between gap-8 overflow-hidden bg-[#3a3d50] text-[#f4f5f9] p-8 lg:p-12 xl:p-16 border-r border-white/10">
        {/* Subtle grid + soft ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:48px_48px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full bg-[#6d7499]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 right-0 h-[360px] w-[360px] rounded-full bg-[#2a2d3b]/50 blur-3xl"
        />

        {/* Brand mark */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#2f3242] text-[#f4f5f9] shadow-sm">
            <Lock className="h-4 w-4" strokeWidth={2} />
          </div>
          <span className="text-base font-semibold tracking-tight text-white">
            CryptNotes
          </span>
        </div>

        {/* Center editorial copy */}
        <div className="relative z-10 max-w-md space-y-4 lg:space-y-6">
          <h2 className="text-2xl lg:text-4xl xl:text-[42px] font-semibold leading-[1.15] tracking-tight text-white">
            Private notes, encrypted on your device.
          </h2>
          <p className="text-sm lg:text-[15px] leading-relaxed text-[#c4c8d9]">
            A quiet workspace built for thoughts that should stay yours. Unlock
            your vault locally—even across tabs—without exposing your keys.
          </p>
        </div>

        {/* Minimal security highlight cards */}
        <div className="relative z-10 grid grid-cols-2 gap-3 lg:gap-4 max-w-lg">
          {SECURITY_POINTS.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="space-y-1.5 lg:space-y-2 rounded-xl border border-white/10 bg-[#313445]/90 p-3 lg:p-4 shadow-sm"
            >
              <div className="flex items-center gap-2 text-[#eef0f7]">
                <Icon className="h-4 w-4 text-[#a9b1d1] shrink-0" />
                <span className="text-xs lg:text-sm font-medium">{title}</span>
              </div>
              <p className="text-[11px] lg:text-xs leading-relaxed text-[#a8adc2]">
                {description}
              </p>
            </div>
          ))}
        </div>
      </aside>

      {/* Right Form Panel */}
      <main className="flex w-full md:w-[46%] xl:w-[42%] flex-col justify-center px-6 py-8 md:px-8 lg:px-14 bg-[#44485d]">
        <div className="mx-auto w-full max-w-[420px]">
          {/* Mobile brand header */}
          <div className="mb-4 flex items-center gap-2.5 md:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#313445] text-[#f4f5f9]">
              <Lock className="h-4 w-4" strokeWidth={2} />
            </div>
            <span className="text-base font-semibold tracking-tight text-white">
              CryptNotes
            </span>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#35384a] p-6 lg:p-8 shadow-xl shadow-black/20">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
