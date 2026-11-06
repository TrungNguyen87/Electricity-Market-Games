import React, { useEffect, useState } from 'react';

interface FrequencyMovingWheelProps {
  frequencyHz: number;
  supplyBricks: number;
  demandBricks: number;
  deltaPMw: number;
  imbalancePriceEurMwh?: number;
  collapseCountdownSec?: number | null;
  isGridCollapsed?: boolean;
  onResetGridCollapse?: () => void;
  compact?: boolean;
}

/**
 * Animated Bidirectional 50.00 Hz Imbalance Moving Wheel & Synchronous Grid Balance Gauge.
 * - 50.00 Hz is at the top 12-o'clock Balance Point (0 deg equilibrium).
 * - Rotates BIDIRECTIONALLY based on real-time power imbalance:
 *   - At 50.00 Hz (Supply == Demand, ΔP = 0 MW): Wheel holds steady at the 50.00 Hz balance point.
 *   - When Supply < Demand (Shortage, ΔP < 0 MW, f < 50.00 Hz): Wheel rotates COUNTER-CLOCKWISE (LEFT ↺) toward Under-Frequency Blackout!
 *   - When Supply > Demand (Surplus, ΔP > 0 MW, f > 50.00 Hz): Wheel rotates CLOCKWISE (RIGHT ↻) toward Over-Frequency Generator Trip!
 * - Physics law: f_t = 50.00 + (P_supply - P_demand) / 1,000 MW/Hz
 */
