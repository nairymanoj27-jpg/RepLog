import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  Dumbbell,
  Link2,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, Spinner } from "@/components/LoadingState";
import { ErrorState } from "@/components/ErrorState";
import { EmptyState } from "@/components/EmptyState";
import { SharedCalendar } from "@/components/SharedCalendar";
import { partnerService } from "@/services/partnerService";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/contexts/ToastContext";
import { formatISODate, relativeDayLabel } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type {
  ComparisonSharingState,
  PartnerDetail,
  PartnerRange,
} from "@/types";

const ranges: { value: PartnerRange; label: string }[] = [
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "365d", label: "1 year" },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatConnected(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function SharingSummary({
  sharing,
  partnerName,
}: {
  sharing: ComparisonSharingState;
  partnerName: string;
}) {
  if (sharing.enabled) {
    return (
      <p className="text-[11px] leading-5 text-ink-muted">
        You both share progress. Comparison includes only exercises you have both
        logged, matched by muscle group and exercise name.
      </p>
    );
  }
  if (sharing.you_share) {
    return (
      <p className="text-[11px] leading-5 text-ink-muted">
        You opted in. Waiting for {partnerName} to enable comparison before any
        progress data is shared.
      </p>
    );
  }
  if (sharing.partner_shares) {
    return (
      <p className="text-[11px] leading-5 text-ink-muted">
        {partnerName} opted in, but you have not. Their progress stays hidden until
        you choose to share yours.
      </p>
    );
  }
  return (
    <p className="text-[11px] leading-5 text-ink-muted">
      Comparison is off. Shared activity still shows dates, muscle groups and
      exercise counts, never weights or reps.
    </p>
  );
}

export function PartnerDetailPage() {
  const { partnerId = "" } = useParams<{ partnerId: string }>();
  const { toast } = useToast();
  const [range, setRange] = useState<PartnerRange>("90d");
  const [changing, setChanging] = useState(false);

  const { data, loading, error, reload } = useApi<PartnerDetail>(
    () => partnerService.getPartner(partnerId, range),
    [partnerId, range],
  );

  const toggleComparison = async () => {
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
          ? "You and your partner can now compare matching exercises."
          : sharing.you_share
            ? "Your partner must also opt in before comparison data is shown."
            : "Comparison data is hidden again immediately.",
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

  if (loading && !data) return <PageLoading label="Loading shared training activity" />;
  if (error && !data) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Training partner"
          title="Shared activity unavailable"
          description="This partner connection could not be loaded."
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
  const activityCount = data.recent_activity.filter((item) => !item.is_you).length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Training partner"
        title={
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-accent/20 bg-accent/10 text-sm font-semibold text-accent">
              {initials(partner.display_name)}
            </span>
            {partner.display_name}
          </span>
        }
        description={`Member since ${formatISODate(partner.member_since)} · Connected ${formatConnected(data.connected_since)}. Shared data contains no weights, reps, notes or recovery feedback.`}
        actions={
          <>
            <Link to="/partners" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Partners
            </Link>
            <Link
              to={`/partners/${partner.id}/comparison`}
              className={cn(data.sharing.enabled ? "btn-primary" : "btn-secondary")}
            >
              <Sparkles className="h-4 w-4" />
              {data.sharing.enabled ? "Compare progress" : "Comparison settings"}
            </Link>
          </>
        }
      />

      <div className="app-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-accent" />
          <p className="text-xs text-ink-muted">
            Showing {formatISODate(data.start_date)} to{" "}
            {formatISODate(data.end_date)}
          </p>
          {loading && <Spinner className="h-3.5 w-3.5 text-accent" />}
        </div>
        <div
          className="inline-flex rounded-lg border border-line bg-[#141915] p-0.5"
          role="group"
          aria-label="Shared activity date range"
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

      <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-card border border-line bg-card shadow-card">
        {[
          {
            icon: UsersRound,
            label: "Shared muscle groups",
            value: data.shared_muscle_groups.length,
          },
          {
            icon: CalendarDays,
            label: "Co-training days",
            value: data.co_training_days.length,
          },
          {
            icon: Dumbbell,
            label: "Recent partner sessions",
            value: activityCount,
          },
        ].map((metric) => (
          <div key={metric.label} className="flex items-center gap-2.5 px-3 py-3 sm:px-5">
            <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-ink-muted sm:flex">
              <metric.icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-semibold leading-none tabular-nums text-ink">
                {metric.value}
              </p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                {metric.label}
              </p>
            </div>
          </div>
        ))}
      </div>

      <section className="app-card p-4 sm:p-5" aria-labelledby="sharing-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                data.sharing.enabled
                  ? "border-accent/20 bg-accent/10 text-accent"
                  : "border-line bg-elevated text-ink-muted",
              )}
            >
              {data.sharing.enabled ? (
                <Check className="h-4 w-4" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="sharing-heading" className="text-sm font-semibold text-ink">
                  Progress comparison
                </h2>
                <span
                  className={cn(
                    "badge py-0.5",
                    data.sharing.enabled
                      ? "border-accent/25 bg-accent/10 text-accent"
                      : "border-line bg-elevated text-ink-muted",
                  )}
                >
                  {data.sharing.enabled ? "Mutual opt-in active" : "Opt-in required"}
                </span>
              </div>
              <div className="mt-1.5 max-w-2xl">
                <SharingSummary
                  sharing={data.sharing}
                  partnerName={partner.display_name}
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            <button
              type="button"
              role="switch"
              aria-checked={data.sharing.you_share}
              onClick={() => void toggleComparison()}
              disabled={changing}
              className={cn(
                "inline-flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs transition disabled:opacity-60",
                data.sharing.you_share
                  ? "border-accent/30 bg-accent/10 text-accent"
                  : "border-line bg-elevated text-ink-muted hover:text-ink",
              )}
            >
              <span>{data.sharing.you_share ? "You share progress" : "Share my progress"}</span>
              <span
                className={cn(
                  "relative h-5 w-9 rounded-full transition",
                  data.sharing.you_share ? "bg-accent/80" : "bg-line",
                )}
                aria-hidden="true"
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-4 w-4 rounded-full bg-[#0d1510] transition",
                    data.sharing.you_share ? "left-[18px]" : "left-0.5",
                  )}
                />
              </span>
            </button>
            <Link
              to={`/partners/${partner.id}/comparison`}
              className="text-[10px] text-ink-faint transition hover:text-accent"
            >
              Open comparison page
              <ArrowRight className="ml-1 inline h-3 w-3" />
            </Link>
          </div>
        </div>
      </section>

      {data.shared_muscle_groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.1em] text-ink-faint">
            <Link2 className="h-3 w-3" />
            Muscle groups you both train
          </span>
          {data.shared_muscle_groups.map((group) => (
            <span
              key={group.id}
              className="badge border-accent/20 bg-accent/[0.07] text-accent"
            >
              {group.name}
            </span>
          ))}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <SharedCalendar
          days={data.calendar}
          startDate={data.start_date}
          endDate={data.end_date}
          partnerName={partner.display_name}
        />

        <section className="app-card p-4 sm:p-5" aria-labelledby="shared-activity-heading">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 id="shared-activity-heading" className="text-sm font-semibold text-ink">
                Recent shared activity
              </h2>
              <p className="mt-1 text-[10px] text-ink-faint">
                Latest {data.recent_activity.length} sessions in this window
              </p>
            </div>
            <Clock3 className="h-4 w-4 text-ink-faint" />
          </div>

          {data.recent_activity.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No shared activity yet"
              description={`When you or ${partner.display_name} save a workout, the date, muscle group and exercise count will appear here.`}
              className="mt-3 border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="mt-2 divide-y divide-line/70">
              {data.recent_activity.map((item, index) => (
                <div
                  key={`${item.date}-${item.user_id}-${item.muscle_group.id}-${index}`}
                  className="flex items-center gap-2.5 py-2.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-[9px] font-semibold uppercase text-ink-muted">
                    {item.is_you ? "You" : initials(item.display_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium text-ink">
                      {item.is_you ? "You" : item.display_name} ·{" "}
                      {item.muscle_group.name}
                    </p>
                    <p className="mt-0.5 text-[10px] text-ink-faint">
                      {relativeDayLabel(item.date)} · {item.exercise_count} exercise
                      {item.exercise_count === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10px] tabular-nums text-ink-faint">
                    {formatISODate(item.date, "d MMM")}
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="mt-3 flex items-start gap-1.5 border-t border-line/70 pt-2.5 text-[10px] leading-5 text-ink-faint">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-accent/80" />
            Exercise names, weights, reps, notes and recovery feedback are never
            included in shared activity.
          </p>
        </section>
      </div>
    </div>
  );
}
