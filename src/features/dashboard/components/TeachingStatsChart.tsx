import { useId, useMemo } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

interface TeachingStatsChartProps {
  data: Array<{ month: string; hours: number; sessions: number }>;
  emptyLabel: string;
  hoursLabel: string;
  titleLabel: string;
}

export function TeachingStatsChart({
  data,
  emptyLabel,
  hoursLabel,
  titleLabel,
}: TeachingStatsChartProps) {
  const gradientId = useId().replace(/:/g, "");

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      hours: {
        label: titleLabel,
        color: "var(--chart-2)",
      },
    }),
    [titleLabel],
  );

  if (data.length === 0) {
    return (
      <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <ChartContainer
      config={chartConfig}
      className="h-[220px] w-full aspect-auto"
    >
      <AreaChart
        data={data}
        margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-hours)" stopOpacity={0.28} />
            <stop offset="95%" stopColor="var(--color-hours)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="month"
          axisLine={false}
          tickLine={false}
          tickMargin={8}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          width={36}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              indicator="dot"
              formatter={(value, _name, item) => (
                <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="size-2 shrink-0 rounded-[2px]"
                      style={{
                        backgroundColor: item.color || "var(--color-hours)",
                      }}
                    />
                    <span className="text-muted-foreground">{titleLabel}</span>
                  </div>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {value} {hoursLabel}
                  </span>
                </div>
              )}
            />
          }
        />
        <Area
          type="monotone"
          dataKey="hours"
          stroke="var(--color-hours)"
          strokeWidth={2}
          fillOpacity={1}
          fill={`url(#${gradientId})`}
        />
      </AreaChart>
    </ChartContainer>
  );
}
