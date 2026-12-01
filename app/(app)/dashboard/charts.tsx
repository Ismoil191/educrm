"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney, formatNumber } from "@/lib/format";

const INDIGO = "#4F46E5";
const AXIS = { fontSize: 12, fill: "#64748B" };

function compact(v: number) {
  if (v >= 1_000_000) return `${formatNumber(v / 1_000_000)} млн`;
  if (v >= 1_000) return `${formatNumber(v / 1_000)} тыс`;
  return String(v);
}

function TooltipBox({ label, value }: { label?: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="text-slate-500">{label}</p>
      <p className="font-medium text-slate-900">{value}</p>
    </div>
  );
}

export function PaymentsChart({ data }: { data: { month: string; amount: number }[] }) {
  return (
    <div className="h-64" role="img" aria-label="Оплаты по месяцам">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke="#E2E8F0" />
          <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={compact} width={56} />
          <Tooltip
            cursor={{ fill: "#EEF2FF" }}
            content={({ active, payload, label }) =>
              active && payload?.length ? <TooltipBox label={String(label)} value={formatMoney(Number(payload[0].value))} /> : null
            }
          />
          <Bar dataKey="amount" fill={INDIGO} radius={[4, 4, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FunnelChart({ data }: { data: { stage: string; count: number }[] }) {
  return (
    <div className="h-64" role="img" aria-label="Воронка лидов">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 0 }} barCategoryGap="25%">
          <CartesianGrid horizontal={false} stroke="#E2E8F0" />
          <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
          <YAxis type="category" dataKey="stage" tick={AXIS} axisLine={false} tickLine={false} width={100} />
          <Tooltip
            cursor={{ fill: "#EEF2FF" }}
            content={({ active, payload, label }) =>
              active && payload?.length ? <TooltipBox label={String(label)} value={`${payload[0].value} лидов`} /> : null
            }
          />
          <Bar dataKey="count" fill={INDIGO} radius={[0, 4, 4, 0]} maxBarSize={28} label={{ position: "right", fontSize: 12, fill: "#0F172A" }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
