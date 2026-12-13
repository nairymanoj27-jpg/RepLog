import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatISODate, formatNumber } from "@/lib/dates";
import type { WeightRepsPoint } from "@/types";

export function WeightRepsChart({ data }: { data: WeightRepsPoint[] }) {
  const maxReps = Math.max(...data.map((point) => point.reps), 10);
  const maxWeight = Math.max(...data.map((point) => point.weight_kg), 10);

  return (
    <div
      className="h-[250px] w-full"
      role="img"
      aria-label="Scatter chart of repetitions versus weight for each recorded set"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 10, right: 12, bottom: 22, left: 0 }}>
          <CartesianGrid stroke="#2C3530" strokeDasharray="3 3" vertical={false} />
          <XAxis
            type="number"
            dataKey="reps"
            name="Repetitions"
            domain={[0, Math.ceil(maxReps / 5) * 5 + 2]}
            tick={{ fill: "#929C95", fontSize: 10 }}
            axisLine={{ stroke: "#2C3530" }}
            tickLine={false}
            allowDecimals={false}
            label={{
              value: "Repetitions",
              position: "insideBottom",
              offset: -12,
              fill: "#929C95",
              fontSize: 10,
            }}
          />
          <YAxis
            type="number"
            dataKey="weight_kg"
            name="Weight (kg)"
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
            cursor={{ strokeDasharray: "3 3", stroke: "#3D4941" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as WeightRepsPoint;
              return (
                <div className="rounded-lg border border-line bg-[#151b17] px-3 py-2 shadow-xl">
                  <p className="text-[11px] font-medium text-ink">
                    {formatISODate(point.date, "EEE, d MMM yyyy")}
                  </p>
                  <p className="mt-1 text-[10px] text-ink-muted">
                    Set {point.set_number} ·{" "}
                    <span className="text-ink">{formatNumber(point.weight_kg, 2)} kg</span> ×{" "}
                    <span className="text-ink">{point.reps} reps</span>
                  </p>
                </div>
              );
            }}
          />
          <Scatter
            data={data}
            fill="#35D07F"
            fillOpacity={0.68}
            stroke="#5BE39B"
            strokeWidth={1}
            isAnimationActive
            animationDuration={350}
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
