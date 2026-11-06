import React, { useState } from 'react';
import { X, CheckCircle2, Target, Shield, Zap, Layers, Play } from 'lucide-react';
import { PlayerRole } from '../types/game';
import { ROLE_DEFINITIONS } from '../engine/marketEngine';
import { sound } from '../utils/sound';

interface RoleGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedRole: PlayerRole;
  onSelectRole: (role: PlayerRole) => void;
}

interface VisualRoleGuide {
  id: PlayerRole;
  emoji: string;
  shortName: string;
  tagline: string;
  colorAccent: string;
  kpiSplits: { label: string; weightPct: number; color: string }[];
  responsibilities: { icon: string; title: string; detail: string }[];
  marketActions: {
    market: string;
    icon: string;
    action: string;
  }[];
}

export const VISUAL_ROLE_GUIDES: VisualRoleGuide[] = [
  {
    id: 'END_USER',
    emoji: '🏠',
    shortName: 'Smart Household (Consumer)',
    tagline: 'Manage home appliances, rooftop solar, EV & battery across 2,500 homes',
    colorAccent: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400',
    kpiSplits: [
      { label: 'Home Comfort (EV ≥80%, 20°C, Laundry, Fuse Safe)', weightPct: 50, color: 'bg-emerald-500' },
      { label: 'Energy Bill Savings vs. Passive Home', weightPct: 50, color: 'bg-sky-500' },
    ],
    responsibilities: [
      {
        icon: '🚗',
        title: 'Shift Heavy Appliances to Cheap Hours',
        detail: 'Drag your Electric Car (11 kW) and Laundry (3 kW) out of expensive evening peaks into sunny/windy hours.',
      },
      {
        icon: '⚡',
        title: 'Protect Your 17.25 kW Main Fuse',
        detail: 'Never run EV + Battery + Heat Pump + Laundry all at once above 17.25 kW (3×25A limit).',
      },
      {
        icon: '🔋',
        title: 'Support the Grid for Bonus Coins',
        detail: 'Discharge your home battery or pause EV charging when the 50 Hz Wheel or East Pipe is overloaded.',
      },
    ],
    marketActions: [
      { market: '1. Day-Ahead Page', icon: '☀️', action: 'Drag EV 🚗, Laundry 🧺 & Heat Pump 🌡️ to the lowest price bar (capped at 17.25 kW).' },
      { market: '2. 50Hz Wheel Page', icon: '⚙️', action: 'Click Discharge Battery (+€300) when the 50 Hz Wheel tilts left or right!' },
      { market: '3. Intraday Page', icon: '🔄', action: 'Offer spare EV/Battery flexibility bricks on the Swap Board.' },
      { market: '4. Congestion Page', icon: '🔌', action: 'Accept DSO local flex alerts to relieve neighborhood cable overload.' },
    ],
  },
  {
    id: 'BRP',
    emoji: '⚡',
    shortName: 'Power Producer (BRP Trader)',
    tagline: 'Operate Wind Parks, Solar Fields & Gas Turbines and keep your E-Program balanced',
    colorAccent: 'border-amber-500/50 bg-amber-500/10 text-amber-400',
    kpiSplits: [
      { label: 'Wholesale Trading Profit (€)', weightPct: 70, color: 'bg-amber-500' },
      { label: 'E-Program Forecast Accuracy (Zero Imbalance)', weightPct: 30, color: 'bg-emerald-500' },
    ],
    responsibilities: [
      {
        icon: '🧱',
        title: 'Stack Generation Bricks in Day-Ahead',
        detail: 'Offer green €0 Solar/Wind bricks first, and dispatch orange Gas bricks only when prices cover fuel cost.',
      },
      {
        icon: '📐',
        title: 'Keep Your Ghost Blueprint 100% Solid',
        detail: 'Your Day-Ahead schedule locks as a binding E-Program promise to TenneT.',
      },
      {
        icon: '🛠️',
        title: 'Fix Weather Errors Before Delivery',
        detail: 'If clouds or wind drops leave a red hole in your blueprint, buy replacement bricks on Intraday to avoid €300 fines.',
      },
    ],
    marketActions: [
      { market: '1. Day-Ahead Page', icon: '☀️', action: 'Stack 🟢 Solar, 🟢 Wind & 🟠 Gas bricks into the Merit Order Bucket.' },
      { market: '2. 50Hz Wheel Page', icon: '⚙️', action: 'Ramp standby gas turbines up/down to help push the 50 Hz Wheel back to center.' },
      { market: '3. Intraday Page', icon: '🔄', action: 'Drag replacement bricks from the Swap Board into flashing red blueprint holes.' },
      { market: '4. Congestion Page', icon: '🔌', action: 'Redispatch generation away from overloaded regional pipes.' },
    ],
  },
  {
    id: 'TSO',
    emoji: '⚖️',
    shortName: 'National Grid Operator (TSO - TenneT)',
    tagline: 'Guardian of the 50.00 Hz Moving Wheel and high-voltage 380 kV backbone',
    colorAccent: 'border-sky-500/50 bg-sky-500/10 text-sky-400',
    kpiSplits: [
      { label: '50.00 Hz Stability (49.90–50.10 Hz)', weightPct: 60, color: 'bg-sky-500' },
      { label: 'Reserve Budget Efficiency', weightPct: 40, color: 'bg-emerald-500' },
    ],
    responsibilities: [
      {
        icon: '⚙️',
        title: 'Keep the Moving Wheel at 50.00 Hz',
        detail: 'Physics law: f_t = 50.00 + ΔP_sys / 1,000. Any gap between Supply and Demand spins the wheel left or right!',
      },
      {
        icon: '🚀',
        title: 'Activate Emergency Reserves (FCR / aFRR)',
        detail: 'Fire upward backup turbines during shortages or downward curtailment during surpluses before the 15s blackout timer hits zero.',
      },
      {
        icon: '💶',
        title: 'Settle Imbalance Penalties',
        detail: 'Bill unbalanced BRPs who caused the shortage and reward players who helped restore 50.00 Hz.',
      },
    ],
    marketActions: [
      { market: '1. Day-Ahead Page', icon: '☀️', action: 'Monitor national supply/demand clearing and procure standby reserve capacity.' },
      { market: '2. 50Hz Wheel Page', icon: '⚙️', action: 'Fire emergency backup reserves 🚀 to keep the 50.00 Hz Wheel centered and prevent blackout!' },
      { market: '3. Intraday Page', icon: '🔄', action: 'Track weather radar swings and remaining unhedged system imbalances.' },
      { market: '4. Congestion Page', icon: '🔌', action: 'Verify GOPACS paired orders stay balance-neutral (ΔP_East + ΔP_West = 0 MW).' },
    ],
  },
  {
    id: 'DSO',
    emoji: '🔌',
    shortName: 'Regional Grid Operator (DSO)',
    tagline: 'Protect regional power pipes & neighborhood transformers from overheating',
    colorAccent: 'border-rose-500/50 bg-rose-500/10 text-rose-400',
    kpiSplits: [
      { label: 'Zero Transformer Blackouts (≤100% Load)', weightPct: 60, color: 'bg-rose-500' },
      { label: 'Regulated Congestion Budget Efficiency', weightPct: 40, color: 'bg-amber-500' },
    ],
    responsibilities: [
      {
        icon: '🚨',
        title: 'Spot Overloaded Regional Pipes',
        detail: 'Each regional pipe fits max 3 Bricks (100% thermal limit). Cheap solar or EV peaks can swell pipes to 5/3 Bricks!',
      },
      {
        icon: '🪙',
        title: 'Post Golden Bounty Coins on GOPACS',
        detail: 'Attach spread bounties to congested pipes so Aggregators & Households soak up excess flow.',
      },
      {
        icon: '🛡️',
        title: 'Prevent Neighborhood Blackouts',
        detail: 'Issue Capacity Limiting Contracts (CBC) or reinforce substations before cables trip.',
      },
    ],
    marketActions: [
      { market: '1. Day-Ahead Page', icon: '☀️', action: 'Forecast which time slots will overload East or North regional cables.' },
      { market: '2. 50Hz Wheel Page', icon: '⚙️', action: 'Monitor real-time transformer thermal loading across all 4 Dutch regions.' },
      { market: '3. Intraday Page', icon: '🔄', action: 'Publish congestion alerts when weather shifts increase local solar/wind.' },
      { market: '4. Congestion Page', icon: '🔌', action: 'Attach Golden Bounty Coins 🪙 onto shaking red pipes on the GOPACS map.' },
    ],
  },
  {
    id: 'CSP',
    emoji: '🔋',
    shortName: 'Flex Aggregator (CSP VPP)',
    tagline: 'Operate a Virtual Power Plant of batteries & solve GOPACS puzzles with the Two-Ended Magnet',
    colorAccent: 'border-purple-500/50 bg-purple-500/10 text-purple-400',
    kpiSplits: [
      { label: 'GOPACS Spread & Reserve Revenue', weightPct: 70, color: 'bg-purple-500' },
      { label: 'National Balance Neutrality (0 MW Net Drift)', weightPct: 30, color: 'bg-sky-500' },
    ],
    responsibilities: [
      {
        icon: '🧲',
        title: 'Use the Two-Ended GOPACS Magnet',
        detail: 'Snap the Blue Sponge (-2 Bricks) on a congested pipe AND the Orange Injector (+2 Bricks) on a safe pipe.',
      },
      {
        icon: '⚖️',
        title: 'Keep National Sum Equal to Zero',
        detail: 'Because -2 Bricks + 2 Bricks = 0, you cure local pipe overload without tilting the national 50 Hz Wheel!',
      },
      {
        icon: '🔋',
        title: 'Sell Spare Battery Bricks on Intraday',
        detail: 'Provide fast battery bricks on the Intraday Swap Board when wind or solar producers fall short.',
      },
    ],
    marketActions: [
      { market: '1. Day-Ahead Page', icon: '☀️', action: 'Charge VPP battery fleets during cheap green hours.' },
      { market: '2. 50Hz Wheel Page', icon: '⚙️', action: 'Provide fast VPP frequency response when the 50 Hz Wheel deflects.' },
      { market: '3. Intraday Page', icon: '🔄', action: 'Post €60 Battery Bricks on the Swap Board for producers in need.' },
      { market: '4. Congestion Page', icon: '🔌', action: 'Snap Blue Sponge (East) + Orange Injector (West) to claim DSO bounties!' },
    ],
  },
  {
    id: 'SUPPLIER',
    emoji: '🏷️',
    shortName: 'Energy Retailer (Supplier)',
    tagline: 'Buy wholesale electricity on EPEX and design Fixed or Dynamic contracts for households',
    colorAccent: 'border-cyan-500/50 bg-cyan-500/10 text-cyan-400',
    kpiSplits: [
      { label: 'Retail Margin vs. Wholesale Cost', weightPct: 50, color: 'bg-cyan-500' },
      { label: 'Customer Market Share (%)', weightPct: 50, color: 'bg-emerald-500' },
    ],
    responsibilities: [
      {
        icon: '🏷️',
        title: 'Set Competitive Retail Tariffs',
        detail: 'Balance Fixed rates, Dynamic markups, and solar export fees (Terugleverkosten) to win households.',
      },
      {
        icon: '🛒',
        title: 'Hedge Customer Load in Day-Ahead',
        detail: 'Buy enough bricks in the Day-Ahead bucket to cover your customers’ expected evening demand.',
      },
      {
        icon: '🛡️',
        title: 'Avoid Unhedged Imbalance Spikes',
        detail: 'If your customers consume more than you bought in Day-Ahead, you pay the live 50 Hz Imbalance price!',
      },
    ],
    marketActions: [
      { market: '1. Day-Ahead Page', icon: '☀️', action: 'Set Fixed/Dynamic retail tariffs and buy wholesale blocks for your customers.' },
      { market: '2. 50Hz Wheel Page', icon: '⚙️', action: 'Track real-time imbalance costs on unhedged customer demand.' },
      { market: '3. Intraday Page', icon: '🔄', action: 'Adjust wholesale hedges when cold weather boosts customer heating demand.' },
      { market: '4. Congestion Page', icon: '🔌', action: 'Incentivize Dynamic contract households to shift load out of congested peaks.' },
    ],
  },
];

