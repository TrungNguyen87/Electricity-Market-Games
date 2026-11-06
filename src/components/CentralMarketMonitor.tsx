import React from 'react';
import {
  Globe,
  Users,
  Zap,
  CheckCircle2,
  Clock,
  Radio,
  Sun,
  Wind,
  Flame,
  ShieldCheck,
  Lock,
  Layers,
  FastForward,
  Home,
} from 'lucide-react';
import {
  CauseEffectTickerItem,
  DifficultyLevel,
  GamePhase,
  GridNodeId,
  GopacsRequest,
  HemsSimulatedBlockResult,
  MultiplayerSeat,
  PlayerRole,
  RegionalNodeState,
  TsoReserveState,
  WeatherScenario,
} from '../types/game';
import {
  DIFFICULTY_CONFIGS,
  M_SCALE_HOUSEHOLDS,
  MULTIPLAYER_PRESETS,
  ROLE_DEFINITIONS,
  TIME_BLOCKS,
} from '../engine/marketEngine';
import { GridMapCanvas } from './GridMapCanvas';

interface CentralMarketMonitorProps {
  roomCode: string;
  onChangeRoomCode: (code: string) => void;
  wsConnected: boolean;
  difficulty: DifficultyLevel;
  onChangeDifficulty: (level: DifficultyLevel) => void;
  seats: MultiplayerSeat[];
  onClaimSeat: (seatId: string, role: PlayerRole) => void;
  onApplyPreset: (presetId: string) => void;
  activePresetId: string;
  scenario: WeatherScenario;
  phase: GamePhase;
  phaseTimeLeft: number;
  onCommitPhase: () => void;
  activeBlockIndex: number;
  onSelectBlock: (index: number) => void;
  epexPrices: number[];
  tsoState: TsoReserveState;
  nodes: RegionalNodeState[];
  selectedNodeId: GridNodeId;
  onSelectNode: (nodeId: GridNodeId) => void;
  causeEffectTicker: CauseEffectTickerItem[];
  hemsResults: HemsSimulatedBlockResult[];
  gopacsRequests: GopacsRequest[];
  shakeTrigger: number;
  isGameMaster: boolean;
  onToggleGameMaster: () => void;
  onGameMasterChangePlayerRole: (newRole: PlayerRole, seatId?: string) => void;
  activePlayerRole: PlayerRole;
  onOpenPersonalDesk: () => void;
  onReturnTitle: () => void;
  isFastForward2x: boolean;
  onToggleFastForward2x: () => void;
  isFrequencyStableForFastForward: boolean;
}

const ALL_ROLES: PlayerRole[] = [
  'END_USER',
  'SUPPLIER',
  'CSP',
  'BRP',
  'DSO',
  'TSO',
];

