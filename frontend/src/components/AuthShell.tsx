import type { ReactNode } from "react";
import { Activity, HeartPulse, LineChart, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";

const features = [
  {
    icon: LineChart,
    title: "Real progression",
    description: "Exercise-level charts built only from saved sets.",
  },
  {
    icon: HeartPulse,
    title: "Recovery-aware",
    description: "Next-day feedback shapes when load can increase.",
  },
  {
    icon: ShieldCheck,
    title: "Your data only",
    description: "Private sessions, independent streaks, no guesswork.",
  },
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-bg">
      <div
        className="pointer-events-none absolute -left-40 -top-48 h-[440px] w-[440px] rounded-full bg-accent/[0.055] blur-[90px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.22] [background-image:linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)]"
        aria-hidden="true"
      />
      <div className="relative grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="hidden flex-col justify-between border-r border-line px-12 py-10 lg:flex xl:px-16">
          <Logo />
          <div className="max-w-[520px]">
            <p className="eyebrow flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-accent" />
              Personal training log
            </p>
            <h1 className="mt-4 text-[42px] font-semibold leading-[1.06] tracking-[-0.035em] text-ink xl:text-[50px]">
              Your training.
              <br />
              Your progress.
              <br />
              <span className="text-accent">Your records.</span>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-7 text-ink-muted">
              REPLOG turns every saved set into a record you can trust — six muscle
              groups, a year of consistency, recovery check-ins and cautious,
              performance-based overload.
            </p>
            <div className="mt-9 grid gap-3 sm:grid-cols-3">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="rounded-xl border border-line bg-card/70 p-3.5 backdrop-blur-sm"
                  >
                    <Icon className="h-4 w-4 text-accent" />
                    <p className="mt-2.5 text-xs font-medium text-ink">{feature.title}</p>
                    <p className="mt-1 text-[10px] leading-4 text-ink-faint">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="text-[10px] leading-5 text-ink-faint">
            Workout dates and recovery scheduling use Asia/Kolkata · Weights are never
            changed automatically.
          </p>
        </aside>

        <main className="flex items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-[400px]">
            <div className="mb-8 lg:hidden">
              <Logo />
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
