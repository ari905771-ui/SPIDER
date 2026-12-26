import { useEffect, useRef, useState } from 'react';
import { SpiderAloneEngine } from './game/engine';
import { SpiderLogo } from './components/SpiderLogo';
import { RadarMap } from './components/RadarMap';
import { WEATHER_ORDER, WEATHER_PRESETS } from './game/weather';
import { POSE_CYCLE_ORDER } from './game/poses';
import type { ExportTarget, GameScreen, HeroSuitId, HudState, PosePresetId, WeatherMode } from './game/types';

const INITIAL_HUD: HudState = {
  isSwinging: false,
  canSwing: false,
  joystickX: 0,
  joystickY: 0,
  joystickActive: false,
  joystickOriginX: 100,
  joystickOriginY: 0,
  speed: 0,
  altitude: 0,
  hp: 100,
  maxHp: 100,
  energy: 100,
  maxEnergy: 100,
  combo: 0,
  score: 0,
  koCount: 0,
  enemiesActive: 8,
  npcCount: 22,
  carCount: 10,
  muted: false,
  audioUnlocked: false,
  sprintActive: false,
  dashCooldown: 0,
  dashMaxCooldown: 2.6,
  slamCooldown: 0,
  slamMaxCooldown: 4.5,
  hitFlash: 0,
  selectedEntity: null,
  minimapBlips: [],
  heroX: 0,
  heroZ: 8,
  heroYaw: 0,
  floatingTexts: [],
  threatMarkers: [],
  wallClimbing: false,
  isFlipping: false,
  poseOverride: 'auto',
  activePoseLabel: 'IDLE',
  suitId: 'venom',
  swingSide: 0,
  weather: 'daylight',
};

