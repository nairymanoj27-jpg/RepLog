import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatISODate, formatNumber } from "@/lib/dates";
import type { ComparisonWeek, ExerciseComparison } from "@/types";

function Legend({ partnerName }: { partnerName: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-ink-faint">
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-sm bg-accent" />
        You
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-sm bg-warning" />
        {partnerName}
      </span>
    </div>
  );
}

export function PartnerWeeklyChart({
  weeks,
  partnerName,
}: {
  weeks: ComparisonWeek[];
  partnerName: string;
}) {
  const data = weeks.map((week) => ({
    week_start: week.week_start,
    label: week.week_label,
    you: week.you_sessions,
    partner: week.partner_sessions,
  }));
  const maxSessions = Math.max(
    4,
    ...data.map((item) => Math.max(item.you, item.partner)),
  );

  return (
    <div>
      <Legend partnerName={partnerName} />
      <div
        className="mt-2 h-[240px] w-full"
        role="img"
        aria-label="Grouped bar chart comparing weekly workout sessions"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 8, bottom: 20, left: 0 }}>
            <CartesianGrid stroke="#2C3530" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: "#929C95", fontSize: 9 }}
              axisLine={{ stroke: "#2C3530" }}
              tickLine={false}
              minTickGap={20}
              interval="preserveStartEnd"
            />
            <YAxis
              allowDecimals={false}
              domain={[0, maxSessions + 1]}
              tick={{ fill: "#929C95", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={28}
            />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.035)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload as {
                  week_start: string;
                  you: number;
                  partner: number;
                };
                return (
                  <div className="rounded-lg border border-line bg-[#151b17] px-3 py-2 shadow-xl">
                    <p className="text-[11px] font-medium text-ink">
                      Week of {formatISODate(point.week_start, "d MMM yyyy")}
                    </p>
                    <p className="mt-1 text-[10px] text-accent">
                      You: {point.you} session{point.you === 1 ? "" : "s"}
                    </p>
                    <p className="text-[10px] text-warning">
                      {partnerName}: {point.partner} session
                      {point.partner === 1 ? "" : "s"}
                    </p>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="you"
              name="You"
              fill="#35D07F"
              radius={[3, 3, 0, 0]}
              maxBarSize={18}
              isAnimationActive
              animationDuration={350}
            />
            <Bar
              dataKey="partner"
              name={partnerName}
              fill="#E7AE47"
              radius={[3, 3, 0, 0]}
              maxBarSize={18}
              isAnimationActive
              animationDuration={350}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function ExerciseComparisonChart({
  comparison,
  partnerName,
}: {
  comparison: ExerciseComparison;
  partnerName: string;
}) {
  const dates = Array.from(
    new Set([
      ...comparison.you.series.map((point) => point.date),
      ...comparison.partner.series.map((point) => point.date),
    ]),
  ).sort();
  const youMap = new Map(
    comparison.you.series.map((point) => [point.date, point.top_weight]),
  );
  const partnerMap = new Map(
    comparison.partner.series.map((point) => [point.date, point.top_weight]),
  );
  const data = dates.map((date) => ({
    date,
    label: formatISODate(date, "d MMM"),
    you: youMap.get(date) ?? null,
    partner: partnerMap.get(date) ?? null,
  }));

  return (
    <div>
      <Legend partnerName={partnerName} />
      <div
        className="mt-2 h-[220px] w-full"
        role="img"
        aria-label={`Line chart comparing ${comparison.exercise_name} top-set weight`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 12, bottom: 18, left: 0 }}>
            <CartesianGrid stroke="#2C3530" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: "#929C95", fontSize: 9 }}
              axisLine={{ stroke: "#2C3530" }}
              tickLine={false}
              minTickGap={20}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fill: "#929C95", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={34}
              tickFormatter={(value: number) => `${value}`}
              label={{
                value: "kg",
                angle: -90,
                position: "insideLeft",
                fill: "#929C95",
                fontSize: 10,
              }}
            />
            <Tooltip
              cursor={{ stroke: "#3D4941", strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload as {
                  date: string;
                  you: number | null;
                  partner: number | null;
                };
                return (
                  <div className="rounded-lg border border-line bg-[#151b17] px-3 py-2 shadow-xl">
                    <p className="text-[11px] font-medium text-ink">
                      {formatISODate(point.date, "d MMM yyyy")}
                    </p>
                    <p className="mt-1 text-[10px] text-accent">
                      You: {point.you === null ? "No log" : `${formatNumber(point.you, 2)} kg`}
                    </p>
                    <p className="text-[10px] text-warning">
                      {partnerName}:{" "}
                      {point.partner === null
                        ? "No log"
                        : `${formatNumber(point.partner, 2)} kg`}
                    </p>
                  </div>
                );
              }}
            />
            <Line
              type="monotone"
              dataKey="you"
              name="You"
              stroke="#35D07F"
              strokeWidth={2}
              connectNulls
              dot={{ r: 3, fill: "#101312", stroke: "#35D07F", strokeWidth: 2 }}
              activeDot={{ r: 4.5, fill: "#35D07F", stroke: "#101312", strokeWidth: 2 }}
              isAnimationActive
              animationDuration={350}
            />
            <Line
              type="monotone"
              dataKey="partner"
              name={partnerName}
              stroke="#E7AE47"
              strokeWidth={2}
              connectNulls
              dot={{ r: 3, fill: "#101312", stroke: "#E7AE47", strokeWidth: 2 }}
              activeDot={{ r: 4.5, fill: "#E7AE47", stroke: "#101312", strokeWidth: 2 }}
              isAnimationActive
              animationDuration={350}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
