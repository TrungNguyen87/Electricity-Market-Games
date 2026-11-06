import React, { useEffect, useRef } from 'react';
import { GridNodeId, RegionalNodeState, RegulationState } from '../types/game';

interface GridMapCanvasProps {
  nodes: RegionalNodeState[];
  activeBlockIndex: number;
  selectedNodeId: GridNodeId;
  onSelectNode: (nodeId: GridNodeId) => void;
  frequencyHz: number;
  regulationState: RegulationState;
  imbalancePriceEurMwh: number;
  isRealtimePhase: boolean;
  shakeTrigger: number;
  compact?: boolean;
}

interface Particle {
  linkIndex: number;
  progress: number;
  speed: number;
  size: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  color: string;
}

const NODE_POSITIONS: Record<GridNodeId, { nx: number; ny: number; shortTitle: string; sub: string }> = {
  NODE_NORTH: {
    nx: 0.62,
    ny: 0.20,
    shortTitle: 'N1 · NORTH / COAST',
    sub: 'Eemshaven Offshore Wind',
  },
  NODE_WEST: {
    nx: 0.30,
    ny: 0.44,
    shortTitle: 'N3 · WEST (RANDSTAD)',
    sub: 'Noord/Zuid-Holland Load',
  },
  NODE_EAST: {
    nx: 0.72,
    ny: 0.62,
    shortTitle: 'N2 · EAST / SOUTH',
    sub: 'Gelderland/Brabant PV & EV',
  },
  NODE_PORT: {
    nx: 0.24,
    ny: 0.76,
    shortTitle: 'N4 · PORT / INDUSTRIAL',
    sub: 'Rotterdam CCGT & H2',
  },
};

const HUB_POS = { nx: 0.48, ny: 0.50 };

