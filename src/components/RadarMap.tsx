import type { MouseEvent } from 'react';
import type { EntityInfo, MinimapBlip } from '../game/types';

// Exact city block centers from src/game/city.ts
const BLOCK_CENTERS = [-105, -63, -21, 21, 63, 105];
const BLOCK_HALF = 14;
const WORLD_SPAN = 142;

interface RadarMapProps {
  heroX: number;
  heroZ: number;
  heroYaw: number;
  blips: MinimapBlip[];
  selectedEntity: EntityInfo | null;
  expanded: boolean;
  onToggleExpand: () => void;
  onTeleport: (worldX: number, worldZ: number) => void;
  onSelectEntityById: (id: string) => void;
}

export function RadarMap({
  heroX,
  heroZ,
  heroYaw,
  blips,
  selectedEntity,
  expanded,
  onToggleExpand,
  onTeleport,
  onSelectEntityById,
}: RadarMapProps) {
  // Compact top-right radar view (shows 140x140m radius around hero)
  if (!expanded) {
    const radarRange = 68;
    const size = 128;
    const toRadar = (wx: number, wz: number) => {
      const dx = wx - heroX;
      const dz = wz - heroZ;
      return {
        x: size * 0.5 + (dx / radarRange) * (size * 0.48),
        y: size * 0.5 + (dz / radarRange) * (size * 0.48),
      };
    };

    const headingDeg = (-heroYaw * 180) / Math.PI;

    return (
      <button
        type="button"
        onClick={onToggleExpand}
        className="pointer-events-auto group relative flex flex-col items-center cursor-pointer focus:outline-none"
        title="Klik untuk buka Peta Kota penuh"
      >
        <div
          className="relative rounded-full overflow-hidden border-2 border-[#3f5880] group-hover:border-[#52c4ff] bg-[#070d18]/90 shadow-lg transition-colors"
          style={{ width: size, height: size }}
        >
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            {/* Subtle radar rings */}
            <circle cx={size / 2} cy={size / 2} r={size * 0.24} fill="none" stroke="#1e3150" strokeWidth="1" />
            <circle cx={size / 2} cy={size / 2} r={size * 0.44} fill="none" stroke="#1e3150" strokeWidth="1" />
            <line x1={size / 2} y1="0" x2={size / 2} y2={size} stroke="#1a2a44" strokeWidth="1" />
            <line x1="0" y1={size / 2} x2={size} y2={size / 2} stroke="#1a2a44" strokeWidth="1" />

            {/* Nearby city blocks */}
            {BLOCK_CENTERS.map((bx) =>
              BLOCK_CENTERS.map((bz) => {
                const topLeft = toRadar(bx - BLOCK_HALF, bz - BLOCK_HALF);
                const bottomRight = toRadar(bx + BLOCK_HALF, bz + BLOCK_HALF);
                const w = bottomRight.x - topLeft.x;
                const h = bottomRight.y - topLeft.y;
                if (bottomRight.x < 0 || topLeft.x > size || bottomRight.y < 0 || topLeft.y > size) {
                  return null;
                }
                const isPark = bx === -21 && bz === -63;
                return (
                  <rect
                    key={`${bx}_${bz}`}
                    x={topLeft.x}
                    y={topLeft.y}
                    width={w}
                    height={h}
                    rx={2}
                    fill={isPark ? '#1f4d32' : '#1b273b'}
                    stroke={isPark ? '#2d7a4d' : '#2f4363'}
                    strokeWidth="0.7"
                  />
                );
              })
            )}

            {/* Live entity blips */}
            {blips.map((b) => {
              const pt = toRadar(b.x, b.z);
              const dist = Math.hypot(pt.x - size / 2, pt.y - size / 2);
              if (dist > size * 0.46) return null;
              const isSelected = selectedEntity?.id === b.id;
              if (b.kind === 'enemy') {
                return (
                  <g key={b.id}>
                    {isSelected && <circle cx={pt.x} cy={pt.y} r={5.5} fill="none" stroke="#fff" strokeWidth="1.2" />}
                    <circle cx={pt.x} cy={pt.y} r={3.1} fill="#ff3b47" />
                  </g>
                );
              }
              if (b.kind === 'car') {
                return <rect key={b.id} x={pt.x - 1.8} y={pt.y - 1.8} width={3.6} height={3.6} fill="#fbbf24" rx={0.8} />;
              }
              return <circle key={b.id} cx={pt.x} cy={pt.y} r={2.2} fill="#38bdf8" />;
            })}

            {/* Hero arrow at center */}
            <g transform={`translate(${size / 2}, ${size / 2}) rotate(${headingDeg})`}>
              <polygon points="0,-6 4.5,5 0,2.5 -4.5,5" fill="#ffffff" stroke="#c91926" strokeWidth="1" />
            </g>
          </svg>

          <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-bold text-[#9bb3d6] leading-none">
            U
          </span>
        </div>

        <div className="mt-1 px-2 py-0.5 rounded bg-[#0c1422]/90 border border-[#324769] text-[10px] font-bold tracking-[0.12em] text-[#dce7f8] group-hover:text-white group-hover:border-[#52c4ff]">
          MAP &bull; RADAR
        </div>
      </button>
    );
  }

  // Expanded interactive full city map overlay
  const mapSize = 360;
  const toMap = (wx: number, wz: number) => ({
    x: ((wx + WORLD_SPAN) / (WORLD_SPAN * 2)) * mapSize,
    y: ((wz + WORLD_SPAN) / (WORLD_SPAN * 2)) * mapSize,
  });

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const worldX = rx * (WORLD_SPAN * 2) - WORLD_SPAN;
    const worldZ = ry * (WORLD_SPAN * 2) - WORLD_SPAN;
    onTeleport(worldX, worldZ);
  };

  const heroPt = toMap(heroX, heroZ);
  const headingDeg = (-heroYaw * 180) / Math.PI;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#03060d]/80 px-4">
      <div className="w-full max-w-[440px] rounded-lg border border-[#3d557a] bg-[#0a1220] shadow-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-extrabold tracking-[0.12em] text-white">
              PETA &amp; RADAR KOTA
            </h2>
            <p className="text-[11px] text-[#9eb4d4]">
              Klik jalan untuk pindah cepat &bull; Klik titik untuk lihat info
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleExpand}
            className="w-8 h-8 rounded bg-[#182438] hover:bg-[#c91926] border border-[#3d557a] text-white font-bold cursor-pointer"
          >
            &times;
          </button>
        </div>

        <div className="relative rounded border border-[#2d4263] bg-[#161c26] overflow-hidden flex items-center justify-center">
          <svg
            viewBox={`0 0 ${mapSize} ${mapSize}`}
            className="w-full aspect-square cursor-crosshair"
            onClick={handleSvgClick}
          >
            {/* Grid background roads */}
            <rect width={mapSize} height={mapSize} fill="#1f2530" />

            {/* City blocks */}
            {BLOCK_CENTERS.map((bx) =>
              BLOCK_CENTERS.map((bz) => {
                const tl = toMap(bx - BLOCK_HALF, bz - BLOCK_HALF);
                const br = toMap(bx + BLOCK_HALF, bz + BLOCK_HALF);
                const isPark = bx === -21 && bz === -63;
                return (
                  <g key={`${bx}_${bz}`}>
                    <rect
                      x={tl.x}
                      y={tl.y}
                      width={br.x - tl.x}
                      height={br.y - tl.y}
                      rx={3}
                      fill={isPark ? '#215437' : '#2a3548'}
                      stroke={isPark ? '#348758' : '#3d4f6b'}
                      strokeWidth="1"
                    />
                    {isPark && (
                      <text
                        x={(tl.x + br.x) / 2}
                        y={(tl.y + br.y) / 2 + 3}
                        textAnchor="middle"
                        fill="#b8f2cf"
                        fontSize="7"
                        fontWeight="bold"
                      >
                        TAMAN
                      </text>
                    )}
                  </g>
                );
              })
            )}

            {/* Central plaza label */}
            <text
              x={mapSize / 2}
              y={mapSize / 2 + 3}
              textAnchor="middle"
              fill="#6e82a3"
              fontSize="7"
              fontWeight="bold"
            >
              PUSAT
            </text>

            {/* Entity blips */}
            {blips.map((b) => {
              const pt = toMap(b.x, b.z);
              const isSelected = selectedEntity?.id === b.id;
              return (
                <g
                  key={b.id}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onSelectEntityById(b.id);
                  }}
                  className="cursor-pointer"
                >
                  {isSelected && (
                    <circle cx={pt.x} cy={pt.y} r={8.5} fill="none" stroke="#ffffff" strokeWidth="1.5" />
                  )}
                  {b.kind === 'enemy' ? (
                    <circle cx={pt.x} cy={pt.y} r={4.6} fill="#ff3b47" stroke="#22090d" strokeWidth="1" />
                  ) : b.kind === 'car' ? (
                    <rect x={pt.x - 2.6} y={pt.y - 2.6} width={5.2} height={5.2} rx={1} fill="#fbbf24" />
                  ) : (
                    <circle cx={pt.x} cy={pt.y} r={3.4} fill="#38bdf8" />
                  )}
                </g>
              );
            })}

            {/* Hero marker */}
            <g transform={`translate(${heroPt.x}, ${heroPt.y}) rotate(${headingDeg})`}>
              <circle r={8} fill="#c91926" fillOpacity="0.25" />
              <polygon points="0,-7 5.5,6 0,2.8 -5.5,6" fill="#ffffff" stroke="#c91926" strokeWidth="1.3" />
            </g>
          </svg>
        </div>

        {/* Legend & coordinates */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#c7d5eb]">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ff3b47] inline-block" /> Musuh
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8] inline-block" /> Warga
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#fbbf24] inline-block" /> Mobil
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#215437] border border-[#348758] inline-block" /> Taman
            </span>
          </div>
          <span className="font-mono text-[#8ea5c7]">
            X:{Math.round(heroX)} Z:{Math.round(heroZ)}
          </span>
        </div>
      </div>
    </div>
  );
}
