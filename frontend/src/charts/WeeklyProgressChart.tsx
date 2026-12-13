import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatISODate, formatNumber } from "@/lib/dates";
import type { WeeklyProgressionPoint } from "@/types";

export function WeeklyProgressChart({ data }: { data: WeeklyProgressionPoint[] }) {
  const maxWeight = Math.max(...data.map((point) => point.max_weight), 10);

  return (
    <div
      className="h-[250px] w-full"
      role="img"
      aria-label="Line chart of weekly top-set weight progression"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 22, left: 0 }}>
          <CartesianGrid stroke="#2C3530" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="week_label"
            tick={{ fill: "#929C95", fontSize: 9 }}
            axisLine={{ stroke: "#2C3530" }}
            tickLine={false}
            minTickGap={24}
            interval="preserveStartEnd"
            label={{
              value: "Calendar week",
              position: "insideBottom",
              offset: -12,
              fill: "#929C95",
              fontSize: 10,
            }}
          />
          <YAxis
            type="number"
            domain={[0, Math.ceil(maxWeight / 10) * 10 + 5]}
            tick={{ fill: "#929C95", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={38}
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
              const point = payload[0].payload as WeeklyProgressionPoint;
              return (
                <div className="rounded-lg border border-line bg-[#151b17] px-3 py-2 shadow-xl">
                  <p className="text-[11px] font-medium text-ink">
                    {formatISODate(point.date, "EEE, d MMM yyyy")}
                  </p>
                  <p className="mt-1 text-[10px] text-ink-muted">
                    Top weight{" "}
                    <span className="text-accent">{formatNumber(point.max_weight, 2)} kg</span>
                  </p>
                  <p className="text-[10px] text-ink-muted">
                    Top set {formatNumber(point.top_set_weight, 2)} kg × {point.top_set_reps}
                  </p>
                  <p className="text-[10px] text-ink-muted">
                    Volume {formatNumber(point.total_volume, 0)} kg
                  </p>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="max_weight"
            name="Highest weight"
            stroke="#35D07F"
            strokeWidth={2}
            dot={{ r: 3, fill: "#101312", stroke: "#35D07F", strokeWidth: 2 }}
            activeDot={{ r: 4.5, fill: "#35D07F", stroke: "#101312", strokeWidth: 2 }}
            isAnimationActive
            animationDuration={350}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