export const CentralMarketMonitor: React.FC<CentralMarketMonitorProps> = ({
  roomCode,
  onChangeRoomCode,
  wsConnected,
  difficulty,
  onChangeDifficulty,
  seats,
  onClaimSeat,
  onApplyPreset,
  activePresetId,
  scenario,
  phase,
  phaseTimeLeft,
  onCommitPhase,
  activeBlockIndex,
  onSelectBlock,
  epexPrices,
  tsoState,
  nodes,
  selectedNodeId,
  onSelectNode,
  causeEffectTicker,
  hemsResults,
  gopacsRequests,
  shakeTrigger,
  isGameMaster,
  onToggleGameMaster,
  onGameMasterChangePlayerRole,
  activePlayerRole,
  onOpenPersonalDesk,
  onReturnTitle,
  isFastForward2x,
  onToggleFastForward2x,
  isFrequencyStableForFastForward,
}) => {
  const curBlock = TIME_BLOCKS[activeBlockIndex] || TIME_BLOCKS[4];
  const curEpex = epexPrices[activeBlockIndex] ?? 60;
  const curHems = hemsResults[activeBlockIndex];

  const mins = Math.floor(phaseTimeLeft / 60);
  const secs = phaseTimeLeft % 60;
  const formattedTimer = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  // Calculate national generation mix % for active block
  const sunRaw = Math.round(scenario.solarProfile[activeBlockIndex] * 100);
  const windRaw = Math.round(scenario.windProfile[activeBlockIndex] * 100);
  const totalRen = Math.max(10, sunRaw + windRaw);
  const solarMixPct = Math.min(68, Math.round((sunRaw / (totalRen + 45)) * 100));
  const windMixPct = Math.min(68, Math.round((windRaw / (totalRen + 45)) * 100));
  const gasMixPct = Math.max(8, 100 - solarMixPct - windMixPct);

  const gopacsRedispatchMw = gopacsRequests
    .filter((r) => r.solvedByPlayer || r.solvedByCpu)
    .reduce((acc, r) => acc + r.requiredMw * 2, 0);

  // Frequency pendulum position (49.80 Hz = 0%, 50.00 Hz = 50%, 50.20 Hz = 100%)
  const pendulumPct = Math.max(
    4,
    Math.min(96, Math.round(((tsoState.systemFrequencyHz - 49.8) / 0.4) * 100))
  );

  const tsoSeat = seats.find((s) => s.role === 'TSO') || seats[0];
  const humanSeatsCount = seats.filter((s) => s.isHuman).length;
  const readyHumanCount = seats.filter((s) => s.isHuman && s.ready).length;
  const activeRoleTitle =
    ROLE_DEFINITIONS.find((r) => r.id === activePlayerRole)?.title ||
    activePlayerRole;

  return (
    <div className="flex min-h-dvh w-full flex-col overflow-y-auto touch-scroll bg-[#0B0F17] text-slate-100">
      {/* Dedicated Full-Page Header for Central Market Screen */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A]/95 backdrop-blur px-6 py-3 shrink-0">
        <div className="flex items-center gap-3">
          <Globe className="h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-extrabold tracking-tight text-white">
                GRIDLOCK NL — CENTRAL MARKET SCREEN (GAME MASTER &amp; WORLD VIEW)
              </h1>
              <span className="font-mono text-xs text-emerald-400">
                {wsConnected ? '● LIVE WEBSOCKET ROOM' : '● LOCAL SYNC'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {scenario.title} · Block {curBlock.label} · Micro-to-Macro Multiplier:{' '}
              <strong className="text-amber-300 font-mono">
                M_scale = {M_SCALE_HOUSEHOLDS.toLocaleString()} Homes / End-User Seat
              </strong>
            </p>
          </div>
        </div>

        {/* Center Phase & Timer + Phase 4 2x Fast-Forward */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
          <div className="flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5">
            <span className="font-bold text-sky-300">
              {phase.replace(/_/g, ' ')}
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-bold text-white tabular-nums">
              {formattedTimer}
            </span>
          </div>

          {phase === 'PHASE_4_REALTIME' && (
            <button
              onClick={onToggleFastForward2x}
              disabled={!isFrequencyStableForFastForward}
              title={
                isFrequencyStableForFastForward
                  ? 'Toggle 2x Fast-Forward speed while grid frequency is stable'
                  : 'Fast-Forward disabled: Grid frequency is unstable!'
              }
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-sans text-xs font-bold transition-all ${
                !isFrequencyStableForFastForward
                  ? 'border-rose-500/40 bg-rose-950/40 text-rose-300 opacity-60 cursor-not-allowed'
                  : isFastForward2x
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950 shadow-lg'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>
                {!isFrequencyStableForFastForward
                  ? '2x Locked (Freq Unstable)'
                  : isFastForward2x
                  ? '2x Fast-Forward ON'
                  : 'Fast-Forward (2x)'}
              </span>
            </button>
          )}

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5">
            <Radio className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-slate-400">ROOM:</span>
            <input
              type="text"
              value={roomCode}
              maxLength={6}
              onChange={(e) => onChangeRoomCode(e.target.value.toUpperCase())}
              className="w-14 bg-transparent font-bold text-white focus:outline-none uppercase"
            />
          </div>
        </div>

        {/* Right Navigation: Game Master Authority Toggle + Switch to Personal Desk */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onToggleGameMaster}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all ${
              isGameMaster
                ? 'border-amber-400 bg-amber-500 text-slate-950 shadow'
                : 'border-slate-700 bg-slate-800/90 text-slate-300 hover:border-amber-400/60 hover:text-white'
            }`}
          >
            {isGameMaster ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>
              {isGameMaster ? 'Game Master: ON' : 'Game Master: Locked'}
            </span>
          </button>

          <button
            onClick={onOpenPersonalDesk}
            className="flex items-center gap-1.5 rounded-lg border border-sky-400 bg-sky-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400 transition-colors shadow"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>My Role Tab ({activeRoleTitle})</span>
          </button>

          <button
            onClick={onReturnTitle}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Setup</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Full-Page Central Market Floor */}
      <div className="flex-1 p-6 space-y-5 touch-scroll">
        {/* Game Master Authority Control Banner (Only Game Master can change player roles once game starts) */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            isGameMaster
              ? 'border-amber-500/60 bg-amber-500/10 text-amber-100'
              : 'border-slate-800 bg-[#0F172A] text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {isGameMaster ? (
              <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0" />
            ) : (
              <Lock className="h-4 w-4 text-slate-400 shrink-0" />
            )}
            <div>
              <strong className="text-white">
                {isGameMaster
                  ? 'GAME MASTER AUTHORITY ACTIVE — Player Role Reassignment Unlocked:'
                  : 'PLAYER ROLE LOCK ACTIVE — Only the Game Master can change player roles after game start:'}
              </strong>{' '}
              <span>
                {isGameMaster
                  ? 'Select a new Personal Desk role for any player or reassign seats below.'
                  : 'Your Personal Desk is strictly linked to your assigned role. Ask the Game Master to reassign your seat if needed.'}
              </span>
            </div>
          </div>

          {isGameMaster && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] uppercase text-amber-300 mr-1">
                Assign Active Player Desk Role:
              </span>
              {ALL_ROLES.map((r) => (
                <button
                  key={r}
                  onClick={() => onGameMasterChangePlayerRole(r)}
                  className={`rounded border px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                    activePlayerRole === r
                      ? 'border-amber-400 bg-amber-500 text-slate-950'
                      : 'border-slate-700 bg-[#0B0F17] text-slate-300 hover:border-amber-400/60 hover:text-white'
                  }`}
                >
                  {r.replace('_', ' ')}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Row 1: National Grid Frequency Pendulum (Left) + Live Market Prices & M_scale Impact (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* National Grid Frequency Pendulum */}
          <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  NATIONAL GRID FREQUENCY (TSO: {tsoSeat.playerName})
                </div>
                <div className="text-xs text-slate-400 font-mono mt-0.5">
                  Formula: f_t = 50.00 + (ΔP_sys / 1,000 MW/Hz)
                </div>
              </div>
              <div className="text-right font-mono">
                <span
                  className={`text-lg font-extrabold ${
                    Math.abs(50 - tsoState.systemFrequencyHz) > 0.12
                      ? 'text-rose-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {tsoState.systemFrequencyHz.toFixed(3)} Hz
                </span>
              </div>
            </div>

            {/* Visual Pendulum Gauge */}
            <div className="my-2 space-y-1.5 font-mono text-xs">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>49.80 Hz (Under-Freq)</span>
                <span className="text-white font-bold">50.00 Hz Nominal</span>
                <span>50.20 Hz (Over-Freq)</span>
              </div>
              <div className="relative h-4 w-full rounded-full bg-[#0B0F17] border border-slate-700 overflow-hidden">
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-500 z-10" />
                <div
                  style={{ left: `calc(${pendulumPct}% - 8px)` }}
                  className={`absolute top-0.5 h-2.5 w-4 rounded-full transition-all ${
                    Math.abs(50 - tsoState.systemFrequencyHz) > 0.12
                      ? 'bg-rose-500'
                      : 'bg-emerald-400'
                  }`}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-slate-800/80">
              <span className="text-slate-300">
                Status:{' '}
                <strong
                  className={
                    tsoState.currentRegulationState === 2
                      ? 'text-rose-400'
                      : tsoState.currentRegulationState === 1
                      ? 'text-amber-300'
                      : 'text-sky-300'
                  }
                >
                  {tsoState.systemFrequencyHz.toFixed(2)} Hz (
                  {tsoState.currentRegulationState === -1
                    ? 'OVERSUPPLY · STATE -1'
                    : tsoState.currentRegulationState === 1
                    ? 'DEFICIT · STATE +1'
                    : 'OSCILLATING · STATE 2 DUAL PENALTY'}
                  )
                </strong>
              </span>
              <span className="text-slate-400">
                ΔP_sys:{' '}
                {tsoState.liveSystemImbalanceMw >= 0
                  ? `+${tsoState.liveSystemImbalanceMw}`
                  : tsoState.liveSystemImbalanceMw}{' '}
                MW
              </span>
            </div>
          </div>

          {/* Live Market Prices & M_scale Micro-to-Macro Impact */}
          <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 flex flex-col justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              LIVE WHOLESALE PRICES &amp; MICRO-TO-MACRO CLUSTER IMPACT
            </div>

            <div className="grid grid-cols-3 gap-2.5 font-mono text-xs">
              <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                <div className="text-[10px] text-slate-400">
                  EPEX DAY-AHEAD ({curBlock.shortLabel})
                </div>
                <div
                  className={`text-base font-extrabold mt-0.5 ${
                    curEpex < 0
                      ? 'text-emerald-400'
                      : curEpex > 140
                      ? 'text-rose-400'
                      : 'text-white'
                  }`}
                >
                  {curEpex.toFixed(1)} €/MWh
                </div>
                <div className="text-[10px] text-slate-500">
                  {(curEpex / 1000).toFixed(3)} €/kWh
                </div>
              </div>

              <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                <div className="text-[10px] text-slate-400">
                  TENNET IMBALANCE PRICE
                </div>
                <div
                  className={`text-base font-extrabold mt-0.5 ${
                    tsoState.currentRegulationState === 2
                      ? 'text-rose-400'
                      : 'text-amber-300'
                  }`}
                >
                  {tsoState.liveImbalancePriceEurMwh >= 0
                    ? `+${tsoState.liveImbalancePriceEurMwh}`
                    : tsoState.liveImbalancePriceEurMwh}{' '}
                  €/MWh
                </div>
                <div className="text-[10px] text-slate-500">
                  Regeltoestand {tsoState.currentRegulationState > 0 ? '+' : ''}
                  {tsoState.currentRegulationState}
                </div>
              </div>

              <div className="rounded border border-amber-500/30 bg-[#0B0F17] p-2.5">
                <div className="text-[10px] text-amber-300">
                  END-USER CLUSTER (×2,500)
                </div>
                <div className="text-base font-extrabold text-white mt-0.5">
                  {curHems
                    ? `${
                        curHems.macroClusterMw >= 0
                          ? `+${curHems.macroClusterMw}`
                          : curHems.macroClusterMw
                      } MW`
                    : '0.0 MW'}
                </div>
                <div className="text-[10px] text-slate-400">
                  1 Home: {curHems ? `${curHems.netGridKw} kW` : '0 kW'} → Node East
                </div>
              </div>
            </div>

            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>
                Difficulty:{' '}
                <strong className="text-white">
                  {DIFFICULTY_CONFIGS[difficulty].name}
                </strong>
              </span>
              <span>
                Ready Barrier:{' '}
                <strong className="text-emerald-400">
                  {readyHumanCount}/{humanSeatsCount} Humans Ready
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: Physical Dutch Grid Map (Left) + Live Cause & Effect Ticker (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 h-[360px]">
            <GridMapCanvas
              nodes={nodes}
              activeBlockIndex={activeBlockIndex}
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
              frequencyHz={tsoState.systemFrequencyHz}
              regulationState={tsoState.currentRegulationState}
              imbalancePriceEurMwh={tsoState.liveImbalancePriceEurMwh}
              isRealtimePhase={phase === 'PHASE_4_REALTIME'}
              shakeTrigger={shakeTrigger}
              compact={false}
            />
          </div>

          {/* Live Cause & Effect Ticker ("Who Did What?") */}
          <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#0F172A] p-4 flex flex-col h-[360px]">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Zap className="h-4 w-4 text-amber-400" />
                <span>LIVE CAUSE &amp; EFFECT TICKER (WHO DID WHAT?)</span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                Real-Time Grid Ripple
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 py-2.5 pr-1">
              {causeEffectTicker.map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    ev.severity === 'CRITICAL'
                      ? 'border-rose-500/50 bg-rose-500/10'
                      : ev.severity === 'WARNING'
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : ev.severity === 'SUCCESS'
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-slate-800 bg-[#0B0F17]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] mb-1">
                    <span className="font-bold text-sky-300">
                      🕒 {ev.time} · [{ev.actor}]
                    </span>
                    <span className="text-amber-300 font-bold">
                      {ev.nodeImpactText}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-200 leading-snug">
                    {ev.actionText}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Row 3: Merit Order & Generation Mix (Left) + 14-Seat Role Assignment Floor (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              MERIT ORDER &amp; NATIONAL GENERATION MIX (BLOCK {curBlock.shortLabel})
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-xs">
              <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                <div className="flex items-center gap-1 text-amber-400 font-bold">
                  <Sun className="h-3.5 w-3.5" />
                  <span>Solar PV</span>
                </div>
                <div className="text-base font-extrabold text-white mt-1">
                  {solarMixPct}%
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                <div className="flex items-center gap-1 text-sky-400 font-bold">
                  <Wind className="h-3.5 w-3.5" />
                  <span>Offshore Wind</span>
                </div>
                <div className="text-base font-extrabold text-white mt-1">
                  {windMixPct}%
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                <div className="flex items-center gap-1 text-orange-400 font-bold">
                  <Flame className="h-3.5 w-3.5" />
                  <span>Gas CCGT</span>
                </div>
                <div className="text-base font-extrabold text-white mt-1">
                  {gasMixPct}%
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-mono pt-1 text-slate-300">
              <span>
                Active Solar Curtailment:{' '}
                <strong className="text-amber-300">
                  {curHems?.solarGenKw === 0 &&
                  scenario.solarProfile[activeBlockIndex] > 0
                    ? '20.0 MW'
                    : '0.0 MW'}
                </strong>
              </span>
              <span>
                GOPACS Redispatch Volume:{' '}
                <strong className="text-emerald-400">{gopacsRedispatchMw} MW</strong>
              </span>
            </div>
          </div>

          {/* 14-Seat Hybrid Human-Bot Architecture & Game Master Seat Assignment */}
          <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Users className="h-4 w-4 text-sky-400" />
                <span>
                  14-SEAT HYBRID HUMAN-BOT FLOOR{' '}
                  {isGameMaster
                    ? '(GAME MASTER: CLICK SEAT TO REASSIGN)'
                    : '(ROLES LOCKED BY GAME MASTER)'}
                </span>
              </div>
              {isGameMaster && (
                <div className="flex flex-wrap items-center gap-1">
                  {MULTIPLAYER_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => onApplyPreset(preset.id)}
                      className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-colors ${
                        activePresetId === preset.id
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-[#0B0F17] text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {preset.playerCountLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
              {seats.map((seat) => (
                <div
                  key={seat.seatId}
                  onClick={() => {
                    if (isGameMaster) {
                      onClaimSeat(seat.seatId, seat.role);
                    }
                  }}
                  className={`rounded border p-2 text-left transition-all ${
                    isGameMaster ? 'cursor-pointer' : 'cursor-not-allowed opacity-90'
                  } ${
                    seat.isHuman
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-slate-800 bg-[#0B0F17]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span
                      className={
                        seat.isHuman ? 'text-sky-300 font-bold' : 'text-slate-500'
                      }
                    >
                      {seat.seatId}
                    </span>
                    <span className="flex items-center gap-0.5 text-emerald-400 font-bold">
                      {seat.ready ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3 text-amber-400" />
                      )}
                      {seat.kpiScore}pt
                    </span>
                  </div>
                  <div className="text-xs font-bold text-white truncate mt-0.5">
                    {seat.playerName}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {seat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Time Block Scrubber & Phase Commit Footer on Full-Page Central Screen */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0F172A] px-6 py-2.5 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-mono uppercase text-slate-400 mr-1">
            Inspect Block:
          </span>
          {(difficulty === 1 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6, 7]).map((i) => {
            const b = TIME_BLOCKS[i];
            const isSelected = activeBlockIndex === i;
            const epex = epexPrices[i];
            return (
              <button
                key={b.index}
                onClick={() => onSelectBlock(i)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-mono transition-all whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'border-sky-400 bg-sky-500/20 text-white font-bold'
                    : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:border-slate-700'
                }`}
              >
                [{difficulty === 1 ? b.easyGroupLabel : b.shortLabel}] €{epex}
              </button>
            );
          })}
        </div>

        <button
          onClick={onCommitPhase}
          className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 transition-colors shadow"
        >
          <FastForward className="h-4 w-4 fill-current" />
          <span>Advance Market Phase &gt;&gt;</span>
        </button>
      </footer>
    </div>
  );
};
