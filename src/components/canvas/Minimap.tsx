'use client';
import { Screen, Connection } from '@/types';

interface Props {
  screens: Screen[];
  connections: Connection[];
  transform: { x: number; y: number; scale: number };
}

function cardSize(sc: Screen): { W: number; H: number } {
  const vw = sc.viewportWidth  || 1440;
  const vh = sc.viewportHeight || 900;
  const chromeH = Math.round(Math.min(Math.max(vw * 0.022, 24), 40));
  return { W: vw, H: vh + chromeH };
}

export default function Minimap({ screens, connections, transform }: Props) {
  const MM_W = 160, MM_H = 100;
  if (!screens.length) return null;

  const xs = screens.map(s => s.x); const ys = screens.map(s => s.y);
  const minX = Math.min(...xs) - 40; const minY = Math.min(...ys) - 40;
  const maxX = Math.max(...xs) + 300; const maxY = Math.max(...ys) + 220;
  const rangeX = maxX - minX || 1; const rangeY = maxY - minY || 1;
  const scaleX = MM_W / rangeX; const scaleY = MM_H / rangeY;
  const s = Math.min(scaleX, scaleY) * 0.9;

  const toMM = (x: number, y: number) => ({
    x: (x - minX) * s + (MM_W - rangeX * s) / 2,
    y: (y - minY) * s + (MM_H - rangeY * s) / 2,
  });

  return (
    <div className="absolute bottom-3 right-3 bg-[#111]/90 backdrop-blur border border-[#2a2a2a] rounded-lg overflow-hidden"
      style={{ width: MM_W + 16, height: MM_H + 16 }}>
      <svg width={MM_W} height={MM_H} style={{ margin: 8 }}>
        {connections.map((conn) => {
          const f = screens.find(sc => sc.id === conn.source);
          const t = screens.find(sc => sc.id === conn.target);
          if (!f || !t) return null;
          const { W: fW, H: fH } = cardSize(f);
          const { W: tW, H: tH } = cardSize(t);
          const fp = toMM(f.x + fW / 2, f.y + fH / 2);
          const tp = toMM(t.x + tW / 2, t.y + tH / 2);
          return <line key={conn.id} x1={fp.x} y1={fp.y} x2={tp.x} y2={tp.y} stroke="#f97316" strokeWidth={0.8} opacity={0.5} />;
        })}
        {screens.map((sc) => {
          const p = toMM(sc.x, sc.y);
          const { W, H } = cardSize(sc);
          return (
            <rect key={sc.id} x={p.x} y={p.y} width={W * s} height={H * s}
              rx={2} fill="#1a1a1a" stroke="#333" strokeWidth={0.5} />
          );
        })}
      </svg>
    </div>
  );
}