export const GridMapCanvas: React.FC<GridMapCanvasProps> = ({
  nodes,
  activeBlockIndex,
  selectedNodeId,
  onSelectNode,
  frequencyHz,
  regulationState,
  imbalancePriceEurMwh,
  isRealtimePhase,
  shakeTrigger,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    nodes,
    activeBlockIndex,
    selectedNodeId,
    frequencyHz,
    regulationState,
    imbalancePriceEurMwh,
    isRealtimePhase,
  });

  const shakeRef = useRef(0);
  const burstsRef = useRef<BurstParticle[]>([]);

  useEffect(() => {
    stateRef.current = {
      nodes,
      activeBlockIndex,
      selectedNodeId,
      frequencyHz,
      regulationState,
      imbalancePriceEurMwh,
      isRealtimePhase,
    };
  }, [
    nodes,
    activeBlockIndex,
    selectedNodeId,
    frequencyHz,
    regulationState,
    imbalancePriceEurMwh,
    isRealtimePhase,
  ]);

  useEffect(() => {
    if (shakeTrigger > 0) {
      shakeRef.current = 9;
      const canvas = canvasRef.current;
      if (canvas) {
        const cx = canvas.width * HUB_POS.nx;
        const cy = canvas.height * HUB_POS.ny;
        for (let i = 0; i < 20; i++) {
          const angle = (Math.PI * 2 * i) / 20;
          const speed = 40 + Math.random() * 90;
          burstsRef.current.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            alpha: 1,
            color: '#F59E0B',
          });
        }
      }
    }
  }, [shakeTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: Particle[] = [];
    for (let linkIndex = 0; linkIndex < 4; linkIndex++) {
      for (let j = 0; j < 9; j++) {
        particles.push({
          linkIndex,
          progress: j / 9,
          speed: 0.25 + (j % 3) * 0.05,
          size: 2.5,
        });
      }
    }

    let animationFrameId: number;
    let lastTime = performance.now();
    let wavePhase = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = parent.clientWidth * dpr;
      canvas.height = parent.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05); // Clamp frame delta time per 60fps simulation guidelines
      lastTime = now;

      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : 640;
      const h = parent ? parent.clientHeight : 360;

      const {
        nodes: curNodes,
        activeBlockIndex: blockIdx,
        selectedNodeId: selId,
        frequencyHz: freq,
        regulationState: regState,
        imbalancePriceEurMwh: imbPrice,
        isRealtimePhase: realtime,
      } = stateRef.current;

      wavePhase += dt * (realtime ? 9.0 : 3.5);

      ctx.save();

      // Decaying camera shake
      if (shakeRef.current > 0.2) {
        const dx = (Math.random() - 0.5) * shakeRef.current;
        const dy = (Math.random() - 0.5) * shakeRef.current;
        ctx.translate(dx, dy);
        shakeRef.current *= Math.pow(0.04, dt);
      } else {
        shakeRef.current = 0;
      }

      // 1. Tactical Dark Slate Background + Grid Coordinate Lines
      ctx.fillStyle = '#0B0F17';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
      ctx.lineWidth = 1;
      const gridStep = 36;
      for (let x = 0; x < w; x += gridStep) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // 2. Stylized Dutch Geographic Silhouette Contour
      ctx.save();
      ctx.beginPath();
      const nlPoints = [
        [0.52, 0.08],
        [0.72, 0.11],
        [0.76, 0.30],
        [0.82, 0.52],
        [0.78, 0.76],
        [0.62, 0.89],
        [0.44, 0.86],
        [0.16, 0.82],
        [0.19, 0.64],
        [0.26, 0.42],
        [0.36, 0.22],
      ];
      nlPoints.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * w, py * h);
        else ctx.lineTo(px * w, py * h);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      const hubX = HUB_POS.nx * w;
      const hubY = HUB_POS.ny * h;

      // 3. Draw High-Voltage 380kV / 150kV Corridors & Electron Flow Particles
      curNodes.forEach((node, idx) => {
        const pos = NODE_POSITIONS[node.id];
        const nx = pos.nx * w;
        const ny = pos.ny * h;

        const flowMw = node.actualFlowMw[blockIdx] ?? 0;
        const absFlow = Math.abs(flowMw);
        const loadPct = Math.round((absFlow / node.thermalLimitMw) * 100);
        const isCongested = loadPct >= 100;
        const isWarn = loadPct >= 80 && loadPct < 100;

        const corridorColor = isCongested
          ? '#EF4444'
          : isWarn
          ? '#F59E0B'
          : '#10B981';

        // Base corridor cable
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(hubX, hubY);
        ctx.strokeStyle = isCongested
          ? 'rgba(239, 68, 68, 0.45)'
          : isWarn
          ? 'rgba(245, 158, 11, 0.38)'
          : 'rgba(16, 185, 129, 0.28)';
        ctx.lineWidth = isCongested ? 5 : 3.5;
        ctx.stroke();

        // Update & draw directional particles along this corridor
        const flowSpeedMultiplier = Math.max(0.25, Math.min(2.2, absFlow / 250));
        particles
          .filter((p) => p.linkIndex === idx)
          .forEach((p) => {
            // Positive flowMw = Node exporting to Central TSO Hub; Negative = Node importing from Hub
            const dir = flowMw >= 0 ? 1 : -1;
            p.progress = (p.progress + dt * p.speed * flowSpeedMultiplier * dir + 1) % 1;
            const px = nx + (hubX - nx) * p.progress;
            const py = ny + (hubY - ny) * p.progress;

            ctx.beginPath();
            ctx.arc(px, py, isCongested ? 3.5 : 2.6, 0, Math.PI * 2);
            ctx.fillStyle = corridorColor;
            ctx.fill();
          });

        // Midpoint cable thermal tag
        const midX = (nx + hubX) * 0.5;
        const midY = (ny + hubY) * 0.5;
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = corridorColor;
        ctx.lineWidth = 1;
        const tagW = 84;
        const tagH = 20;
        ctx.beginPath();
        ctx.roundRect(midX - tagW / 2, midY - tagH / 2, tagW, tagH, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const sign = flowMw >= 0 ? '+' : '';
        ctx.fillText(`${sign}${flowMw}MW · ${loadPct}%`, midX, midY + 0.5);
      });

      // 4. Draw Central TenneT 380kV National Hub
      ctx.beginPath();
      ctx.arc(hubX, hubY, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = regState === 2 ? '#EF4444' : '#38BDF8';
      ctx.stroke();

      ctx.fillStyle = '#38BDF8';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TENNET 380kV', hubX, hubY - 4);
      ctx.fillStyle = '#F1F5F9';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(`${freq.toFixed(2)} Hz`, hubX, hubY + 9);

      // 5. Draw the 4 Regional DSO Nodes (Interactive Cards on Canvas)
      curNodes.forEach((node) => {
        const pos = NODE_POSITIONS[node.id];
        const nx = pos.nx * w;
        const ny = pos.ny * h;
        const isSelected = node.id === selId;

        const flowMw = node.actualFlowMw[blockIdx] ?? 0;
        const absFlow = Math.abs(flowMw);
        const loadPct = Math.round((absFlow / node.thermalLimitMw) * 100);
        const isCongested = loadPct >= 100;
        const isWarn = loadPct >= 80 && loadPct < 100;

        const statusColor = isCongested
          ? '#EF4444'
          : isWarn
          ? '#F59E0B'
          : '#10B981';
        const statusText = isCongested
          ? 'CONGESTED'
          : isWarn
          ? 'ELEVATED'
          : 'NOMINAL';

        const boxW = compact ? 148 : 168;
        const boxH = compact ? 54 : 62;
        const bx = nx - boxW / 2;
        const by = ny - boxH / 2;

        // Selection ring
        if (isSelected) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(bx - 3, by - 3, boxW + 6, boxH + 6, 8);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 6);
        ctx.fillStyle = isSelected ? '#1E293B' : '#0F172A';
        ctx.fill();
        ctx.lineWidth = isCongested ? 2 : 1.2;
        ctx.strokeStyle = isSelected ? '#38BDF8' : statusColor;
        ctx.stroke();

        // Title & Status
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(pos.shortTitle, bx + 8, by + 14);

        ctx.textAlign = 'right';
        ctx.fillStyle = statusColor;
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.fillText(`${statusText}`, bx + boxW - 8, by + 14);

        // Subtitle & Metrics
        ctx.textAlign = 'left';
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        const flowLabel = flowMw >= 0 ? `Gen +${flowMw} MW` : `Load ${flowMw} MW`;
        ctx.fillText(
          `${flowLabel} / ${node.thermalLimitMw} MW`,
          bx + 8,
          by + 30
        );

        // Thermal load bar inside node box
        const barX = bx + 8;
        const barY = by + boxH - 14;
        const barW = boxW - 16;
        const barH = 6;

        ctx.fillStyle = '#090D16';
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 3);
        ctx.fill();

        const fillRatio = Math.min(1, loadPct / 130);
        ctx.fillStyle = statusColor;
        ctx.beginPath();
        ctx.roundRect(barX, barY, Math.max(6, barW * fillRatio), barH, 3);
        ctx.fill();
      });

      // 6. Burst Particles
      for (let i = burstsRef.current.length - 1; i >= 0; i--) {
        const b = burstsRef.current[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.alpha -= dt * 1.8;
        if (b.alpha <= 0) {
          burstsRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.alpha);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Live 50.00 Hz Oscilloscope Mini-Monitor in Top-Left of Canvas
      if (!compact) {
        const oscX = 12;
        const oscY = 12;
        const oscW = 180;
        const oscH = 48;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(oscX, oscY, oscW, oscH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(
          `50Hz WAVE · STATE ${regState > 0 ? '+' : ''}${regState} · ${imbPrice} €/MWh`,
          oscX + 8,
          oscY + 13
        );

        ctx.beginPath();
        const freqDeviation = Math.abs(50.0 - freq);
        const amp = Math.min(12, 4 + freqDeviation * 35);
        for (let sx = 0; sx < oscW - 16; sx += 2) {
          const wx = oscX + 8 + sx;
          const wy =
            oscY +
            32 +
            Math.sin(sx * 0.14 + wavePhase) *
              amp *
              (regState === 2 ? Math.cos(sx * 0.05 - wavePhase) : 1);
          if (sx === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.strokeStyle =
          freqDeviation > 0.15
            ? '#EF4444'
            : regState === 2
            ? '#F59E0B'
            : '#10B981';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.restore();
      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
    };
  }, [compact]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const w = rect.width;
    const h = rect.height;

    const entries = Object.entries(NODE_POSITIONS) as [
      GridNodeId,
      (typeof NODE_POSITIONS)[GridNodeId]
    ][];
    for (const [nodeId, pos] of entries) {
      const nx = pos.nx * w;
      const ny = pos.ny * h;
      if (Math.abs(clickX - nx) <= 88 && Math.abs(clickY - ny) <= 36) {
        onSelectNode(nodeId);
        break;
      }
    }
  };

  return (
    <div className="relative w-full h-full min-h-[220px] select-none overflow-hidden rounded-lg border border-slate-800 bg-[#0B0F17]">
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="w-full h-full block cursor-pointer"
      />
      <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>Click any Dutch DSO node (N1–N4) to inspect load & GOPACS orders</span>
        <span>Thermal Limit: 100% · Trip Threshold: 125%</span>
      </div>
    </div>
  );
};
