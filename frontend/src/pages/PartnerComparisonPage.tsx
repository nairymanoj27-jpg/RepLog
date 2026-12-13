import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck2,
  Check,
  Dumbbell,
  Flame,
  LineChart as LineChartIcon,
  LockKeyhole,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, Spinner } from "@/components/LoadingState";
import { ErrorState } from "@/components/ErrorState";
import { EmptyState } from "@/components/EmptyState";
import {
  ExerciseComparisonChart,
  PartnerWeeklyChart,
} from "@/charts/PartnerComparisonCharts";
import { partnerService } from "@/services/partnerService";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/contexts/ToastContext";
import { formatISODate, formatNumber } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type {
  ComparisonTotals,
  ExerciseComparisonSide,
  PartnerComparison,
  PartnerRange,
} from "@/types";

const ranges: { value: PartnerRange; label: string }[] = [
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "365d", label: "1 year" },
];

const emptyTotals: ComparisonTotals = {
  sessions: 0,
  active_days: 0,
  total_volume: 0,
  consistency_pct: 0,
  current_streak: 0,
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function SideStats({
  side,
  label,
  tone,
}: {
  side: ExerciseComparisonSide;
  label: string;
  tone: "accent" | "warning";
}) {
  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-2.5",
        tone === "accent"
          ? "border-accent/20 bg-accent/[0.05]"
          : "border-warning/20 bg-warning/[0.04]",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-ink-faint">
          {label}
        </p>
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            tone === "accent" ? "bg-accent" : "bg-warning",
          )}
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
        <span className="text-ink-faint">Latest</span>
        <span className="text-right font-medium tabular-nums text-ink">
          {formatNumber(side.latest_top_weight, 2)} kg
        </span>
        <span className="text-ink-faint">Change</span>
        <span
          className={cn(
            "text-right font-medium tabular-nums",
            side.weight_change > 0
              ? "text-accent"
              : side.weight_change < 0
                ? "text-danger"
                : "text-ink",
          )}
        >
          {side.weight_change > 0 ? "+" : ""}
          {formatNumber(side.weight_change, 2)} kg
        </span>
        <span className="text-ink-faint">Volume</span>
        <span className="text-right font-medium tabular-nums text-ink">
          {formatNumber(side.total_volume, 0)} kg
        </span>
        <span className="text-ink-faint">Sessions</span>
        <span className="text-right font-medium tabular-nums text-ink">
          {side.sessions}
        </span>
      </div>
    </div>
  );
}