export function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpiderAloneEngine | null>(null);
  const [screen, setScreen] = useState<GameScreen>('loading');
  const [loadProgress, setLoadProgress] = useState(0);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [poseBarOpen, setPoseBarOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);

  useEffect(() => {
    if (!canvasMountRef.current) return;
    const engine = new SpiderAloneEngine(canvasMountRef.current, (nextHud) => {
      setHud(nextHud);
    });
    engineRef.current = engine;

    // Best-effort unlock audio on very first pointer/key interaction anywhere
    const handleFirstGesture = () => {
      engine.unlockAudio();
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Loading screen animation with progress chimes
  useEffect(() => {
    if (screen !== 'loading') return;
    const start = performance.now();
    let rafId = 0;
    let lastMilestone = 0;

    const step = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / 1600) * 100);
      setLoadProgress(pct);

      const milestone = Math.floor(pct / 25);
      if (milestone > lastMilestone) {
        lastMilestone = milestone;
        engineRef.current?.audio.playLoadChime(pct / 100);
      }

      if (elapsed < 1700) {
        rafId = requestAnimationFrame(step);
      } else {
        engineRef.current?.setAudioMode('menu');
        setScreen('menu');
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [screen]);

  const handlePlay = () => {
    engineRef.current?.startGame();
    setMapExpanded(false);
    setExportOpen(false);
    setScreen('playing');
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const handleExport = async (target: ExportTarget) => {
    if (!engineRef.current || exportBusy) return;
    setExportBusy(true);
    setExportStatus('Menyiapkan file .GLB untuk Blender...');
    try {
      const file = await engineRef.current.exportGlb(target);
      setExportStatus(`Berhasil diunduh: ${file}`);
    } catch {
      setExportStatus('Gagal mengekspor .GLB. Coba lagi.');
    } finally {
      setExportBusy(false);
    }
  };

  const dashPct = hud.dashCooldown > 0 ? Math.min(100, (hud.dashCooldown / hud.dashMaxCooldown) * 100) : 0;
  const slamPct = hud.slamCooldown > 0 ? Math.min(100, (hud.slamCooldown / hud.slamMaxCooldown) * 100) : 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#03060b] text-white">
      {/* Isolated WebGL viewport */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle damage flash overlay */}
      {hud.hitFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-20 border-[6px] border-[#ff3b47]"
          style={{
            backgroundColor: `rgba(255, 35, 50, ${hud.hitFlash * 0.22})`,
            opacity: Math.min(1, hud.hitFlash),
          }}
        />
      )}

      {/* LOADING SCREEN */}
      {screen === 'loading' && (
        <div
          onClick={() => engineRef.current?.unlockAudio('loading')}
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#03060b] px-6 cursor-pointer"
        >
          <SpiderLogo size={120} className="mb-5 drop-shadow-[0_0_24px_rgba(201,25,38,0.45)]" />
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-[0.14em] text-[#f5f7ff] text-center mb-4">
            SPIDER&apos;ALONE
          </h1>
          <p className="text-xs sm:text-sm tracking-[0.2em] text-[#b4c4dc] mb-5">
            MENYIAPKAN KOTA, NPC &amp; AUDIO...
          </p>
          <div className="w-full max-w-md h-3.5 rounded-sm bg-[#101828] border border-[#24344e] overflow-hidden">
            <div
              className="h-full bg-[#c91926] transition-[width] duration-75"
              style={{ width: `${loadProgress}%` }}
            />
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!hud.audioUnlocked) {
                engineRef.current?.unlockAudio('loading');
              } else {
                handleToggleMute();
              }
            }}
            className="mt-6 px-4 py-1.5 rounded-full bg-[#111c30] hover:bg-[#1b2d4d] border border-[#324970] text-xs font-semibold tracking-wider text-[#d9e5f7] cursor-pointer"
          >
            {hud.audioUnlocked && !hud.muted ? 'SUARA AKTIF' : 'KLIK UNTUK AKTIFKAN SUARA'}
          </button>

          <p className="absolute bottom-7 text-[11px] tracking-[0.2em] text-[#73849e]">
            WEB &bull; THREE.JS &bull; BLENDER .GLB READY
          </p>
        </div>
      )}

      {/* MAIN MENU */}
      {screen === 'menu' && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#05080f]/80 px-6">
          <div className="absolute top-0 left-0 right-0 h-[5px] bg-[#bf141f]" />

          <SpiderLogo size={118} className="mb-4 drop-shadow-[0_0_24px_rgba(201,25,38,0.45)]" />
          <h1 className="animate-title-pulse text-5xl sm:text-7xl font-extrabold tracking-[0.14em] text-[#f5f7ff] text-center mb-3">
            SPIDER&apos;ALONE
          </h1>
          <p className="text-xs sm:text-sm tracking-[0.2em] text-[#adc2e0] text-center mb-8">
            KOTA TERBUKA &nbsp;&bull;&nbsp; WEB SWING &nbsp;&bull;&nbsp; NPC &amp; AKSI
          </p>

          <div className="flex flex-col items-center gap-3 w-full max-w-[280px]">
            <button
              type="button"
              onClick={handlePlay}
              className="w-full h-[64px] bg-[#c91926] hover:bg-[#e02432] active:scale-[0.98] border border-[#ff7079] text-[#ffffff] text-[22px] font-extrabold tracking-[0.16em] rounded transition-colors cursor-pointer"
            >
              PLAY
            </button>

            <div className="flex items-center gap-2.5 w-full">
              <button
                type="button"
                onClick={handleToggleMute}
                className="flex-1 h-[42px] rounded bg-[#141f33] hover:bg-[#1e2f4c] border border-[#3a5075] text-xs font-bold tracking-wider text-[#dce7f7] cursor-pointer"
              >
                {hud.muted ? 'SUARA: MATI' : 'SUARA: ON'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportStatus(null);
                  setExportOpen(true);
                }}
                className="flex-1 h-[42px] rounded bg-[#141f33] hover:bg-[#1e2f4c] border border-[#3a5075] text-xs font-bold tracking-wider text-[#7fd2ff] cursor-pointer"
              >
                EXPORT .GLB
              </button>
            </div>

            {/* Weather preview pills right on the main menu */}
            <div className="grid grid-cols-5 gap-1 w-full pt-1">
              {WEATHER_ORDER.map((mode: WeatherMode) => {
                const active = hud.weather === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => engineRef.current?.setWeather(mode)}
                    className={`py-1.5 rounded border text-[10px] font-bold tracking-wide cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#c91926] border-[#ff7079] text-white'
                        : 'bg-[#10192b]/90 hover:bg-[#1c2b47] border-[#32476b] text-[#b8cae6]'
                    }`}
                  >
                    {WEATHER_PRESETS[mode].label}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-6 text-[12px] text-[#a6b8d1] text-center">
            Klik NPC / Musuh untuk info &bull; Klik Peta/Radar untuk pindah cepat
          </p>

          <p className="absolute bottom-5 text-[11px] tracking-[0.16em] text-[#7385a3]">
            SPIDER&apos;ALONE &nbsp;&bull;&nbsp; BUILD 0.2.0 &bull; BLENDER GLTF 2.0
          </p>
        </div>
      )}

      {/* PLAYING HUD */}
      {screen === 'playing' && (
        <div className="absolute inset-0 z-10 pointer-events-none">
          {/* Iconic Red Triangle Enemy/Threat Distance Markers (▲ 45 m) */}
          {hud.threatMarkers.map((tm) => (
            <button
              key={tm.id}
              type="button"
              onClick={() => engineRef.current?.selectEntityById(tm.id)}
              className="pointer-events-auto absolute flex flex-col items-center -translate-x-1/2 -translate-y-full cursor-pointer"
              style={{ left: `${tm.x}px`, top: `${tm.y}px` }}
              title={tm.name}
            >
              <svg width="26" height="23" viewBox="0 0 26 23" className="drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]">
                <polygon points="13,1.5 24.5,21.5 1.5,21.5" fill="#e02432" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
                <text x="13" y="18.2" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="900">!</text>
              </svg>
              <span className="mt-0.5 px-1.5 py-0.2 rounded bg-[#09111f]/80 text-[10px] font-extrabold text-white drop-shadow">
                {tm.distance} m
              </span>
            </button>
          ))}

          {/* Floating 3D-projected damage numbers */}
          {hud.floatingTexts.map((ft) => (
            <div
              key={ft.id}
              className="absolute font-extrabold text-lg sm:text-xl tracking-wide -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]"
              style={{
                left: `${ft.x}px`,
                top: `${ft.y}px`,
                color: ft.color,
                opacity: ft.alpha,
              }}
            >
              {ft.text}
            </div>
          ))}

          {/* Top-Left: Mini Logo + HP + Web Energy + Score/KO/Combo */}
          <div className="absolute top-3 left-3 flex items-start gap-2.5">
            <SpiderLogo size={42} className="shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1 min-w-[165px] sm:min-w-[205px]">
              {/* HP Bar */}
              <div className="h-3.5 rounded-sm bg-[#0b1220]/90 border border-[#394d6e] overflow-hidden relative">
                <div
                  className="h-full bg-[#e02432] transition-[width] duration-100"
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold tracking-wider text-white">
                  HP {hud.hp}/{hud.maxHp}
                </span>
              </div>

              {/* Energy / Power Bar */}
              <div className="h-2.5 rounded-sm bg-[#0b1220]/90 border border-[#2f4b6e] overflow-hidden relative">
                <div
                  className="h-full bg-[#38bdf8] transition-[width] duration-100"
                  style={{ width: `${(hud.energy / hud.maxEnergy) * 100}%` }}
                />
              </div>

              {/* Compact Stats Strip */}
              <div className="flex items-center gap-2 text-[11px] font-bold text-[#e6eefc] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                <span>SKOR {hud.score}</span>
                <span className="text-[#ff6b76]">KO {hud.koCount}</span>
                <span className="text-[#8ea6cc]">{hud.speed} km/j</span>
              </div>

              {hud.combo >= 2 && (
                <div className="text-[13px] font-extrabold text-[#ffd866] tracking-wider drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]">
                  {hud.combo}x COMBO!
                </div>
              )}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex w-fit px-1.5 py-0.5 rounded bg-[#0c1a30]/88 border border-[#3a5580] text-[9px] font-extrabold tracking-widest text-[#dce9fc]">
                  RIG: {hud.activePoseLabel}
                </span>
                {hud.swingSide !== 0 && (
                  <span className="inline-flex w-fit px-1.5 py-0.5 rounded bg-[#0e1524]/92 border border-[#eef6ff] text-[9px] font-extrabold tracking-widest text-white">
                    JARING: {hud.swingSide < 0 ? 'KIRI' : 'KANAN'}
                  </span>
                )}
                {(hud.wallClimbing || hud.isFlipping) && (
                  <span className="inline-flex w-fit px-1.5 py-0.5 rounded bg-[#0c1a30]/90 border border-[#52c4ff] text-[9px] font-extrabold tracking-widest text-[#7fd2ff]">
                    {hud.wallClimbing ? 'WALL RUN' : 'AIR FLIP'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Top-Center: Click-to-inspect entity info badge OR subtle click hint */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 hidden sm:flex flex-col items-center">
            {hud.selectedEntity ? (
              <div className="pointer-events-auto min-w-[230px] rounded-md border border-[#3f5982] bg-[#09111f]/92 px-3.5 py-2 shadow-xl">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-white tracking-wide">
                      {hud.selectedEntity.name}
                    </div>
                    <div
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        hud.selectedEntity.kind === 'enemy'
                          ? 'text-[#ff616d]'
                          : hud.selectedEntity.kind === 'car'
                            ? 'text-[#fbbf24]'
                            : 'text-[#52c4ff]'
                      }`}
                    >
                      {hud.selectedEntity.role} &bull; {hud.selectedEntity.distance}m
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.selectEntityById(null)}
                    className="w-6 h-6 rounded bg-[#1a273d] hover:bg-[#c91926] text-xs font-bold text-white cursor-pointer"
                  >
                    &times;
                  </button>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#c7d6ed]">
                  <span>Status: {hud.selectedEntity.status}</span>
                  <span>HP {hud.selectedEntity.hp}/{hud.selectedEntity.maxHp}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-sm bg-[#162236] overflow-hidden">
                  <div
                    className={`h-full ${
                      hud.selectedEntity.kind === 'enemy' ? 'bg-[#ff3b47]' : hud.selectedEntity.kind === 'car' ? 'bg-[#fbbf24]' : 'bg-[#38bdf8]'
                    }`}
                    style={{ width: `${(hud.selectedEntity.hp / hud.selectedEntity.maxHp) * 100}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="px-3 py-1 rounded-full bg-[#09111f]/75 border border-[#2c3f5e] text-[11px] font-medium text-[#cfe0f8]">
                Klik NPC / Musuh / Mobil untuk info &bull; Klik Radar untuk Peta
              </div>
            )}
          </div>

          {/* Mobile Inspect Card (if selected on narrow screens) */}
          {hud.selectedEntity && (
            <div className="pointer-events-auto sm:hidden absolute top-[84px] left-3 right-[148px] rounded border border-[#3f5982] bg-[#09111f]/92 px-2.5 py-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-white truncate">{hud.selectedEntity.name}</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.selectEntityById(null)}
                  className="text-xs font-bold text-[#a3b8d9] px-1 cursor-pointer"
                >
                  &times;
                </button>
              </div>
              <div className="text-[9px] text-[#9eb4d6]">
                {hud.selectedEntity.role} &bull; {hud.selectedEntity.status} &bull; {hud.selectedEntity.distance}m
              </div>
            </div>
          )}

          {/* Top-Right: Live Radar / Map + Quick Buttons */}
          <div className="absolute top-3 right-3 flex flex-col items-end gap-2">
            <RadarMap
              heroX={hud.heroX}
              heroZ={hud.heroZ}
              heroYaw={hud.heroYaw}
              blips={hud.minimapBlips}
              selectedEntity={hud.selectedEntity}
              expanded={mapExpanded}
              onToggleExpand={() => setMapExpanded((v) => !v)}
              onTeleport={(x, z) => {
                engineRef.current?.teleportTo(x, z);
                setMapExpanded(false);
              }}
              onSelectEntityById={(id) => {
                engineRef.current?.selectEntityById(id);
              }}
            />

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleMute}
                className="px-2 py-1 rounded bg-[#0c1422]/90 hover:bg-[#1a2942] border border-[#354b70] text-[10px] font-bold text-[#dce7f8] cursor-pointer"
                title="Matikan/Nyalakan Suara"
              >
                {hud.muted ? 'MUTE' : 'SFX'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportStatus(null);
                  setExportOpen(true);
                }}
                className="px-2 py-1 rounded bg-[#0c1422]/90 hover:bg-[#1a2942] border border-[#354b70] text-[10px] font-bold text-[#7fd2ff] cursor-pointer"
                title="Export model 3D ke Blender (.glb)"
              >
                .GLB
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToMenu();
                  setScreen('menu');
                }}
                className="px-2 py-1 rounded bg-[#0c1422]/90 hover:bg-[#c91926] border border-[#354b70] text-[10px] font-bold text-white cursor-pointer"
                title="Kembali ke Menu"
              >
                MENU
              </button>
            </div>

            {/* Compact Dynamic Weather Switcher (V shortcut) */}
            <div className="pointer-events-auto flex items-center gap-1 rounded bg-[#0a1220]/88 border border-[#2f4569] p-0.5">
              {WEATHER_ORDER.map((mode: WeatherMode) => {
                const active = hud.weather === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => engineRef.current?.setWeather(mode)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#c91926] text-white'
                        : 'text-[#a8bede] hover:text-white hover:bg-[#1a2942]'
                    }`}
                    title={`Ganti cuaca: ${WEATHER_PRESETS[mode].label} (tombol V)`}
                  >
                    {WEATHER_PRESETS[mode].label}
                  </button>
                );
              })}
            </div>

            {/* Suit Switcher: Black Venom Symbiote default (B shortcut) */}
            <div className="pointer-events-auto flex items-center gap-1 rounded bg-[#0a1220]/88 border border-[#2f4569] p-0.5">
              {(
                [
                  { id: 'venom', label: 'VENOM' },
                  { id: 'stealth', label: 'HITAM' },
                  { id: 'classic', label: 'KLASIK' },
                ] as { id: HeroSuitId; label: string }[]
              ).map((s) => {
                const active = hud.suitId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => engineRef.current?.setSuit(s.id)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider cursor-pointer transition-colors ${
                      active
                        ? s.id === 'classic'
                          ? 'bg-[#c91926] text-white'
                          : 'bg-[#f1f6ff] text-[#0b0e15]'
                        : 'text-[#a8bede] hover:text-white hover:bg-[#1a2942]'
                    }`}
                    title={`Ganti kostum: ${s.label} (tombol B)`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            {/* Collapsible Aerial Rig / Pose Preset Mixer (P shortcut) */}
            <button
              type="button"
              onClick={() => setPoseBarOpen((v) => !v)}
              className={`pointer-events-auto px-2 py-0.5 rounded border text-[9px] font-extrabold tracking-wider cursor-pointer ${
                poseBarOpen || hud.poseOverride !== 'auto'
                  ? 'bg-[#1a3a6b] border-[#52c4ff] text-white'
                  : 'bg-[#0a1220]/88 border-[#2f4569] text-[#a8bede] hover:text-white'
              }`}
              title="Buka preset pose rig di udara (tombol P)"
            >
              {poseBarOpen ? 'TUTUP RIG POSE' : `POSE: ${hud.poseOverride.toUpperCase()}`}
            </button>

            {poseBarOpen && (
              <div className="pointer-events-auto grid grid-cols-3 gap-1 rounded bg-[#0a1220]/92 border border-[#3a5580] p-1">
                {POSE_CYCLE_ORDER.map((p: { id: PosePresetId; label: string }) => {
                  const active = hud.poseOverride === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => engineRef.current?.setPoseOverride(p.id)}
                      className={`px-2 py-1 rounded text-[9px] font-extrabold tracking-wide cursor-pointer ${
                        active
                          ? 'bg-[#52c4ff] text-[#09111f]'
                          : 'bg-[#132036] hover:bg-[#1f3457] text-[#cfe0f8]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Center aiming reticle */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
            <div
              className={`w-3 h-3 rounded-full border-2 ${
                hud.isSwinging
                  ? 'border-[#ff4f5a] bg-[#ff4f5a]/50'
                  : hud.canSwing
                    ? 'border-[#52c4ff] bg-[#52c4ff]/30'
                    : 'border-white/45'
              }`}
            />
          </div>

          {/* Bottom-left virtual joystick visual */}
          <div
            className="absolute w-[124px] h-[124px] rounded-full border border-white/25 bg-[#0a101c]/40 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: hud.joystickActive ? `${hud.joystickOriginX}px` : '94px',
              top: hud.joystickActive ? `${hud.joystickOriginY}px` : 'calc(100% - 96px)',
            }}
          >
            <div
              className="absolute top-1/2 left-1/2 w-[50px] h-[50px] rounded-full bg-[#e6edf8]/55 border border-white/75"
              style={{
                transform: `translate(calc(-50% + ${hud.joystickX * 42}px), calc(-50% + ${hud.joystickY * 42}px))`,
              }}
            />
          </div>

          {/* Subtle keyboard legend (desktop only, bottom-center) */}
          <div className="hidden md:flex absolute bottom-3 left-1/2 -translate-x-1/2 items-center gap-2 px-3 py-1 rounded bg-[#09111f]/75 border border-[#2a3c5c] text-[10px] text-[#b8cae6]">
            <span>WASD Gerak</span>
            <span>&bull;</span>
            <span>Drag Putar</span>
            <span>&bull;</span>
            <span>E Swing</span>
            <span>&bull;</span>
            <span>R Naik</span>
            <span>&bull;</span>
            <span>J Tonjok</span>
            <span>&bull;</span>
            <span>1 Serbu</span>
            <span>&bull;</span>
            <span>2 Hempas</span>
            <span>&bull;</span>
            <span>C Lari</span>
            <span>&bull;</span>
            <span>V Cuaca</span>
            <span>&bull;</span>
            <span>P Pose</span>
          </div>

          {/* Bottom-right Android Action & Power Skills Cluster */}
          <div className="pointer-events-auto absolute right-3 bottom-3 flex flex-col items-end gap-2">
            {/* Power Skills Row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleSprint()}
                className={`w-[68px] h-[44px] rounded-full border text-[11px] font-extrabold tracking-wide cursor-pointer ${
                  hud.sprintActive
                    ? 'bg-[#f59e0b]/90 border-[#fde68a] text-[#111520]'
                    : 'bg-[#121c2e]/88 hover:bg-[#1e2e4a] border-[#445c82] text-[#e2ecf9]'
                }`}
              >
                {hud.sprintActive ? 'LARI ON' : 'LARI'}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.skillWebDash()}
                disabled={hud.dashCooldown > 0 || hud.energy < 25}
                className="relative w-[78px] h-[46px] rounded-full border overflow-hidden bg-[#10294a]/92 hover:bg-[#194073] border-[#52c4ff] text-[11px] font-extrabold tracking-wide text-white disabled:opacity-55 cursor-pointer"
              >
                <div
                  className="absolute bottom-0 left-0 right-0 bg-[#050a14]/75"
                  style={{ height: `${dashPct}%` }}
                />
                <span className="relative z-10">
                  {hud.dashCooldown > 0 ? `${hud.dashCooldown.toFixed(1)}s` : 'SERBU'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.skillShockSlam()}
                disabled={hud.slamCooldown > 0 || hud.energy < 35}
                className="relative w-[84px] h-[46px] rounded-full border overflow-hidden bg-[#2b1a4f]/92 hover:bg-[#3f2673] border-[#a78bfa] text-[11px] font-extrabold tracking-wide text-white disabled:opacity-55 cursor-pointer"
              >
                <div
                  className="absolute bottom-0 left-0 right-0 bg-[#050a14]/75"
                  style={{ height: `${slamPct}%` }}
                />
                <span className="relative z-10">
                  {hud.slamCooldown > 0 ? `${hud.slamCooldown.toFixed(1)}s` : 'HEMPAS'}
                </span>
              </button>
            </div>

            {/* Primary Movement & Combat Grid */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.releaseSwing()}
                className="w-[82px] h-[52px] rounded-lg bg-[#141d2c]/88 hover:bg-[#23334d] border border-[#4c6082] text-[13px] font-bold text-white cursor-pointer"
              >
                LEPAS
              </button>
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setReeling(true)}
                onPointerUp={() => engineRef.current?.setReeling(false)}
                onPointerLeave={() => engineRef.current?.setReeling(false)}
                onPointerCancel={() => engineRef.current?.setReeling(false)}
                className="w-[82px] h-[52px] rounded-lg bg-[#141d2c]/88 hover:bg-[#23334d] border border-[#4c6082] text-[13px] font-bold text-white cursor-pointer"
              >
                NAIK
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleSwing()}
                className={`w-[88px] h-[52px] rounded-lg border text-[14px] font-extrabold text-white cursor-pointer ${
                  hud.isSwinging
                    ? 'bg-[#bf141f]/95 hover:bg-[#d8202c] border-[#ff7079]'
                    : hud.canSwing
                      ? 'bg-[#1c3e73]/95 hover:bg-[#255296] border-[#66b8ff]'
                      : 'bg-[#141d2c]/88 hover:bg-[#23334d] border-[#4c6082]'
                }`}
              >
                {hud.isSwinging ? 'PUTUS' : 'SWING'}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.punch()}
                className="col-span-2 h-[54px] rounded-lg bg-[#8f1d28]/90 hover:bg-[#b52230] active:scale-[0.98] border border-[#ff6b76] text-[15px] font-extrabold tracking-wide text-white cursor-pointer"
              >
                TONJOK (COMBO)
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.jump()}
                className="w-[88px] h-[54px] rounded-lg bg-[#182c4a]/92 hover:bg-[#23416e] active:scale-[0.98] border border-[#5d87c4] text-[14px] font-extrabold text-white cursor-pointer"
              >
                LOMPAT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BLENDER MIX STUDIO EXPORT MODAL */}
      {exportOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#03060d]/84 px-4">
          <div className="w-full max-w-md rounded-lg border border-[#3f5982] bg-[#0a1322] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-extrabold tracking-wider text-white">
                BLENDER MIX STUDIO (.GLB + .PY)
              </h2>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="w-7 h-7 rounded bg-[#1a273d] hover:bg-[#c91926] text-white font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>
            <p className="text-[11px] text-[#a5bbd9] mb-3.5 leading-relaxed">
              Unduh paket modular <strong className="text-white">glTF 2.0 (.glb)</strong> agar bisa langsung di-mix di <strong className="text-[#7fd2ff]">Blender 3.6 / 4.x</strong>. Model Hero sudah menyertakan <strong className="text-white">11 Animasi Action</strong> (Idle, Run, Swing, Flip, Wall Run, dll.) siap di-blend di <em>Action / NLA Editor</em>.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => handleExport('hero')}
                className="col-span-2 py-2.5 px-3 rounded bg-[#1c355c] hover:bg-[#274a80] border border-[#5ca8ff] text-xs font-extrabold text-white disabled:opacity-50 cursor-pointer"
              >
                Hero ({hud.suitId.toUpperCase()}) + 11 Animasi Rig (.glb)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => handleExport('city')}
                className="py-2 px-2 rounded bg-[#162742] hover:bg-[#213961] border border-[#426499] text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Map / Kota (.glb)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => handleExport('webs')}
                className="py-2 px-2 rounded bg-[#162742] hover:bg-[#213961] border border-[#426499] text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Rig Jaring (.glb)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => handleExport('npcs')}
                className="py-2 px-2 rounded bg-[#162742] hover:bg-[#213961] border border-[#426499] text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                NPC Warga (.glb)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => handleExport('enemies')}
                className="py-2 px-2 rounded bg-[#162742] hover:bg-[#213961] border border-[#426499] text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Musuh Jalanan (.glb)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => handleExport('cars')}
                className="col-span-2 py-2 px-2 rounded bg-[#162742] hover:bg-[#213961] border border-[#426499] text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Semua Kendaraan &amp; Taksi (.glb)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => handleExport('full')}
                className="col-span-2 py-2.5 px-3 rounded bg-[#c91926] hover:bg-[#de2331] border border-[#ff7079] text-xs font-extrabold text-white disabled:opacity-50 cursor-pointer"
              >
                Full Scene Campuran + 11 Animasi (.glb)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => {
                  const file = engineRef.current?.exportBlenderScript();
                  if (file) setExportStatus(`Script Blender diunduh: ${file} (Run di tab Scripting)`);
                }}
                className="col-span-2 py-2 px-3 rounded bg-[#132c24] hover:bg-[#1b4236] border border-[#36b389] text-[11px] font-bold text-[#7ef2c8] disabled:opacity-50 cursor-pointer"
              >
                Download Script Auto-Setup Blender (.py)
              </button>
            </div>

            {exportStatus && (
              <p className="mt-3 text-[11px] text-center font-semibold text-[#7fd2ff]">
                {exportStatus}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
