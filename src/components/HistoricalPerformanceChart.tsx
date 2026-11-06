import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  Cell,
} from 'recharts';
import { TrendingUp, Award, Euro } from 'lucide-react';
import { HistoricalDayPerformance, PlayerRole } from '../types/game';

interface HistoricalPerformanceChartProps {
  history: HistoricalDayPerformance[];
  role: PlayerRole;
}

export const HistoricalPerformanceChart: React.FC<HistoricalPerformanceChartProps> = ({
  history,
  role,
}) => {
  const lastFiveDays = history.slice(-5);

  const avgKpi =
    lastFiveDays.length > 0
      ? Math.round(
          lastFiveDays.reduce((acc, item) => acc + item.kpiScore, 0) /
            lastFiveDays.length
        )
      : 0;

  const totalNetCashflow =
    lastFiveDays.length > 0
      ? Number(
          lastFiveDays
            .reduce((acc, item) => acc + item.netCashflowEur, 0)
            .toFixed(2)
        )
      : 0;

  const kpiDelta =
    lastFiveDays.length >= 2
      ? lastFiveDays[lastFiveDays.length - 1].kpiScore -
        lastFiveDays[0].kpiScore
      : 0;

  const formatEuroCompact = (val: number) => {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1000) {
      return `${sign}€${(abs / 1000).toFixed(1)}k`;
    }
    return `${sign}€${val.toFixed(role === 'END_USER' ? 1 : 0)}`;
  };

  return (
    <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>5-Day Historical Performance Trend (Net Cashflow &amp; Role KPI)</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Rolling 5-day trajectory of daily <span className="font-mono text-emerald-400">netCashflowEur</span> (bars, left axis) and normalized <span className="font-mono text-amber-300">kpiScore</span> (line, right axis).
          </p>
        </div>

        {/* Summary Pill Metrics */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <div className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900/80 px-2.5 py-1">
            <Euro className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-slate-400">5D Cashflow:</span>
            <strong
              className={
                totalNetCashflow >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }
            >
              {totalNetCashflow >= 0 ? '+' : ''}
              {formatEuroCompact(totalNetCashflow)}
            </strong>
          </div>

          <div className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900/80 px-2.5 py-1">
            <Award className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-slate-400">5D Avg KPI:</span>
            <strong
              className={avgKpi >= 70 ? 'text-amber-300' : 'text-rose-400'}
            >
              {avgKpi} pts
            </strong>
            <span
              className={`text-[10px] ${
                kpiDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              ({kpiDelta >= 0 ? `+${kpiDelta}` : kpiDelta})
            </span>
          </div>
        </div>
      </div>

      <div className="h-56 w-full pt-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={lastFiveDays}
            margin={{ top: 10, right: 16, left: 8, bottom: 4 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#1E293B"
              vertical={false}
            />
            <XAxis
              dataKey="dayLabel"
              stroke="#94A3B8"
              tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              axisLine={{ stroke: '#334155' }}
              tickLine={false}
            />
            <YAxis
              yAxisId="cashflow"
              orientation="left"
              stroke="#10B981"
              tickFormatter={formatEuroCompact}
              tick={{ fill: '#10B981', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              axisLine={{ stroke: '#334155' }}
              tickLine={false}
              width={62}
            />
            <YAxis
              yAxisId="kpi"
              orientation="right"
              domain={[0, 100]}
              stroke="#F59E0B"
              tickFormatter={(v) => `${v} pts`}
              tick={{ fill: '#F59E0B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              axisLine={{ stroke: '#334155' }}
              tickLine={false}
              width={54}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0F172A',
                borderColor: '#334155',
                borderRadius: '0.5rem',
                color: '#F8FAFC',
                fontSize: '12px',
                fontFamily: 'JetBrains Mono, monospace',
              }}
              labelStyle={{ color: '#38BDF8', fontWeight: 700, marginBottom: '4px' }}
              formatter={(value: unknown, name?: string | number) => {
                const num = Number(value);
                if (name === 'Net Cashflow (€)' || name === 'netCashflowEur') {
                  return [
                    `${num >= 0 ? '+' : ''}€${num.toLocaleString()}`,
                    'Net Cashflow (netCashflowEur)',
                  ];
                }
                return [`${num} / 100 pts`, 'Role KPI Score (kpiScore)'];
              }}
            />
            <Legend
              wrapperStyle={{
                fontSize: '11px',
                fontFamily: 'JetBrains Mono, monospace',
                paddingTop: '4px',
              }}
            />
            <ReferenceLine
              yAxisId="kpi"
              y={70}
              stroke="#38BDF8"
              strokeDasharray="4 4"
              label={{
                value: 'KPI Pass (70)',
                position: 'insideTopRight',
                fill: '#38BDF8',
                fontSize: 10,
              }}
            />
            <ReferenceLine
              yAxisId="cashflow"
              y={0}
              stroke="#475569"
              strokeWidth={1}
            />
            <Bar
              yAxisId="cashflow"
              dataKey="netCashflowEur"
              name="Net Cashflow (€)"
              barSize={28}
              radius={[4, 4, 0, 0]}
            >
              {lastFiveDays.map((entry, idx) => (
                <Cell
                  key={`cell-${idx}`}
                  fill={entry.netCashflowEur >= 0 ? '#10B981' : '#F43F5E'}
                  fillOpacity={entry.isSimulatedBaseline ? 0.55 : 0.9}
                />
              ))}
            </Bar>
            <Line
              yAxisId="kpi"
              type="monotone"
              dataKey="kpiScore"
              name="KPI Score (0–100)"
              stroke="#F59E0B"
              strokeWidth={2.5}
              dot={{ r: 4, fill: '#F59E0B', stroke: '#0B0F17', strokeWidth: 1.5 }}
              activeDot={{ r: 6, fill: '#FBBF24', stroke: '#FFFFFF', strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
