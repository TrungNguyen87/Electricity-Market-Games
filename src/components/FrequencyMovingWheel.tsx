import React, { useEffect, useState } from 'react';

interface FrequencyMovingWheelProps {
  frequencyHz: number;
  supplyBricks: number;
  demandBricks: number;
  deltaPMw: number;
  compact?: boolean;
}

/**
 * Animated 50.00 Hz Moving Wheel & Synchronous Generator Flywheel Gauge.
 * - 50.00 Hz is at the top 12-o'clock Balance Point.
 * - Visually rotates like a physical generator turbine wheel whose rotational speed
 *   and deflection respond immediately to Supply vs. Demand imbalance:
 *   Physics equation: f_t = 50.00 + (P_supply - P_demand) / 1,000 MW/Hz
 */
export const FrequencyMovingWheel: React.FC<FrequencyMovingWheelProps> = ({
  frequencyHz,
  supplyBricks,
  demandBricks,
  deltaPMw,
  compact = false,
}) => {
  const [rotationDeg, setRotationDeg] = useState<number>(0);

  const isBalanced = Math.abs(frequencyHz - 50.0) < 0.03;
  const isDemandGreater = demandBricks > supplyBricks || deltaPMw < -20;
  const isSupplyGreater = supplyBricks > demandBricks || deltaPMw > 20;

  // Needle deflection angle (-65 deg to +65 deg) around 0 deg (12 o'clock = 50.00 Hz Balance Point)
  const deviationHz = frequencyHz - 50.0;
  const needleAngleDeg = Math.max(-68, Math.min(68, (deviationHz / 0.35) * 60));

  // Continuous wheel spin animation
  useEffect(() => {
    let rafId: number;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // At 50.00 Hz nominal, spin smoothly; speed shifts with frequency deviation
      const speedDegPerSec = 55 + (frequencyHz - 50.0) * 140;
      setRotationDeg((prev) => (prev + speedDegPerSec * dt) % 360);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [frequencyHz]);

  const statusColor = isBalanced
    ? '#10B981' // Emerald
    : Math.abs(deviationHz) > 0.12
    ? '#F43F5E' // Rose
    : '#F59E0B'; // Amber

  if (compact) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#070B12] px-3 py-1.5">
        <svg viewBox="0 0 64 64" className="h-10 w-10 shrink-0">
          {/* Outer Balance Track */}
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="#1E293B"
            strokeWidth="5"
          />
          {/* Top 50.00 Hz Balance Marker */}
          <line
            x1="32"
            y1="1"
            x2="32"
            y2="8"
            stroke="#10B981"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Rotating Inner Turbine Wheel */}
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
          {/* Deflecting Balance Pointer */}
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
          <div className="text-[10px] uppercase text-slate-400">50Hz WHEEL</div>
          <div
            className={`text-sm font-extrabold ${
              isBalanced ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {frequencyHz.toFixed(2)} Hz
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#070B12] p-4 flex flex-col items-center">
      {/* Top Status Pill */}
      <div className="flex flex-wrap items-center justify-between w-full gap-2 mb-2">
        <span className="text-xs font-mono font-bold uppercase text-sky-400">
          ⚙️ 50.00 Hz Moving Flywheel (f_t = 50.00 + ΔP_sys / 1,000)
        </span>
        <span
          className={`rounded-full px-3 py-0.5 font-mono text-xs font-extrabold ${
            isBalanced
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-rose-500/25 text-rose-300 border border-rose-500/50 animate-pulse'
          }`}
        >
          {isBalanced
            ? '● 50.00 Hz BALANCE POINT'
            : isDemandGreater
            ? `⚠️ DEMAND > SUPPLY (${frequencyHz.toFixed(2)} Hz SHORTAGE)`
            : `⚠️ SUPPLY > DEMAND (${frequencyHz.toFixed(2)} Hz SURPLUS)`}
        </span>
      </div>

      {/* Centerpiece SVG Moving Wheel & Speedometer Arc */}
      <div className="relative w-full max-w-[340px] flex flex-col items-center">
        <svg viewBox="0 0 280 215" className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="wheelArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F43F5E" />
              <stop offset="35%" stopColor="#F59E0B" />
              <stop offset="50%" stopColor="#10B981" />
              <stop offset="65%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
          </defs>

          {/* Outer Dial Arc (Center at 140, 130, Radius 96) */}
          <path
            d="M 52 90 A 96 96 0 0 1 228 90"
            fill="none"
            stroke="url(#wheelArcGrad)"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.85"
          />

          {/* Top 12-o'clock 50.00 Hz Balance Point Notch */}
          <line
            x1="140"
            y1="22"
            x2="140"
            y2="42"
            stroke="#10B981"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <text
            x="140"
            y="15"
            textAnchor="middle"
            fill="#10B981"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="11"
          >
            50.00 Hz BALANCE
          </text>

          {/* Left Zone Label: Demand > Supply (< 50 Hz) */}
          <text
            x="36"
            y="64"
            textAnchor="middle"
            fill="#F43F5E"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fontSize="9.5"
          >
            &lt; 50 Hz
          </text>
          <text
            x="36"
            y="76"
            textAnchor="middle"
            fill="#94A3B8"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="9"
          >
            Demand &gt; Supply
          </text>

          {/* Right Zone Label: Supply > Demand (> 50 Hz) */}
          <text
            x="244"
            y="64"
            textAnchor="middle"
            fill="#F59E0B"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fontSize="9.5"
          >
            &gt; 50 Hz
          </text>
          <text
            x="244"
            y="76"
            textAnchor="middle"
            fill="#94A3B8"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="9"
          >
            Supply &gt; Demand
          </text>

          {/* Animated Rotating Generator Wheel (Center 140, 130) */}
          <g transform={`translate(140, 130) rotate(${rotationDeg})`}>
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
              strokeWidth="3"
              strokeDasharray="10 8"
              opacity="0.8"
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
            {/* Rim Bolts */}
            {[0, 90, 180, 270].map((ang) => (
              <circle
                key={ang}
                cx={Math.cos((ang * Math.PI) / 180) * 58}
                cy={Math.sin((ang * Math.PI) / 180) * 58}
                r="4"
                fill="#F8FAFC"
              />
            ))}
          </g>

          {/* Deflecting Balance Needle from Wheel Hub to Outer Arc */}
          <g transform={`translate(140, 130) rotate(${needleAngleDeg})`}>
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
            cx="140"
            cy="130"
            r="28"
            fill="#0B0F17"
            stroke={statusColor}
            strokeWidth="3"
          />
          <text
            x="140"
            y="128"
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="13"
          >
            {frequencyHz.toFixed(2)}
          </text>
          <text
            x="140"
            y="141"
            textAnchor="middle"
            fill={statusColor}
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fontSize="9"
          >
            Hz
          </text>
        </svg>

        {/* Visual Supply vs Demand Comparison Bars underneath the Wheel */}
        <div className="w-full grid grid-cols-2 gap-3 mt-1 pt-2 border-t border-slate-800/80">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-300">⚡ Supply Power</span>
              <span className="font-mono text-white">{supplyBricks} Bricks</span>
            </div>
            <div className="mt-1.5 flex gap-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-3 flex-1 rounded ${
                    idx < supplyBricks ? 'bg-emerald-400' : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-amber-300">🏠 Demand Load</span>
              <span className="font-mono text-white">{demandBricks} Bricks</span>
            </div>
            <div className="mt-1.5 flex gap-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-3 flex-1 rounded ${
                    idx < demandBricks ? 'bg-amber-400' : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
