import React from 'react';
import { X, Zap, ShieldAlert, Cpu, Calculator, Layers, Users, Award } from 'lucide-react';
import {
  DIFFICULTY_CONFIGS,
  MULTIPLAYER_PRESETS,
  ROLE_DEFINITIONS,
} from '../engine/marketEngine';

interface GddSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GddSummaryModal: React.FC<GddSummaryModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="relative flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0F172A] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              GridLock NL — Complete Game Design, Multiplayer &amp; Mathematical Engine Specification
            </h2>
            <p className="text-xs text-slate-400">
              Covers Dutch Electricity Market GDD, Single-Player CPU Ecosystem, 14-Seat Hybrid Multiplayer (2–10 Players), 3 Difficulty Levels &amp; Step 1–6 Math Engine
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-6 space-y-6 text-sm leading-relaxed">
          {/* 0. Visual-First, Step-by-Step Learning Design ("Show, Don't Tell") */}
          <div className="rounded-lg border border-emerald-500/40 bg-[#0B0F17] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                <Zap className="h-4 w-4" />
                <span>Visual-First, Step-by-Step Gameplay: 4 Tactile Visual Metaphors &amp; 4 Levels</span>
              </div>
              <span className="font-mono text-xs text-sky-400">
                Physics Preserved: f_t = 50.00 + ΔP_sys / 1,000 Hz
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                <div className="font-bold text-emerald-300">1. Energy Bucket &amp; Lego Bricks</div>
                <p className="text-slate-400 text-[11px] mt-1">
                  Replaces EPEX bid spreadsheets. Drag 🟢 Solar/Wind (€0) and 🟠 Gas (€110) bricks into glass containers to watch the Merit Order Price Waterline rise and fall (<code className="text-sky-300">Q_S = Q_D</code>).
                </p>
              </div>
              <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                <div className="font-bold text-amber-300">2. Giant 50.00 Hz Balance Seesaw</div>
                <p className="text-slate-400 text-[11px] mt-1">
                  Live physics seesaw (<code className="text-sky-300">f_t = 50.00 + ΔP_sys / 1000</code>). When a storm cloud shatters a brick (49.82 Hz), fire backup rockets 🚀 or discharge home batteries 🔋 (+€300).
                </p>
              </div>
              <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                <div className="font-bold text-orange-300">3. Ghost Blueprint &amp; Swap Board</div>
                <p className="text-slate-400 text-[11px] mt-1">
                  Day-Ahead promises lock as a dashed Ghost Outline. When wind drops in Intraday, drag a €60 replacement brick off the Swap Board into the flashing red hole to avoid a €300 fine!
                </p>
              </div>
              <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                <div className="font-bold text-rose-300">4. Power Pipes &amp; GOPACS Magnet</div>
                <p className="text-slate-400 text-[11px] mt-1">
                  When East Pipe swells to 5/3 Bricks, snap the Blue Sponge (-2 Bricks East) AND Orange Injector (+2 Bricks West) so <code className="text-sky-300">ΔP_East + ΔP_West = 0 MW</code> and 50.00 Hz stays flat!
                </p>
              </div>
            </div>
          </div>

          {/* 1. Multiplayer 14-Seat Hybrid Architecture & M_scale=2500 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4">
              <div className="flex items-center gap-2 text-sky-400 font-semibold mb-2">
                <Users className="h-4 w-4" />
                <span>1. Hybrid 14-Seat Architecture (2 to 10 Players)</span>
              </div>
              <p className="text-xs text-slate-300 mb-2">
                The Dutch electricity market always runs with <strong>14 active market seats</strong>:
                1 TSO, 2 DSOs, 3 BRPs, 2 CSPs, 2 Suppliers, and 4 Regional End-User Clusters.
                Whenever a human player claims a seat via the 4-letter Room Code, the corresponding CPU bot steps aside.
              </p>
              <div className="text-[11px] font-mono text-slate-400 space-y-0.5">
                {MULTIPLAYER_PRESETS.slice(1, 7).map((p) => (
                  <div key={p.id}>
                    <strong className="text-white">{p.playerCountLabel}:</strong> {p.modeName} ({p.humanRolesSummary})
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4">
              <div className="flex items-center gap-2 text-amber-400 font-semibold mb-2">
                <Zap className="h-4 w-4" />
                <span>2. Micro-to-Macro Multiplier (M_scale = 2,500)</span>
              </div>
              <p className="text-xs text-slate-300 mb-2">
                Each human End User is the <strong>Archetype Leader for a Neighborhood Cluster of 2,500 identical smart homes</strong>.
                Your personal screen shows intuitive household numbers (<code className="text-slate-200">11 kW EV, 5 kW Battery, €4.50/day</code>), while the Central Grid Engine multiplies by <code className="text-amber-300">M_scale = 2,500</code>:
              </p>
              <code className="block bg-black/50 p-2 rounded text-xs text-amber-300 font-mono mb-2">
                P_Grid_Node_Impact(MW) = (P_Household(kW) × 2,500) / 1,000
              </code>
              <p className="text-[11px] text-slate-400">
                When you plug in an 11 kW EV at 18:00, your entire cluster creates a <strong>+27.5 MW spike</strong> on the DSO regional transformer on the Central Market Monitor!
              </p>
            </div>
          </div>

          {/* 2. 3 Difficulty Progression Levels */}
          <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-3">
              <Layers className="h-4 w-4" />
              <span>3. Three-Tier Difficulty Progression (Starter → Practitioner → Market Master)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {([1, 2, 3] as const).map((lvl) => {
                const cfg = DIFFICULTY_CONFIGS[lvl];
                return (
                  <div
                    key={lvl}
                    className="rounded border border-slate-800 bg-slate-900/50 p-3 space-y-1.5"
                  >
                    <div className="font-bold text-white">{cfg.name}</div>
                    <div className="text-[11px] text-sky-400">{cfg.subtitle}</div>
                    <p className="text-slate-400 text-[11px]">{cfg.description}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Step-by-Step Mathematical Engine Specification */}
          <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4">
            <div className="flex items-center gap-2 text-purple-400 font-semibold mb-3">
              <Calculator className="h-4 w-4" />
              <span>4. Six-Step Mathematical Gameplay Engine Specification</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="border border-slate-800/80 rounded p-3 bg-slate-900/40">
                <div className="font-semibold text-white mb-1">Step 1 &amp; 2: HEMS &amp; EPEX Clearing</div>
                <p className="text-slate-400 mb-1.5">
                  Household net load checked against <code className="text-slate-200">17.25 kW</code> (3×25A fuse). Supply &amp; Demand step functions intersect to clear EPEX price and lock binding E-Programs:
                </p>
                <code className="block bg-black/50 p-1.5 rounded text-[11px] text-sky-300 font-mono">
                  Q_S(P_DA,t) = Q_D(P_DA,t)
                </code>
              </div>

              <div className="border border-slate-800/80 rounded p-3 bg-slate-900/40">
                <div className="font-semibold text-white mb-1">Step 3 &amp; 4: Nodal Flow &amp; GOPACS</div>
                <p className="text-slate-400 mb-1.5">
                  Green ≤85%, Yellow 85–100%, Red &gt;100%. GOPACS paired orders must satisfy national balance neutrality and keep the safe counter-node ≤100%:
                </p>
                <code className="block bg-black/50 p-1.5 rounded text-[11px] text-emerald-300 font-mono">
                  ΔP_A + ΔP_B = 0 MW · %Load_safe ≤ 100%
                </code>
              </div>

              <div className="border border-slate-800/80 rounded p-3 bg-slate-900/40">
                <div className="font-semibold text-white mb-1">Step 5 &amp; 6: Inertia &amp; Regeltoestand</div>
                <p className="text-slate-400 mb-1.5">
                  Transformers &gt;110% trip in Phase 4. National frequency maps around 50.00 Hz with inertia <code className="text-slate-200">K_f = 1,000 MW/Hz</code>:
                </p>
                <code className="block bg-black/50 p-1.5 rounded text-[11px] text-amber-300 font-mono">
                  f_t = 50.00 + (ΔP_sys,t / 1,000)
                </code>
              </div>
            </div>
          </div>

          {/* 4. Normalized 0-100 Role KPI Scoring Table */}
          <div>
            <div className="flex items-center gap-2 text-amber-400 font-semibold mb-2.5">
              <Award className="h-4 w-4" />
              <span>5. Normalized 0–100 Role KPI Scoring &amp; Action Guides</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {ROLE_DEFINITIONS.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                      <span>{r.title}</span>
                      <span className="font-mono text-amber-400">
                        {'★'.repeat(r.difficulty)}{'☆'.repeat(5 - r.difficulty)}
                      </span>
                    </div>
                    <div className="text-[11px] text-sky-400 mb-1.5">
                      {r.dutchTitle} · {r.roleType}
                    </div>
                    <p className="text-[11px] text-slate-300 mb-2">{r.winCondition}</p>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 border-t border-slate-800/80 pt-1.5">
                    UI: {r.primaryUiParadigm}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-[#0B0F17] px-6 py-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            <span>Open the Central Market Monitor tab anytime to view the shared Big Screen &amp; 14-seat lobby.</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            Back to Simulation
          </button>
        </div>
      </div>
    </div>
  );
};
