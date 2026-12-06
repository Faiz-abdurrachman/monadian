import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  RotateCcw,
  Target,
  Skull,
  Snowflake,
  Zap,
  Trophy,
  Users,
  Gift,
  ShieldCheck,
  ExternalLink,
  Presentation,
  Flame,
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { sounds } from '../engine/audio';
import { CONTRACT_ADDRESSES } from '../abi/config';

const MINI_PALETTE = [
  'bg-gradient-to-b from-[#FF758F] via-[#FF4D6D] to-[#D81B60] shadow-[0_3px_0_#9F1239,0_6px_14px_rgba(255,77,109,0.45)]',
  'bg-gradient-to-b from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] shadow-[0_3px_0_#0369A1,0_6px_14px_rgba(56,189,248,0.45)]',
  'bg-gradient-to-b from-[#FDE047] via-[#F59E0B] to-[#D97706] shadow-[0_3px_0_#92400E,0_6px_14px_rgba(245,158,11,0.45)]',
  'bg-gradient-to-b from-[#5EEAD4] via-[#2DD4BF] to-[#0D9488] shadow-[0_3px_0_#115E59,0_6px_14px_rgba(45,212,191,0.45)]',
  'bg-gradient-to-b from-[#D8B4FE] via-[#A855F7] to-[#7E22CE] shadow-[0_3px_0_#581C87,0_6px_14px_rgba(168,85,247,0.45)]',
];

// Starts one tap away from a Double Blossom Blast at (row=1, col=2) for instant joy!
const createStarterMiniGrid = (): number[][] => [
  [0, 0, 2, 0],
  [1, 3, 0, 4],
  [0, 0, 1, 0],
  [4, 0, 3, 2],
];

/**
 * Interactive Playable 4x4 Mini Candy-Blast Toy directly inside the Landing Bento!
 */