export function PartnerComparisonPage() {
  const { partnerId = "" } = useParams<{ partnerId: string }>();
  const { toast } = useToast();
  const [range, setRange] = useState<PartnerRange>("90d");
  const [changing, setChanging] = useState(false);

  const { data, loading, error, reload } = useApi<PartnerComparison>(
    () => partnerService.getComparison(partnerId, range),
    [partnerId, range],
  );

  const toggleSharing = async () => {
    if (!data) return;
    setChanging(true);
    try {
      const sharing = await partnerService.setComparison(
        partnerId,
        !data.sharing.you_share,
      );
      toast({
        title: sharing.you_share ? "Progress sharing enabled" : "Progress sharing revoked",
        description: sharing.enabled
          ? "Comparison is now available to both of you."
          : sharing.you_share
            ? "Waiting for your partner to opt in."
            : "Comparison data is hidden immediately.",
        variant: "success",
      });
      await reload();
    } catch (err) {
      toast({
        title: "Could not update sharing",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setChanging(false);
    }
  };

  if (loading && !data) return <PageLoading label="Loading progress comparison" />;
  if (error && !data) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Training partner"
          title="Comparison unavailable"
          description="This partner comparison could not be loaded."
        />
        <ErrorState message={error} onRetry={() => void reload()} />
        <Link to="/partners" className="btn-secondary w-fit">
          <ArrowLeft className="h-4 w-4" />
          Back to partners
        </Link>
      </div>
    );
  }
  if (!data) return null;

  const partner = data.partner;
  const you = data.you_totals ?? emptyTotals;
  const them = data.partner_totals ?? emptyTotals;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Progress comparison"
        title={
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-warning/25 bg-warning/10 text-sm font-semibold text-warning">
              {initials(partner.display_name)}
            </span>
            You vs. {partner.display_name}
          </span>
        }
        description="Opt-in progress comparison. Exercises are matched only when the muscle group and normalized exercise name are identical."
        actions={
          <>
            <Link to={`/partners/${partner.id}`} className="btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Shared activity
            </Link>
            <Link to="/partners" className="btn-ghost">
              All partners
            </Link>
          </>
        }
      />

      <div className="app-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="h-4 w-4 text-accent" />
          <p className="text-xs text-ink-muted">
            {formatISODate(data.start_date)} to {formatISODate(data.end_date)}
          </p>
          {loading && <Spinner className="h-3.5 w-3.5 text-accent" />}
        </div>
        <div
          className="inline-flex rounded-lg border border-line bg-[#141915] p-0.5"
          role="group"
          aria-label="Comparison date range"
        >
          {ranges.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setRange(item.value)}
              aria-pressed={range === item.value}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-[11px] font-medium transition",
                range === item.value
                  ? "bg-elevated text-ink shadow-sm"
                  : "text-ink-faint hover:text-ink-muted",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {!data.enabled ? (
        <section className="app-card overflow-hidden" aria-labelledby="comparison-locked-heading">
          <div className="border-b border-line bg-[#141915] px-5 py-8 text-center sm:py-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-elevated text-ink-muted">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <h2
              id="comparison-locked-heading"
              className="mt-4 text-lg font-semibold tracking-tight text-ink"
            >
              Comparison is locked
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-ink-muted">
              Both training partners must explicitly opt in. No weights, reps,
              volume or consistency data is returned until then.
            </p>

            <div className="mx-auto mt-5 flex max-w-md flex-col gap-2 text-left">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2.5">
                <span className="flex items-center gap-2 text-[11px] text-ink-muted">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-accent/20 bg-accent/10 text-[9px] font-semibold text-accent">
                    You
                  </span>
                  Your sharing
                </span>
                <span
                  className={cn(
                    "badge py-0.5",
                    data.sharing.you_share
                      ? "border-accent/25 bg-accent/10 text-accent"
                      : "border-line bg-elevated text-ink-muted",
                  )}
                >
                  {data.sharing.you_share ? (
                    <>
                      <Check className="h-3 w-3" />
                      Opted in
                    </>
                  ) : (
                    "Not shared"
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2.5">
                <span className="flex items-center gap-2 text-[11px] text-ink-muted">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-warning/25 bg-warning/10 text-[9px] font-semibold uppercase text-warning">
                    {initials(partner.display_name)}
                  </span>
                  {partner.display_name}&apos;s sharing
                </span>
                <span
                  className={cn(
                    "badge py-0.5",
                    data.sharing.partner_shares
                      ? "border-accent/25 bg-accent/10 text-accent"
                      : "border-line bg-elevated text-ink-muted",
                  )}
                >
                  {data.sharing.partner_shares ? (
                    <>
                      <Check className="h-3 w-3" />
                      Opted in
                    </>
                  ) : (
                    "Not shared"
                  )}
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void toggleSharing()}
                disabled={changing}
                className={data.sharing.you_share ? "btn-secondary" : "btn-primary"}
              >
                {changing ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {data.sharing.you_share
                  ? "Revoke my progress sharing"
                  : "Share my progress"}
              </button>
            </div>
            <p className="mx-auto mt-3 max-w-md text-[10px] leading-5 text-ink-faint">
              {data.sharing.you_share
                ? `You are sharing. ${partner.display_name} must also opt in before comparison data appears.`
                : data.sharing.partner_shares
                  ? `${partner.display_name} has opted in. Their data will remain hidden until you opt in.`
                  : "Neither of you has opted in. Shared activity remains limited to dates, muscle groups and exercise counts."}
            </p>
          </div>

          <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
            {[
              {
                icon: Scale,
                title: "Exact exercise matches",
                text: "Bench Press is only compared with Bench Press in the same muscle group.",
              },
              {
                icon: LineChartIcon,
                title: "Strength and volume",
                text: "Top-set weight, total volume and session consistency over the selected window.",
              },
              {
                icon: UsersRound,
                title: "Revocable at any time",
                text: "Revoking access immediately hides comparison data from both sides.",
              },
            ].map((item) => (
              <div key={item.title} className="rounded-lg border border-line bg-[#141915] p-3">
                <item.icon className="h-4 w-4 text-accent" />
                <p className="mt-2 text-[11px] font-medium text-ink">{item.title}</p>
                <p className="mt-1 text-[10px] leading-5 text-ink-faint">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="badge w-fit border-accent/25 bg-accent/10 text-accent">
              <Check className="h-3 w-3" />
              Mutual comparison active
            </span>
            <button
              type="button"
              onClick={() => void toggleSharing()}
              disabled={changing}
              className="btn-ghost min-h-8 px-2 text-[10px] text-ink-faint hover:text-danger"
            >
              {changing ? <Spinner className="h-3.5 w-3.5" /> : <LockKeyhole className="h-3.5 w-3.5" />}
              Revoke progress sharing
            </button>
          </div>

          <section className="app-card overflow-hidden" aria-labelledby="comparison-totals-heading">
            <div className="border-b border-line px-4 py-4 sm:px-5">
              <h2
                id="comparison-totals-heading"
                className="text-sm font-semibold text-ink"
              >
                Training totals
              </h2>
              <p className="mt-1 text-[10px] text-ink-faint">
                All saved sessions in this window, including exercises you do not
                share.
              </p>
            </div>
            <div className="divide-y divide-line/70">
              {[
                {
                  icon: Dumbbell,
                  label: "Workout sessions",
                  you: `${you.sessions}`,
                  them: `${them.sessions}`,
                },
                {
                  icon: CalendarCheck2,
                  label: "Active days",
                  you: `${you.active_days}`,
                  them: `${them.active_days}`,
                },
                {
                  icon: Scale,
                  label: "Total volume",
                  you: `${formatNumber(you.total_volume, 0)} kg`,
                  them: `${formatNumber(them.total_volume, 0)} kg`,
                },
                {
                  icon: TrendingUp,
                  label: "Consistency",
                  you: `${formatNumber(you.consistency_pct, 1)}%`,
                  them: `${formatNumber(them.consistency_pct, 1)}%`,
                },
                {
                  icon: Flame,
                  label: "Current streak",
                  you: `${you.current_streak} day${you.current_streak === 1 ? "" : "s"}`,
                  them: `${them.current_streak} day${them.current_streak === 1 ? "" : "s"}`,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-2.5 sm:px-5"
                >
                  <span className="flex items-center gap-2 text-[11px] font-medium tabular-nums text-accent">
                    {row.you}
                  </span>
                  <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.08em] text-ink-faint">
                    <row.icon className="h-3 w-3" />
                    {row.label}
                  </span>
                  <span className="text-right text-[11px] font-medium tabular-nums text-warning">
                    {row.them}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="app-card p-4 sm:p-5" aria-labelledby="weekly-comparison-heading">
            <div className="flex items-start gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-ink-muted">
                <CalendarCheck2 className="h-4 w-4" />
              </span>
              <div>
                <h2
                  id="weekly-comparison-heading"
                  className="text-sm font-semibold text-ink"
                >
                  Weekly workout activity
                </h2>
                <p className="mt-0.5 text-[10px] text-ink-faint">
                  Sessions saved per week. Volume is counted only from real sets.
                </p>
              </div>
            </div>
            <div className="mt-4">
              <PartnerWeeklyChart weeks={data.weekly} partnerName={partner.display_name} />
            </div>
          </section>

          <section className="space-y-3" aria-labelledby="exercise-comparison-heading">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2
                  id="exercise-comparison-heading"
                  className="text-sm font-semibold text-ink"
                >
                  Matching exercises
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Only the same exercise in the same muscle group is compared.
                </p>
              </div>
              <span className="badge border-line bg-elevated text-ink-muted">
                {data.common_exercises.length} matched
              </span>
            </div>

            {data.common_exercises.length === 0 ? (
              <EmptyState
                icon={Dumbbell}
                title="No matching exercises in this window"
                description={`You and ${partner.display_name} have not logged the same exercise in the selected window. Different exercises are never treated as equivalent.`}
              />
            ) : (
              <div className="space-y-3">
                {data.common_exercises.map((comparison) => (
                  <article
                    key={`${comparison.muscle_group.id}-${comparison.exercise_name}`}
                    className="app-card p-4 sm:p-5"
                    aria-label={`${comparison.exercise_name} comparison`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-ink">
                            {comparison.exercise_name}
                          </h3>
                          <span className="badge border-line bg-elevated py-0.5 text-ink-muted">
                            {comparison.muscle_group.name}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-ink-faint">
                          Target {comparison.you.target_reps} reps · Top-set weight
                          per session
                        </p>
                      </div>
                      <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                        <Sparkles className="h-3 w-3 text-accent" />
                        Same exercise
                      </span>
                    </div>

                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <SideStats
                        side={comparison.you}
                        label="You"
                        tone="accent"
                      />
                      <SideStats
                        side={comparison.partner}
                        label={partner.display_name}
                        tone="warning"
                      />
                    </div>

                    <div className="mt-4 border-t border-line/70 pt-3">
                      <p className="flex items-center gap-1.5 text-[10px] font-medium text-ink-muted">
                        <ArrowUpRight className="h-3 w-3 text-accent" />
                        Strength progression
                      </p>
                      <div className="mt-2">
                        <ExerciseComparisonChart
                          comparison={comparison}
                          partnerName={partner.display_name}
                        />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