export const RoleGuideModal: React.FC<RoleGuideModalProps> = ({
  isOpen,
  onClose,
  selectedRole,
  onSelectRole,
}) => {
  const [activeTabRole, setActiveTabRole] = useState<PlayerRole>(selectedRole);

  if (!isOpen) return null;

  const activeGuide =
    VISUAL_ROLE_GUIDES.find((g) => g.id === activeTabRole) || VISUAL_ROLE_GUIDES[0];
  const engineRoleDef =
    ROLE_DEFINITIONS.find((r) => r.id === activeTabRole) || ROLE_DEFINITIONS[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="relative flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0F172A] text-slate-100 shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4 shrink-0">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-400">
              ROLES, GOALS &amp; RESPONSIBILITIES GUIDE
            </div>
            <h2 className="text-lg font-extrabold text-white">
              Who Does What in the Dutch Electricity Market?
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white transition-colors"
            aria-label="Close role guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Role Selector Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 bg-[#0B0F17] px-5 py-2.5 shrink-0">
          {VISUAL_ROLE_GUIDES.map((g) => {
            const isActive = g.id === activeTabRole;
            return (
              <button
                key={g.id}
                onClick={() => {
                  sound.playClick();
                  setActiveTabRole(g.id);
                }}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-sky-400 bg-sky-500/20 text-white shadow'
                    : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-white'
                }`}
              >
                <span className="text-base">{g.emoji}</span>
                <span>{g.shortName.split(' (')[0]}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Visual Content */}
        <div className="touch-scroll flex-1 p-5 space-y-5">
          {/* 1. Role Hero Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0B0F17] p-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-700 bg-slate-900 text-3xl shadow-inner">
                {activeGuide.emoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-white">
                    {activeGuide.shortName}
                  </h3>
                  <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] text-sky-300">
                    {engineRoleDef.dutchTitle}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">{activeGuide.tagline}</p>
              </div>
            </div>

            <button
              onClick={() => {
                sound.playAuctionClear();
                onSelectRole(activeGuide.id);
                onClose();
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors shrink-0 shadow-md"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Select {activeGuide.shortName.split(' (')[0]}</span>
            </button>
          </div>

          {/* 2. Visual Goal & Win Condition Bar */}
          <div className="rounded-2xl border border-slate-800 bg-[#0B0F17] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5 text-amber-400">
                <Target className="h-4 w-4" />
                <span>Your Goal &amp; 100-Point Score Breakdown</span>
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Pass Target: ≥ 65 / 100 pts
              </span>
            </div>

            {/* Visual Segmented Progress Bar */}
            <div className="h-7 w-full rounded-xl overflow-hidden flex border border-slate-800 p-0.5 gap-1 bg-slate-950">
              {activeGuide.kpiSplits.map((split, idx) => (
                <div
                  key={idx}
                  style={{ width: `${split.weightPct}%` }}
                  className={`${split.color} rounded-lg flex items-center justify-center px-2 text-[11px] font-extrabold text-slate-950 truncate`}
                >
                  {split.weightPct}% · {split.label}
                </div>
              ))}
            </div>
          </div>

          {/* 3. Core Responsibilities (3 Visual Cards) */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-emerald-400" />
              <span>Your 3 Core Responsibilities</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {activeGuide.responsibilities.map((resp, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{resp.icon}</span>
                    <span className="text-xs font-extrabold text-white">{resp.title}</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{resp.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 4. What You Do on Each Separate Market Page */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-sky-400" />
              <span>What You Can Do on Each Dedicated Market Page</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeGuide.marketActions.map((ma, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0B0F17] p-3"
                >
                  <span className="text-xl shrink-0">{ma.icon}</span>
                  <div>
                    <div className="text-xs font-extrabold text-sky-300">{ma.market}</div>
                    <p className="text-xs text-slate-300 mt-0.5 leading-snug">{ma.action}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Player vs Game Master Distinction Note */}
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="text-xl">👑</span>
              <div>
                <div className="font-extrabold text-white">
                  Player Tab vs. Game Master Monitor
                </div>
                <p className="text-slate-300 mt-0.5">
                  Each player sees a clean, minimal workspace with <strong>only their own role’s controls and visuals</strong>. Only the <strong>Game Master</strong> has the All-Seats Monitor to oversee every role simultaneously.
                </p>
              </div>
            </div>
            <CheckCircle2 className="h-5 w-5 text-amber-400 shrink-0" />
          </div>
        </div>
      </div>
    </div>
  );
};