export const InteractiveMiniBlast: React.FC = () => {
  const { language } = useLanguage();
  const [grid, setGrid] = useState<number[][]>(createStarterMiniGrid);
  const [miniScore, setMiniScore] = useState<number>(0);
  const [blasts, setBlasts] = useState<number>(0);
  const [clearingRows, setClearingRows] = useState<number[]>([]);
  const [clearingCols, setClearingCols] = useState<number[]>([]);
  const [toastText, setToastText] = useState<string | null>(null);
  const [colorCursor, setColorCursor] = useState<number>(0);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

  const handleCellTap = (r: number, c: number) => {
    if (clearingRows.length > 0 || clearingCols.length > 0) return;
    if (grid[r][c] !== 0) {
      // Allow playful pop-off when tapping a filled cell
      sounds.playPickup();
      const next = grid.map((row) => [...row]);
      next[r][c] = 0;
      setGrid(next);
      return;
    }

    const colorId = (colorCursor % MINI_PALETTE.length) + 1;
    setColorCursor((prev) => prev + 1);

    const next = grid.map((row) => [...row]);
    next[r][c] = colorId;

    const fullRows: number[] = [];
    const fullCols: number[] = [];
    for (let i = 0; i < 4; i++) {
      if (next[i].every((v) => v > 0)) fullRows.push(i);
      if ([0, 1, 2, 3].every((rowIdx) => next[rowIdx][i] > 0)) fullCols.push(i);
    }

    const totalCleared = fullRows.length + fullCols.length;
    setGrid(next);

    if (totalCleared > 0) {
      sounds.playLineClear(totalCleared);
      setClearingRows(fullRows);
      setClearingCols(fullCols);
      const bonus = totalCleared >= 2 ? 250 : 100;
      setMiniScore((prev) => prev + bonus);
      setBlasts((prev) => prev + totalCleared);
      setToastText(
        totalCleared >= 2
          ? language === 'id'
            ? `DOUBLE BLAST! +${bonus}`
            : `DOUBLE BLAST! +${bonus}`
          : language === 'id'
          ? `GARIS BERSIH! +${bonus}`
          : `LINE CLEAR! +${bonus}`
      );

      clearTimerRef.current = window.setTimeout(() => {
        setGrid((cur) => {
          const cleared = cur.map((row) => [...row]);
          fullRows.forEach((ri) => {
            for (let ci = 0; ci < 4; ci++) cleared[ri][ci] = 0;
          });
          fullCols.forEach((ci) => {
            for (let ri = 0; ri < 4; ri++) cleared[ri][ci] = 0;
          });
          // Keep board inviting with a couple cute starter gems if completely emptied
          const remaining = cleared.flat().filter((v) => v > 0).length;
          if (remaining <= 2) {
            cleared[0][2] = 2;
            cleared[1][0] = 1;
            cleared[1][1] = 3;
            cleared[2][2] = 5;
          }
          return cleared;
        });
        setClearingRows([]);
        setClearingCols([]);
      }, 380);
    } else {
      sounds.playDrop();
      setMiniScore((prev) => prev + 15);
    }
  };

  const handleReset = () => {
    sounds.playPickup();
    setGrid(createStarterMiniGrid());
    setMiniScore(0);
    setBlasts(0);
    setToastText(null);
  };

  const isHintCell = grid[1][2] === 0 && blasts === 0;

  return (
    <div className="clay-card-velvet relative rounded-[32px] p-5 sm:p-6 text-white overflow-hidden h-full flex flex-col justify-between">
      {/* MotionSites-inspired dark neon tile grid backdrop */}
      <div className="absolute inset-0 motion-tile-grid-dark opacity-70 pointer-events-none" aria-hidden="true" />
      <div
        className="absolute -top-16 -right-12 w-56 h-56 rounded-full bg-[#FF3B7F]/30 blur-[70px] pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute -bottom-16 -left-10 w-48 h-48 rounded-full bg-[#38BDF8]/20 blur-[65px] pointer-events-none"
        aria-hidden="true"
      />

      {/* Card Header */}
      <div className="relative z-10 flex items-start justify-between gap-3 mb-4">
        <div className="text-left">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-pink-300/30 text-[10px] font-comfortaa font-extrabold uppercase tracking-wider text-pink-200 mb-1.5">
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>{language === 'id' ? 'COBA LANGSUNG DI SINI' : 'PLAYABLE MINI SANDBOX'}</span>
          </div>
          <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-white leading-tight">
            {language === 'id' ? 'Sentuh Petak & Ledakkan Garis!' : 'Tap Any Socket & Blast Lines!'}
          </h3>
          <p className="text-xs text-pink-100/75 mt-1">
            {language === 'id'
              ? 'Klik petak berkedip untuk langsung rasakan Double Blossom Blast + audio synth.'
              : 'Tap the glowing socket to trigger an instant Double Blossom Blast + synth chime.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center text-pink-200 active:scale-95 transition-all cursor-pointer flex-shrink-0"
          title={language === 'id' ? 'Reset Mini Board' : 'Reset Mini Board'}
          aria-label="Reset Mini Board"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Interactive 4x4 Board + Live Score Readout */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-5 my-auto">
        {/* 4x4 Candy Grid */}
        <div className="relative p-3 rounded-[26px] bg-white/10 backdrop-blur-md border border-pink-300/30 shadow-[0_14px_32px_rgba(0,0,0,0.35)]">
          {/* Laser sweeps */}
          {clearingRows.map((ri) => (
            <div
              key={`r-${ri}`}
              className="absolute left-2 right-2 h-3 rounded-full bg-gradient-to-r from-[#FF4D6D] via-[#FDE047] to-[#38BDF8] pointer-events-none z-20"
              style={{
                top: `${12 + ri * 58 + 20}px`,
                animation: 'laserSweepH 0.38s ease-out forwards',
              }}
            />
          ))}
          {clearingCols.map((ci) => (
            <div
              key={`c-${ci}`}
              className="absolute top-2 bottom-2 w-3 rounded-full bg-gradient-to-b from-[#38BDF8] via-[#FDE047] to-[#FF4D6D] pointer-events-none z-20"
              style={{
                left: `${12 + ci * 58 + 20}px`,
                animation: 'laserSweepV 0.38s ease-out forwards',
              }}
            />
          ))}

          <div className="grid grid-cols-4 gap-2">
            {grid.map((row, r) =>
              row.map((val, c) => {
                const isClearing = clearingRows.includes(r) || clearingCols.includes(c);
                const highlightHint = isHintCell && r === 1 && c === 2;
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    data-mini-blast-cell={`${r}-${c}`}
                    onClick={() => handleCellTap(r, c)}
                    aria-label={`Mini board cell ${r + 1},${c + 1}`}
                    className={`w-[50px] h-[50px] rounded-full transition-all duration-150 relative flex items-center justify-center cursor-pointer active:scale-90 ${
                      val > 0
                        ? MINI_PALETTE[(val - 1) % MINI_PALETTE.length]
                        : highlightHint
                        ? 'bg-pink-400/25 border-2 border-dashed border-amber-300 shadow-[0_0_18px_rgba(253,224,71,0.55)] animate-pulse'
                        : 'bg-white/10 hover:bg-white/20 border border-white/15 shadow-[inset_0_2px_6px_rgba(0,0,0,0.3)]'
                    }`}
                    style={isClearing ? { animation: 'blastShatter 0.38s ease-out forwards' } : undefined}
                  >
                    {val > 0 && (
                      <span className="w-2.5 h-2.5 rounded-full bg-white/85 absolute top-1.5 right-2 pointer-events-none" />
                    )}
                    {highlightHint && (
                      <span className="text-[10px] font-comfortaa font-black text-amber-200 tracking-tight">
                        TAP!
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Floating Blast Toast */}
          {toastText && (
            <div
              key={`${miniScore}-${blasts}`}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF4D6D] via-[#F59E0B] to-[#EC4899] text-white font-comfortaa font-black text-xs whitespace-nowrap shadow-[0_8px_24px_rgba(255,77,109,0.6)] border border-white/50 pointer-events-none z-30 animate-pop-score"
            >
              {toastText}
            </div>
          )}
        </div>

        {/* Right Side Mini Arcade Telemetry */}
        <div className="flex-1 w-full flex flex-col gap-2.5 text-left">
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <span className="text-[10px] font-comfortaa font-bold uppercase tracking-wider text-pink-200/80 block">
              {language === 'id' ? 'Skor Demo Kamu' : 'Your Demo Score'}
            </span>
            <span
              data-mini-blast-score
              className="font-fredoka font-bold text-3xl text-amber-300 leading-none mt-1 block"
            >
              {miniScore.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-white/8 border border-white/12 p-2.5">
              <span className="text-[10px] font-comfortaa font-bold text-pink-200/75 block">
                {language === 'id' ? 'Garis Ledak' : 'Lines Cleared'}
              </span>
              <span className="font-comfortaa font-black text-base text-white">{blasts}x</span>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/12 p-2.5">
              <span className="text-[10px] font-comfortaa font-bold text-pink-200/75 block">
                {language === 'id' ? 'Engine Board' : 'Board Engine'}
              </span>
              <span className="font-mono font-bold text-xs text-cyan-300">uint64 bit</span>
            </div>
          </div>

          <div className="text-[11px] text-pink-100/80 leading-snug">
            {language === 'id'
              ? 'Di Arena asli, seluruh papan 8×8 disimpan dalam 1 slot uint64 (<3,500 gas) di Monad!'
              : 'In real arenas, the full 8×8 grid fits in a single uint64 slot (<3,500 gas) on Monad!'}
          </div>
        </div>
      </div>
    </div>
  );
};

type WeaponDemoKey = 'glitch' | 'toxic' | 'frost';

/**
 * Interactive 3-Weapon Sabotage Lab with MotionSites-style segmented pill selector
 */
export const WeaponShowcaseLab: React.FC = () => {
  const { language } = useLanguage();
  const [activeWeapon, setActiveWeapon] = useState<WeaponDemoKey>('glitch');
  const [pulseKey, setPulseKey] = useState<number>(0);

  const selectWeapon = (key: WeaponDemoKey) => {
    setActiveWeapon(key);
    setPulseKey((k) => k + 1);
    if (key === 'glitch') sounds.playPickup();
    if (key === 'toxic') sounds.playSabotage();
    if (key === 'frost') sounds.playLineClear(2);
  };

  const weaponMeta: Record<
    WeaponDemoKey,
    {
      name: string;
      mana: number;
      accent: string;
      chipBg: string;
      descId: string;
      descEn: string;
      effectTagId: string;
      effectTagEn: string;
      icon: React.ReactNode;
    }
  > = {
    glitch: {
      name: 'Glitch Stone',
      mana: 30,
      accent: 'from-[#38BDF8] to-[#0284C7]',
      chipBg: 'bg-sky-50 border-sky-200 text-sky-800',
      descId: 'Menjatuhkan 1 batu beku permanen langsung ke inbox lawan secara paralel tanpa rebutan state.',
      descEn: 'Drops 1 frozen blocker stone straight into a rival inbox with zero state contention.',
      effectTagId: '+1 Batu Beku On-Chain',
      effectTagEn: '+1 On-Chain Frozen Stone',
      icon: <Target className="w-3.5 h-3.5" />,
    },
    toxic: {
      name: 'Toxic Hand',
      mana: 60,
      accent: 'from-[#E879F9] via-[#D946EF] to-[#E11D48]',
      chipBg: 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-800',
      descId: 'Mengutuk slot tangan lawan menjadi Square 3×3 raksasa (dengan badge TOXIC on-chain).',
      descEn: 'Curses a rival hand slot into a massive 3×3 Square (with live on-chain TOXIC badge).',
      effectTagId: 'Kutukan Slot Square 3×3',
      effectTagEn: '3×3 Square Slot Curse',
      icon: <Skull className="w-3.5 h-3.5" />,
    },
    frost: {
      name: 'Frost Lock',
      mana: 100,
      accent: 'from-[#818CF8] via-[#6366F1] to-[#38BDF8]',
      chipBg: 'bg-indigo-50 border-indigo-200 text-indigo-800',
      descId: 'Membekukan klaster-L 3 petak sekaligus, me-reset kombo, dan memotong Mana lawan -50%.',
      descEn: 'Freezes a 3-tile L-cluster, breaks rival combo streak, and cuts earned Mana by -50%.',
      effectTagId: '3 Petak Beku + Mana -50%',
      effectTagEn: '3 Frozen Tiles + -50% Mana',
      icon: <Snowflake className="w-3.5 h-3.5" />,
    },
  };

  const cur = weaponMeta[activeWeapon];

  // Mini 4x4 rival preview highlighting the exact weapon effect
  const frostCells = new Set(['1-1', '1-2', '2-1']);

  return (
    <div className="clay-card rounded-[32px] p-5 sm:p-6 text-left h-full flex flex-col justify-between relative overflow-hidden">
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-pink-100 text-[#C9184A] text-[10px] font-comfortaa font-extrabold uppercase tracking-wider">
            <Zap className="w-3 h-3" />
            <span>{language === 'id' ? 'ARSENAL SABOTASE PVP' : 'PVP SABOTAGE ARSENAL'}</span>
          </span>
          <span className={`text-[10px] font-comfortaa font-extrabold px-2.5 py-0.5 rounded-full border ${cur.chipBg}`}>
            {cur.mana} MANA
          </span>
        </div>

        <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-[#241022] leading-tight">
          {language === 'id' ? '3 Senjata Asinkron Anti-Macet' : '3 Async Parallel Weapons'}
        </h3>

        {/* MotionSites-inspired Sleek Segmented Pill Switcher */}
        <div
          className="mt-3 p-1 rounded-full bg-[#FFEBF1] border border-[#FBCFE8] grid grid-cols-3 gap-1"
          role="tablist"
          aria-label="Weapon showcase tabs"
        >
          {(['glitch', 'toxic', 'frost'] as WeaponDemoKey[]).map((key) => {
            const active = activeWeapon === key;
            const meta = weaponMeta[key];
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                data-weapon-demo-tab={key}
                onClick={() => selectWeapon(key)}
                className={`py-1.5 px-2 rounded-full font-comfortaa font-extrabold text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  active
                    ? `bg-gradient-to-r ${meta.accent} text-white shadow-sm`
                    : 'text-[#6D4759] hover:text-[#241022]'
                }`}
              >
                {meta.icon}
                <span className="truncate">{key === 'glitch' ? 'Glitch' : key === 'toxic' ? 'Toxic' : 'Frost'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Visual Impact Preview Box */}
      <div
        key={`${activeWeapon}-${pulseKey}`}
        className="my-4 p-3.5 rounded-[24px] bg-gradient-to-br from-[#FFF5F8] to-white border-2 border-[#FFD8E3] flex items-center gap-4 animate-modal-pop"
      >
        {activeWeapon === 'toxic' ? (
          /* Curated Toxic 3x3 Cursed Slot Visual */
          <div className="w-[86px] h-[86px] rounded-[20px] bg-gradient-to-b from-fuchsia-50 via-rose-50 to-purple-100 border-2 border-fuchsia-500 shadow-[0_0_20px_rgba(217,70,239,0.35)] flex flex-col items-center justify-center relative flex-shrink-0">
            <span className="absolute -top-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-fuchsia-600 to-rose-600 text-white text-[8px] font-comfortaa font-black border border-white shadow-xs">
              TOXIC 3×3
            </span>
            <div className="grid grid-cols-3 gap-1 mt-1">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="w-4 h-4 rounded-full bg-gradient-to-b from-fuchsia-400 via-purple-600 to-rose-700 border-b border-purple-900 relative"
                >
                  <span className="w-1 h-1 rounded-full bg-white/80 absolute top-0.5 right-0.5" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Mini 4x4 Rival Grid showing Glitch Stone or Frost L-Cluster */
          <div className="w-[86px] h-[86px] p-2 rounded-[20px] bg-[#FFEBF1] border border-[#FBCFE8] grid grid-cols-4 gap-1 flex-shrink-0">
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3].map((c) => {
                const isGlitchHit = activeWeapon === 'glitch' && r === 1 && c === 2;
                const isFrostHit = activeWeapon === 'frost' && frostCells.has(`${r}-${c}`);
                const isHit = isGlitchHit || isFrostHit;
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`rounded-full flex items-center justify-center ${
                      isHit
                        ? 'bg-gradient-to-br from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] shadow-[0_0_10px_rgba(56,189,248,0.85)]'
                        : 'bg-white/85 border border-pink-200/70'
                    }`}
                  >
                    {isHit && <Snowflake className="w-2.5 h-2.5 text-white" />}
                  </div>
                );
              })
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="font-comfortaa font-black text-sm text-[#241022] flex items-center gap-1.5">
            <span>{cur.name}</span>
          </div>
          <p className="text-[11px] text-[#5F3C4D] leading-snug mt-1">
            {language === 'id' ? cur.descId : cur.descEn}
          </p>
          <span className={`inline-block mt-2 text-[10px] font-comfortaa font-extrabold px-2 py-0.5 rounded-full border ${cur.chipBg}`}>
            {language === 'id' ? cur.effectTagId : cur.effectTagEn}
          </span>
        </div>
      </div>

      {/* Footer Note */}
      <div className="text-[11px] font-semibold text-[#7A5463] flex items-center justify-between gap-2 pt-1 border-t border-pink-100">
        <span>{language === 'id' ? 'Diproses via MonadianCombat Inbox' : 'Dispatched via MonadianCombat Inbox'}</span>
        <span className="font-comfortaa font-extrabold text-[#E11D48]">Zero Contention</span>
      </div>
    </div>
  );
};

/**
 * Interactive Battleground & Podium Economics Visualizer + Verified v2 Contract Strip
 */
export const PodiumAndTrustBento: React.FC<{ onOpenPitchDeck?: () => void }> = ({ onOpenPitchDeck }) => {
  const { language } = useLanguage();
  const [scheme, setScheme] = useState<'podium' | 'wta' | 'sponsored'>('podium');

  const bars =
    scheme === 'wta'
      ? [
          { rank: '#2', pct: 0, height: 'h-8', color: 'from-pink-200 to-rose-200 text-[#7A5463]' },
          { rank: '#1', pct: 95, height: 'h-32', color: 'from-[#FBBF24] via-[#F59E0B] to-[#EA580C] text-white' },
          { rank: '#3', pct: 0, height: 'h-8', color: 'from-pink-200 to-rose-200 text-[#7A5463]' },
        ]
      : [
          { rank: '#2', pct: 20, height: 'h-20', color: 'from-[#7DD3FC] to-[#0284C7] text-white' },
          { rank: '#1', pct: 65, height: 'h-32', color: 'from-[#FBBF24] via-[#F59E0B] to-[#EA580C] text-white' },
          { rank: '#3', pct: 10, height: 'h-14', color: 'from-[#F472B6] to-[#DB2777] text-white' },
        ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full">
      {/* Card 3 (6 cols): Interactive Podium & Battleground Split */}
      <div className="lg:col-span-6 clay-card rounded-[32px] p-5 sm:p-6 text-left flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-comfortaa font-extrabold uppercase tracking-wider">
              <Trophy className="w-3 h-3" />
              <span>{language === 'id' ? 'NON-CUSTODIAL VAULT' : 'NON-CUSTODIAL VAULT'}</span>
            </span>
            <span className="text-[10px] font-comfortaa font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              95% TO PLAYERS
            </span>
          </div>

          <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-[#241022]">
            {language === 'id' ? '1v1 VS • 32P Royale • Sponsor Gratis' : '1v1 VS • 32P Royale • Free Sponsor'}
          </h3>

          {/* Mode Toggle Pills */}
          <div className="mt-3 p-1 rounded-full bg-[#FFEBF1] border border-[#FBCFE8] grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                sounds.playPickup();
                setScheme('podium');
              }}
              className={`py-1.5 px-2 rounded-full text-[11px] font-comfortaa font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                scheme === 'podium' ? 'bg-[#FF4366] text-white shadow-xs' : 'text-[#6D4759] hover:text-[#241022]'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>Podium</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sounds.playPickup();
                setScheme('wta');
              }}
              className={`py-1.5 px-2 rounded-full text-[11px] font-comfortaa font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                scheme === 'wta' ? 'bg-[#FF4366] text-white shadow-xs' : 'text-[#6D4759] hover:text-[#241022]'
              }`}
            >
              <Flame className="w-3 h-3" />
              <span>1v1 WTA</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sounds.playPickup();
                setScheme('sponsored');
              }}
              className={`py-1.5 px-2 rounded-full text-[11px] font-comfortaa font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                scheme === 'sponsored' ? 'bg-emerald-500 text-white shadow-xs' : 'text-[#6D4759] hover:text-[#241022]'
              }`}
            >
              <Gift className="w-3 h-3" />
              <span>{language === 'id' ? 'Gratis' : 'Free'}</span>
            </button>
          </div>
        </div>

        {/* Squishy 3D Podium Columns */}
        <div className="grid grid-cols-3 items-end gap-3 my-5 px-2">
          {bars.map((bar) => (
            <div key={bar.rank} className="flex flex-col items-center gap-1.5">
              <span className="font-comfortaa font-black text-xs text-[#241022]">
                {bar.pct > 0 ? `${bar.pct}%` : '—'}
              </span>
              <div
                className={`w-full ${bar.height} rounded-t-[20px] rounded-b-[12px] bg-gradient-to-b ${bar.color} shadow-md flex flex-col items-center justify-center transition-all duration-300 border-b-4 border-black/15`}
              >
                <span className="font-fredoka font-bold text-lg">{bar.rank}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#6D4759] pt-2 border-t border-pink-100">
          <span>
            {scheme === 'sponsored'
              ? language === 'id'
                ? 'Sponsor isi pot MON • Peserta masuk 0 MON • Refund 100% jika batal'
                : 'Sponsor funds MON pot • Players join 0 MON • 100% refund on cancel'
              : language === 'id'
              ? 'Pull-Over-Push claim • 3% Burn (0x...dEaD) • 2% Treasury'
              : 'Pull-Over-Push claim • 3% Burn (0x...dEaD) • 2% Treasury'}
          </span>
        </div>
      </div>

      {/* Card 4 (6 cols): 3-Step Zero-Friction Flow + Verified Monad v2 Contracts */}
      <div className="lg:col-span-6 clay-card rounded-[32px] p-5 sm:p-6 text-left flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-comfortaa font-extrabold uppercase tracking-wider">
              <ShieldCheck className="w-3 h-3" />
              <span>SOURCIFY EXACT MATCH • V2</span>
            </span>
            <span className="text-[10px] font-mono font-bold text-[#7A5463]">Chain 10143</span>
          </div>

          <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-[#241022]">
            {language === 'id' ? 'Mulai dalam 10 Detik, Tanpa Popup Ribet' : 'Start in 10 Seconds, Zero Popups'}
          </h3>

          <div className="mt-3.5 space-y-2.5">
            {[
              {
                num: '01',
                titleId: 'Masuk Google atau MetaMask',
                titleEn: 'Sign in with Google or MetaMask',
                subId: 'Wallet Monad otomatis dibuat tanpa install ekstensi.',
                subEn: 'Embedded Monad wallet created automatically—no extension required.',
              },
              {
                num: '02',
                titleId: 'Klaim 1.0 MON Testnet Gratis (1-Klik)',
                titleEn: 'Claim 1.0 Free Testnet MON (1-Click)',
                subId: 'Auto-faucet terintegrasi + 4 faucet resmi cadangan.',
                subEn: 'Built-in auto-faucet + 4 curated official backup faucets.',
              },
              {
                num: '03',
                titleId: 'Tembak Sabotase & Tarik Hadiah 100% On-Chain',
                titleEn: 'Fire Sabotage & Claim Prizes 100% On-Chain',
                subId: 'Scoped Session Key 0-popup • Sisa gas bisa ditarik 100%.',
                subEn: '0-popup scoped Session Key • Leftover gas 100% sweepable.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="flex items-start gap-3 p-2.5 rounded-2xl bg-white/90 border border-[#FFD8E3]"
              >
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF5E7C] to-[#F42553] text-white font-fredoka font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-xs">
                  {step.num}
                </span>
                <div className="min-w-0">
                  <div className="font-comfortaa font-extrabold text-xs text-[#241022]">
                    {language === 'id' ? step.titleId : step.titleEn}
                  </div>
                  <div className="text-[11px] text-[#6D4759] leading-snug mt-0.5">
                    {language === 'id' ? step.subId : step.subEn}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Verified Hardened v2 MonadVision Contract Pills + Pitch Deck Launcher */}
        <div className="mt-4 pt-3 border-t border-pink-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Game v2', addr: CONTRACT_ADDRESSES.game },
              { label: 'Combat v2', addr: CONTRACT_ADDRESSES.combat },
              { label: 'Vault v2', addr: CONTRACT_ADDRESSES.vault },
            ].map((c) => (
              <a
                key={c.label}
                href={`https://testnet.monadvision.com/address/${c.addr}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF0F4] hover:bg-pink-100 border border-[#FBCFE8] text-[10px] font-comfortaa font-extrabold text-[#A12D4C] transition-colors"
              >
                <span>{c.label}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            ))}
          </div>

          {onOpenPitchDeck && (
            <button
              type="button"
              onClick={() => {
                sounds.playPickup();
                onOpenPitchDeck();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#241022] hover:bg-[#3B1837] text-white text-[10px] font-comfortaa font-extrabold cursor-pointer active:scale-95 transition-all shadow-xs"
            >
              <Presentation className="w-3.5 h-3.5 text-pink-300" />
              <span>{language === 'id' ? 'Pitch Deck' : 'Pitch Deck'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
