'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface ScansChartDatum {
  readonly name: string;
  readonly fullName: string;
  readonly genericName: string;
  readonly scans: number;
}

interface ScansBarChartProps {
  data: ScansChartDatum[];
  numberLocale: string;
  scansLabel: string;
}

export function ScansBarChart({
  data,
  numberLocale,
  scansLabel,
}: ScansBarChartProps) {
  return (
    <div dir="ltr" className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 12, left: -16, bottom: 12 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--color-border)"
            vertical={false}
          />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={false}
            interval={0}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }}
          />
          <RechartsTooltip
            cursor={{ fill: 'var(--color-muted)', opacity: 0.45 }}
            contentStyle={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)',
              borderRadius: '0.75rem',
              fontSize: '12px',
            }}
            formatter={(value) => [
              Number(value).toLocaleString(numberLocale),
              scansLabel,
            ]}
            labelFormatter={(_label, payload) => {
              const item = payload?.[0]?.payload as
                | { fullName?: string; genericName?: string }
                | undefined;
              if (!item?.fullName) return '';
              return item.genericName
                ? `${item.fullName} (${item.genericName})`
                : item.fullName;
            }}
          />
          <Bar
            dataKey="scans"
            fill="var(--color-brand-turquoise)"
            radius={[6, 6, 0, 0]}
            maxBarSize={44}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