export const FrequencyMovingWheel: React.FC<FrequencyMovingWheelProps> = ({
  frequencyHz,
  supplyBricks,
  demandBricks,
  deltaPMw,
  imbalancePriceEurMwh = 0,
  collapseCountdownSec = null,
  isGridCollapsed = false,
  onResetGridCollapse,
  compact = false,
}) => {
  const [rotationDeg, setRotationDeg] = useState<number>(0);

  const deviationHz = frequencyHz - 50.0;
  const isBalanced = Math.abs(deviationHz) < 0.02 && !isGridCollapsed;
  const isShortage = (deviationHz <= -0.02 || deltaPMw < -15) && !isBalanced;
  const isSurplus = (deviationHz >= 0.02 || deltaPMw > 15) && !isBalanced;

  // Needle deflection angle (-72 deg to +72 deg) around 0 deg (12 o'clock = 50.00 Hz Balance Point)
  const needleAngleDeg = isGridCollapsed
    ? -82
    : Math.max(-72, Math.min(72, (deviationHz / 0.35) * 65));

  // Bidirectional wheel rotation:
  // - Negative speed (counter-clockwise ↺) when Supply < Demand (f < 50.00 Hz)
  // - Positive speed (clockwise ↻) when Supply > Demand (f > 50.00 Hz)
  // - 0 speed (locked at balance point) when f == 50.00 Hz or collapsed
  useEffect(() => {
    let rafId: number;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const dev = frequencyHz - 50.0;
      let speedDegPerSec = 0;
      if (!isGridCollapsed && Math.abs(dev) >= 0.015) {
        // Sign of dev determines direction: <0 spins left (CCW), >0 spins right (CW)
        const sign = dev < 0 ? -1 : 1;
        const mag = Math.min(220, 35 + Math.abs(dev) * 480);
        speedDegPerSec = sign * mag;
      }

      if (speedDegPerSec !== 0) {
        setRotationDeg((prev) => (prev + speedDegPerSec * dt) % 360);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [frequencyHz, isGridCollapsed]);

  const statusColor = isGridCollapsed
    ? '#EF4444'
    : isBalanced
    ? '#10B981' // Emerald
    : Math.abs(deviationHz) >= 0.15
    ? '#F43F5E' // Rose
    : '#F59E0B'; // Amber

  if (compact) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#070B12] px-3 py-1.5">
        <svg viewBox="0 0 64 64" className="h-10 w-10 shrink-0">
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="#1E293B"
            strokeWidth="5"
          />
          <line
            x1="32"
            y1="1"
            x2="32"
            y2="8"
            stroke="#10B981"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <g transform={`translate(32, 32) rotate(${rotationDeg})`}>
            <circle
              cx="0"
              cy="0"
              r="16"
              fill="none"
              stroke={statusColor}
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
            {[0, 60, 120, 180, 240, 300].map((ang) => (
              <line
                key={ang}
                x1="0"
                y1="0"
                x2={Math.cos((ang * Math.PI) / 180) * 15}
                y2={Math.sin((ang * Math.PI) / 180) * 15}
                stroke={statusColor}
                strokeWidth="2"
              />
            ))}
          </g>
          <g transform={`translate(32, 32) rotate(${needleAngleDeg})`}>
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-25"
              stroke="#F8FAFC"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="0" cy="-25" r="3" fill={statusColor} />
          </g>
          <circle cx="32" cy="32" r="4" fill="#F8FAFC" />
        </svg>

        <div className="font-mono">
          <div className="text-[10px] uppercase text-slate-400">
            {isBalanced ? '● BALANCED' : isShortage ? '↺ LEFT (<50Hz)' : '↻ RIGHT (>50Hz)'}
          </div>
          <div
            className={`text-sm font-extrabold ${
              isBalanced ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {isGridCollapsed ? '0.00 Hz TRIP' : `${frequencyHz.toFixed(2)} Hz`}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#070B12] p-4 flex flex-col items-center relative overflow-hidden">
      {/* Top Status & Rotation Direction Header */}
      <div className="flex flex-wrap items-center justify-between w-full gap-2 mb-2">
        <span className="text-xs font-mono font-bold uppercase text-sky-400">
          ⚙️ Challenge 2 · 50.00 Hz Bidirectional Imbalance Wheel
        </span>
        <span
          className={`rounded-full px-3 py-0.5 font-mono text-xs font-extrabold ${
            isGridCollapsed
              ? 'bg-rose-600 text-white animate-bounce'
              : isBalanced
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : isShortage
              ? 'bg-rose-500/25 text-rose-300 border border-rose-500/50 animate-pulse'
              : 'bg-amber-500/25 text-amber-300 border border-amber-500/50 animate-pulse'
          }`}
        >
          {isGridCollapsed
            ? '🚨 GRID COLLAPSED (0.00 Hz BLACKOUT!)'
            : isBalanced
            ? '● LOCKED AT 50.00 Hz BALANCE POINT (0°/s)'
            : isShortage
            ? `↺ ROTATING LEFT · SHORTAGE (${frequencyHz.toFixed(2)} Hz · Demand > Supply)`
            : `↻ ROTATING RIGHT · SURPLUS (${frequencyHz.toFixed(2)} Hz · Supply > Demand)`}
        </span>
      </div>

      {/* Emergency Grid Collapse Countdown Banner when frequency is critically unstable */}
      {collapseCountdownSec !== null && collapseCountdownSec > 0 && !isGridCollapsed && (
        <div className="w-full mb-3 rounded-xl border-2 border-rose-500 bg-rose-950/90 px-4 py-2.5 flex items-center justify-between gap-3 animate-pulse">
          <div className="text-xs text-rose-100">
            <strong className="text-white uppercase font-mono">
              ⚠️ CRITICAL FREQUENCY DRIFT ({frequencyHz.toFixed(2)} Hz):
            </strong>{' '}
            TSO / BRP must restore 50.00 Hz immediately or synchronous generators will trip!
          </div>
          <div className="rounded-lg bg-rose-600 px-3 py-1 font-mono text-sm font-extrabold text-white shrink-0">
            💥 Collapse in {collapseCountdownSec}s
          </div>
        </div>
      )}

      {/* Full Grid Collapse Overlay Banner if TSO failed to respond in time */}
      {isGridCollapsed && (
        <div className="w-full mb-3 rounded-xl border-2 border-rose-500 bg-rose-950/95 p-4 text-center space-y-2 shadow-2xl">
          <div className="text-base font-extrabold text-rose-300 font-mono uppercase">
            🚨 NATIONAL 50 Hz GRID COLLAPSE — TOTAL BLACKOUT!
          </div>
          <p className="text-xs text-slate-200 max-w-xl mx-auto">
            Because Demand exceeded Supply for too long without sufficient TSO mFRRda reserves or BRP/Household balancing, turbine rotors slowed below <strong>49.50 Hz</strong> and tripped offline to prevent mechanical destruction. All 6 roles suffer emergency blackout penalties (<strong>-€45,000</strong>)!
          </p>
          {onResetGridCollapse && (
            <button
              onClick={onResetGridCollapse}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition-all shadow-lg"
            >
              ⚡ Execute Emergency Black-Start &amp; Restore 50.00 Hz Grid
            </button>
          )}
        </div>
      )}

      {/* Centerpiece SVG Bidirectional Wheel & Balance Arc */}
      <div className="relative w-full max-w-[360px] flex flex-col items-center">
        <svg viewBox="0 0 300 220" className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="wheelArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F43F5E" />
              <stop offset="32%" stopColor="#F59E0B" />
              <stop offset="50%" stopColor="#10B981" />
              <stop offset="68%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
          </defs>

          {/* Outer Dial Arc (Center at 150, 132, Radius 96) */}
          <path
            d="M 62 92 A 96 96 0 0 1 238 92"
            fill="none"
            stroke="url(#wheelArcGrad)"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.88"
          />

          {/* Top 12-o'clock 50.00 Hz Balance Point Notch */}
          <line
            x1="150"
            y1="22"
            x2="150"
            y2="44"
            stroke="#10B981"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <text
            x="150"
            y="15"
            textAnchor="middle"
            fill="#10B981"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="11"
          >
            50.00 Hz BALANCE POINT
          </text>

          {/* Left Zone Label: Shortage / Demand > Supply (↺ Spins Left) */}
          <text
            x="42"
            y="56"
            textAnchor="middle"
            fill="#F43F5E"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="10"
          >
            ↺ &lt; 50.00 Hz
          </text>
          <text
            x="42"
            y="69"
            textAnchor="middle"
            fill="#FDA4AF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="9"
          >
            Demand &gt; Supply
          </text>
          <text
            x="42"
            y="81"
            textAnchor="middle"
            fill="#94A3B8"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
            fontSize="8"
          >
            (Shortage / Blackout)
          </text>

          {/* Right Zone Label: Surplus / Supply > Demand (↻ Spins Right) */}
          <text
            x="258"
            y="56"
            textAnchor="middle"
            fill="#F59E0B"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="10"
          >
            &gt; 50.00 Hz ↻
          </text>
          <text
            x="258"
            y="69"
            textAnchor="middle"
            fill="#FDE68A"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="9"
          >
            Supply &gt; Demand
          </text>
          <text
            x="258"
            y="81"
            textAnchor="middle"
            fill="#94A3B8"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
            fontSize="8"
          >
            (Surplus / Over-Speed)
          </text>

          {/* Animated Bidirectional Generator Wheel (Center 150, 132) */}
          <g transform={`translate(150, 132) rotate(${rotationDeg})`}>
            {/* Outer Flywheel Rim */}
            <circle
              cx="0"
              cy="0"
              r="58"
              fill="#0F172A"
              stroke={statusColor}
              strokeWidth="6"
            />
            {/* Dashed Kinetic Ring */}
            <circle
              cx="0"
              cy="0"
              r="47"
              fill="none"
              stroke={statusColor}
              strokeWidth="3.5"
              strokeDasharray="12 8"
              opacity="0.9"
            />
            {/* 8 Flywheel Spokes */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((ang) => (
              <line
                key={ang}
                x1="0"
                y1="0"
                x2={Math.cos((ang * Math.PI) / 180) * 54}
                y2={Math.sin((ang * Math.PI) / 180) * 54}
                stroke="#334155"
                strokeWidth="3.5"
              />
            ))}
            {/* Rim Direction Markers */}
            {[0, 90, 180, 270].map((ang) => (
              <circle
                key={ang}
                cx={Math.cos((ang * Math.PI) / 180) * 58}
                cy={Math.sin((ang * Math.PI) / 180) * 58}
                r="4.5"
                fill="#F8FAFC"
              />
            ))}
          </g>

          {/* Deflecting Balance Needle from Wheel Hub to Outer Arc */}
          <g transform={`translate(150, 132) rotate(${needleAngleDeg})`}>
            <polygon points="-4,0 4,0 0,-94" fill="#F8FAFC" />
            <circle
              cx="0"
              cy="-94"
              r="6"
              fill={statusColor}
              stroke="#0F172A"
              strokeWidth="2"
            />
          </g>

          {/* Center Wheel Hub Digital Readout */}
          <circle
            cx="150"
            cy="132"
            r="29"
            fill="#0B0F17"
            stroke={statusColor}
            strokeWidth="3"
          />
          <text
            x="150"
            y="130"
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="13"
          >
            {isGridCollapsed ? '0.00' : frequencyHz.toFixed(2)}
          </text>
          <text
            x="150"
            y="143"
            textAnchor="middle"
            fill={statusColor}
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fontSize="9"
          >
            {isBalanced ? '50Hz OK' : isShortage ? '↺ LEFT' : '↻ RIGHT'}
          </text>
        </svg>

        {/* Visual Supply vs Demand + Imbalance Price & Physics Bar */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-1 pt-2.5 border-t border-slate-800/80">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-300">⚡ Supply</span>
              <span className="font-mono text-white">{supplyBricks} Bricks</span>
            </div>
            <div className="mt-1.5 flex gap-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-2.5 flex-1 rounded-sm ${
                    idx < supplyBricks ? 'bg-emerald-400' : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-sky-300">🏠 Demand</span>
              <span className="font-mono text-white">{demandBricks} Bricks</span>
            </div>
            <div className="mt-1.5 flex gap-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-2.5 flex-1 rounded-sm ${
                    idx < demandBricks ? 'bg-sky-400' : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 font-mono">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-amber-300 font-bold">💶 Imbalance Price</span>
              <span className="font-extrabold text-white">€{imbalancePriceEurMwh}/MWh</span>
            </div>
            <div className="text-[10px] text-slate-300 mt-1">
              ΔP = {deltaPMw > 0 ? `+${deltaPMw}` : deltaPMw} MW → Δf = {(deltaPMw / 1000).toFixed(2)} Hz
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
