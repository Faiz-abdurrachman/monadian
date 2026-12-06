import React, { useState, useRef, useEffect } from 'react';
import {
  RotateCcw,
  Users,
  ExternalLink,
  Presentation,
  Flame,
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { sounds } from '../engine/audio';
import { CONTRACT_ADDRESSES } from '../abi/config';
import {
  GlitchGemIcon,
  ToxicCubeIcon,
  FrostShardIcon,
  SponsorGiftIcon,
} from './MonadianIcons';

const MINI_PALETTE = [
  'bg-gradient-to-b from-[#FF758F] via-[#FF4D6D] to-[#D81B60] shadow-[0_3px_0_#9F1239,0_6px_14px_rgba(255,77,109,0.45)]',
  'bg-gradient-to-b from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] shadow-[0_3px_0_#0369A1,0_6px_14px_rgba(56,189,248,0.45)]',
  'bg-gradient-to-b from-[#FDE047] via-[#F59E0B] to-[#D97706] shadow-[0_3px_0_#92400E,0_6px_14px_rgba(245,158,11,0.45)]',
  'bg-gradient-to-b from-[#5EEAD4] via-[#2DD4BF] to-[#0D9488] shadow-[0_3px_0_#115E59,0_6px_14px_rgba(45,212,191,0.45)]',
  'bg-gradient-to-b from-[#D8B4FE] via-[#A855F7] to-[#7E22CE] shadow-[0_3px_0_#581C87,0_6px_14px_rgba(168,85,247,0.45)]',
];

const createStarterMiniGrid = (): number[][] => [
  [0, 0, 2, 0],
  [1, 3, 0, 4],
  [0, 0, 1, 0],
  [4, 0, 3, 2],
];

/**
 * Playable 4x4 Candy Mini-Blast board right inside the landing page.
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
          ? `DOUBLE BLAST +${bonus}`
          : language === 'id'
          ? `GARIS BERSIH +${bonus}`
          : `LINE CLEAR +${bonus}`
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
    <div className="clay-card-velvet relative rounded-[28px] p-5 sm:p-6 text-white overflow-hidden h-full flex flex-col justify-between">
      <div className="absolute inset-0 motion-tile-grid-dark opacity-75 pointer-events-none" aria-hidden="true" />
      <div
        className="absolute -top-16 -right-12 w-56 h-56 rounded-full bg-[#FF3B7F]/25 blur-[75px] pointer-events-none"
        aria-hidden="true"
      />

      {/* Clean Header with Cute Candy Arcade Indicator Dots */}
      <div className="relative z-10 flex items-start justify-between gap-3 mb-4">
        <div className="text-left">
          <div className="flex items-center gap-2">
            <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-white leading-tight">
              {language === 'id' ? 'Mini-Blast 4×4' : '4×4 Mini-Blast'}
            </h3>
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="w-2 h-2 rounded-full bg-[#FF5C8A] shadow-[0_0_8px_#FF5C8A]" />
              <span className="w-2 h-2 rounded-full bg-[#FBBF24] shadow-[0_0_8px_#FBBF24]" />
              <span className="w-2 h-2 rounded-full bg-[#2DD4BF] shadow-[0_0_8px_#2DD4BF]" />
            </span>
          </div>
          <p className="text-xs text-pink-100/75 mt-1">
            {language === 'id'
              ? 'Ketuk petak berkedip untuk meledakkan baris dan kolom sekaligus.'
              : 'Tap the glowing socket to clear a row and column at once.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-pink-200 active:scale-95 transition-all cursor-pointer flex-shrink-0"
          title={language === 'id' ? 'Reset papan mini' : 'Reset mini board'}
          aria-label="Reset Mini Board"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Board + Score Readout */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-5 my-auto">
        <div className="relative p-3 rounded-[24px] bg-white/8 backdrop-blur-md border border-pink-300/25 shadow-[0_14px_32px_rgba(0,0,0,0.35)]">
          {clearingRows.map((ri) => (
            <div
              key={`r-${ri}`}
              className="absolute left-2 right-2 h-3 rounded-full bg-gradient-to-r from-[#FF4D6D] via-[#FDE047] to-[#38BDF8] pointer-events-none z-20"
              style={{
                top: `${12 + ri * 54 + 18}px`,
                animation: 'laserSweepH 0.38s ease-out forwards',
              }}
            />
          ))}
          {clearingCols.map((ci) => (
            <div
              key={`c-${ci}`}
              className="absolute top-2 bottom-2 w-3 rounded-full bg-gradient-to-b from-[#38BDF8] via-[#FDE047] to-[#FF4D6D] pointer-events-none z-20"
              style={{
                left: `${12 + ci * 54 + 18}px`,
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
                    className={`w-[46px] h-[46px] sm:w-[48px] sm:h-[48px] rounded-full transition-all duration-150 relative flex items-center justify-center cursor-pointer active:scale-90 ${
                      val > 0
                        ? MINI_PALETTE[(val - 1) % MINI_PALETTE.length]
                        : highlightHint
                        ? 'bg-pink-400/20 border-2 border-dashed border-amber-300 shadow-[0_0_16px_rgba(253,224,71,0.45)] animate-pulse'
                        : 'bg-white/10 hover:bg-white/20 border border-white/15 shadow-[inset_0_2px_6px_rgba(0,0,0,0.3)]'
                    }`}
                    style={isClearing ? { animation: 'blastShatter 0.38s ease-out forwards' } : undefined}
                  >
                    {val > 0 && (
                      <span className="w-2 h-1.5 rounded-full bg-white/85 absolute top-1.5 right-2 -rotate-12 pointer-events-none" />
                    )}
                    {highlightHint && (
                      <span className="text-[10px] font-comfortaa font-black text-amber-200 tracking-tight">
                        TAP
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {toastText && (
            <div
              key={`${miniScore}-${blasts}`}
              className="absolute left-1/2 -top-3 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF4D6D] to-[#F59E0B] text-white font-comfortaa font-black text-xs whitespace-nowrap shadow-[0_8px_24px_rgba(255,77,109,0.55)] border-2 border-white/80 pointer-events-none z-40 animate-pop-score"
            >
              {toastText}
            </div>
          )}
        </div>

        <div className="flex-1 w-full flex flex-col gap-2.5 text-left">
          <div className="rounded-2xl bg-white/10 border border-white/12 p-3">
            <span className="text-[10px] font-comfortaa font-bold uppercase tracking-wider text-pink-200/80 block">
              {language === 'id' ? 'Skor Demo' : 'Demo Score'}
            </span>
            <span
              data-mini-blast-score
              className="font-fredoka font-bold text-3xl text-amber-300 leading-none mt-1 block"
            >
              {miniScore.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-white/8 border border-white/10 p-2.5">
              <span className="text-[10px] font-comfortaa font-bold text-pink-200/75 block">
                {language === 'id' ? 'Garis Ledak' : 'Lines Cleared'}
              </span>
              <span className="font-comfortaa font-black text-base text-white">{blasts}x</span>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/10 p-2.5">
              <span className="text-[10px] font-comfortaa font-bold text-pink-200/75 block">
                {language === 'id' ? 'Format Board' : 'Board Format'}
              </span>
              <span className="font-mono font-bold text-xs text-cyan-300">uint64</span>
            </div>
          </div>

          <p className="text-[11px] text-pink-100/75 leading-snug">
            {language === 'id'
              ? 'Setiap papan 8×8 disimpan dalam satu slot uint64 di Monad dengan biaya di bawah 3.500 gas.'
              : 'Each 8×8 board lives in a single uint64 slot on Monad at under 3,500 gas per move.'}
          </p>
        </div>
      </div>
    </div>
  );
};

type WeaponDemoKey = 'glitch' | 'toxic' | 'frost';

/**
 * Interactive 3-Weapon Sabotage Lab (Clean Typographic Header, Custom SVG Icons).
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
      tagColor: string;
      descId: string;
      descEn: string;
      effectId: string;
      effectEn: string;
      icon: React.ReactNode;
    }
  > = {
    glitch: {
      name: 'Glitch Stone',
      mana: 30,
      accent: 'from-[#38BDF8] to-[#0284C7]',
      tagColor: 'text-sky-700',
      descId: 'Menanam satu batu beku ke inbox lawan pada giliran berikutnya.',
      descEn: 'Drops a frozen blocker stone into a rival inbox on their next move.',
      effectId: '+1 batu penghalang',
      effectEn: '+1 blocker stone',
      icon: <GlitchGemIcon className="w-3.5 h-3.5" />,
    },
    toxic: {
      name: 'Toxic Hand',
      mana: 60,
      accent: 'from-[#D946EF] to-[#E11D48]',
      tagColor: 'text-fuchsia-700',
      descId: 'Mengubah satu slot bidak lawan menjadi kotak 3×3 berat.',
      descEn: 'Turns one rival hand slot into a heavy 3×3 square block.',
      effectId: 'Kutukan bidak 3×3',
      effectEn: '3×3 piece curse',
      icon: <ToxicCubeIcon className="w-3.5 h-3.5" />,
    },
    frost: {
      name: 'Frost Lock',
      mana: 100,
      accent: 'from-[#6366F1] to-[#0EA5E9]',
      tagColor: 'text-indigo-700',
      descId: 'Membekukan klaster-L 3 petak, memutus kombo, dan memangkas mana lawan 50%.',
      descEn: 'Freezes a 3-tile L-cluster, breaks rival combos, and halves earned mana.',
      effectId: '3 petak beku • Mana -50%',
      effectEn: '3 frozen tiles • -50% Mana',
      icon: <FrostShardIcon className="w-3.5 h-3.5" />,
    },
  };

  const cur = weaponMeta[activeWeapon];
  const frostCells = new Set(['1-1', '1-2', '2-1']);

  return (
    <div className="clay-card rounded-[28px] p-5 sm:p-6 text-left h-full flex flex-col justify-between">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-[#241022] leading-tight">
            {language === 'id' ? 'Tiga Senjata Sabotase' : 'Three Sabotage Weapons'}
          </h3>
          <span className="font-mono font-bold text-xs text-[#885167]">{cur.mana} MANA</span>
        </div>

        <div
          className="mt-3.5 p-1 rounded-full bg-[#FFF0F4] border border-[#FBCFE0] grid grid-cols-3 gap-1"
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
                className={`py-1.5 px-2 rounded-full font-comfortaa font-extrabold text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? `bg-gradient-to-r ${meta.accent} text-white shadow-xs`
                    : 'text-[#6D4759] hover:text-[#241022]'
                }`}
              >
                {meta.icon}
                <span className="truncate">
                  {key === 'glitch' ? 'Glitch' : key === 'toxic' ? 'Toxic' : 'Frost'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Visual Preview */}
      <div
        key={`${activeWeapon}-${pulseKey}`}
        className="my-4 p-4 rounded-[22px] bg-white border border-[#FBCFE0] flex items-center gap-4 animate-modal-pop"
      >
        {activeWeapon === 'toxic' ? (
          <div className="w-[84px] h-[84px] rounded-[20px] bg-gradient-to-b from-fuchsia-50 to-purple-100 border-2 border-fuchsia-500 flex flex-col items-center justify-center relative flex-shrink-0">
            <span className="absolute -top-2 px-2 py-0.5 rounded-full bg-fuchsia-600 text-white text-[8px] font-comfortaa font-black border border-white">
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
          <div className="w-[84px] h-[84px] p-2 rounded-[20px] bg-[#FFF0F4] border border-[#FBCFE0] grid grid-cols-4 gap-1 flex-shrink-0">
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
                        ? 'bg-gradient-to-br from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] shadow-[0_0_8px_rgba(56,189,248,0.75)]'
                        : 'bg-white border border-pink-200/70'
                    }`}
                  >
                    {isHit && <FrostShardIcon className="w-2.5 h-2.5 text-white" />}
                  </div>
                );
              })
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="font-comfortaa font-black text-sm text-[#241022]">{cur.name}</div>
          <p className="text-[11px] text-[#5F3C4D] leading-snug mt-1">
            {language === 'id' ? cur.descId : cur.descEn}
          </p>
          <span className={`inline-block mt-2 text-[11px] font-comfortaa font-extrabold ${cur.tagColor}`}>
            {language === 'id' ? cur.effectId : cur.effectEn}
          </span>
        </div>
      </div>

      <div className="text-[11px] font-semibold text-[#7A5463] flex items-center justify-between gap-2 pt-2 border-t border-pink-100">
        <span>{language === 'id' ? 'Dikirim lewat MonadianCombat Inbox' : 'Routed via MonadianCombat Inbox'}</span>
        <span className="font-mono text-[10px] font-bold text-[#9D174D]">Async EVM</span>
      </div>
    </div>
  );
};

/**
 * Interactive Podium & Mode Visualizer + 3-Step Flow & Verified Contract Links.
 */
export const PodiumAndTrustBento: React.FC<{ onOpenPitchDeck?: () => void }> = ({ onOpenPitchDeck }) => {
  const { language } = useLanguage();
  const [scheme, setScheme] = useState<'podium' | 'wta' | 'sponsored'>('podium');

  const bars =
    scheme === 'wta'
      ? [
          { rank: '#2', pct: 0, height: 'h-8', color: 'from-pink-100 to-rose-200 text-[#885167]' },
          { rank: '#1', pct: 95, height: 'h-32', color: 'from-[#FBBF24] via-[#F59E0B] to-[#EA580C] text-white' },
          { rank: '#3', pct: 0, height: 'h-8', color: 'from-pink-100 to-rose-200 text-[#885167]' },
        ]
      : [
          { rank: '#2', pct: 20, height: 'h-20', color: 'from-[#7DD3FC] to-[#0284C7] text-white' },
          { rank: '#1', pct: 65, height: 'h-32', color: 'from-[#FBBF24] via-[#F59E0B] to-[#EA580C] text-white' },
          { rank: '#3', pct: 10, height: 'h-14', color: 'from-[#F472B6] to-[#DB2777] text-white' },
        ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">
      {/* Left Card: Podium & Modes */}
      <div className="lg:col-span-6 clay-card rounded-[28px] p-5 sm:p-6 text-left flex flex-col justify-between">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-[#241022]">
              {language === 'id' ? 'Skema Hadiah Arena' : 'Arena Prize Splits'}
            </h3>
            <span className="font-mono text-xs font-bold text-emerald-700">95% Pool</span>
          </div>

          <div className="mt-3.5 p-1 rounded-full bg-[#FFF0F4] border border-[#FBCFE0] grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                sounds.playPickup();
                setScheme('podium');
              }}
              className={`py-1.5 px-2 rounded-full text-[11px] font-comfortaa font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                scheme === 'podium' ? 'bg-[#E11D48] text-white shadow-xs' : 'text-[#6D4759] hover:text-[#241022]'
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
                scheme === 'wta' ? 'bg-[#E11D48] text-white shadow-xs' : 'text-[#6D4759] hover:text-[#241022]'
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
                scheme === 'sponsored' ? 'bg-emerald-600 text-white shadow-xs' : 'text-[#6D4759] hover:text-[#241022]'
              }`}
            >
              <SponsorGiftIcon className="w-3 h-3" />
              <span>{language === 'id' ? 'Sponsor' : 'Sponsored'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 items-end gap-3 my-5 px-2">
          {bars.map((bar) => (
            <div key={bar.rank} className="flex flex-col items-center gap-1.5">
              <span className="font-comfortaa font-black text-xs text-[#241022]">
                {bar.pct > 0 ? `${bar.pct}%` : '—'}
              </span>
              <div
                className={`relative overflow-hidden w-full ${bar.height} rounded-t-[20px] rounded-b-[10px] bg-gradient-to-b ${bar.color} shadow-[0_8px_18px_rgba(36,16,34,0.12)] flex flex-col items-center justify-center transition-all duration-300 border-b-4 border-black/15`}
              >
                <div className="absolute inset-x-2 top-1.5 h-2 rounded-full bg-white/35 pointer-events-none" />
                <span className="font-fredoka font-bold text-lg relative z-10">{bar.rank}</span>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] font-semibold text-[#6D4759] pt-2.5 border-t border-pink-100">
          {scheme === 'sponsored'
            ? language === 'id'
              ? 'Sponsor mengisi pot MON, pemain masuk gratis, refund 100% jika batal.'
              : 'Sponsors fund the MON pot, players join free, 100% refund on cancel.'
            : language === 'id'
            ? 'Klaim langsung dari MonadianVault. 3% dibakar ke 0x...dEaD dan 2% ke kas komunitas.'
            : 'Claim directly from MonadianVault. 3% burned to 0x...dEaD and 2% to community treasury.'}
        </p>
      </div>

      {/* Right Card: 3-Step Flow + Verified Contracts */}
      <div className="lg:col-span-6 clay-card rounded-[28px] p-5 sm:p-6 text-left flex flex-col justify-between">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-fredoka font-bold text-xl sm:text-2xl text-[#241022]">
              {language === 'id' ? 'Alur Bermain' : 'How a Match Works'}
            </h3>
            <span className="font-mono text-xs font-bold text-[#885167]">Chain 10143</span>
          </div>

          <div className="mt-3.5 space-y-2.5">
            {[
              {
                num: '01',
                titleId: 'Masuk lewat Google atau MetaMask',
                titleEn: 'Sign in with Google or MetaMask',
                subId: 'Akun Google otomatis membuat dompet Monad tanpa ekstensi tambahan.',
                subEn: 'Google sign-in creates an embedded Monad wallet automatically.',
              },
              {
                num: '02',
                titleId: 'Isi 1.0 MON Testnet gratis',
                titleEn: 'Claim 1.0 free Testnet MON',
                subId: 'Faucet otomatis 1-klik ditambah 4 tautan faucet resmi Monad.',
                subEn: 'One-click auto-faucet backed by 4 official Monad faucets.',
              },
              {
                num: '03',
                titleId: 'Main cepat lalu tarik hadiah',
                titleEn: 'Play fast and claim prizes',
                subId: 'Session key khusus ronde menjalankan gerak tanpa popup. Sisa gas bisa ditarik 100%.',
                subEn: 'Round-scoped session keys sign moves without popups. Sweep leftover gas anytime.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="flex items-start gap-3 p-2.5 rounded-2xl bg-white border border-[#FBCFE0] shadow-[0_2px_0_rgba(251,207,224,0.55)]"
              >
                <span className="w-8 h-8 rounded-xl bg-gradient-to-b from-[#3A1836] to-[#241022] text-white font-fredoka font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-xs">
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

        <div className="mt-4 pt-3 border-t border-pink-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Game v3', addr: CONTRACT_ADDRESSES.game },
              { label: 'Combat v3', addr: CONTRACT_ADDRESSES.combat },
              { label: 'Vault v3', addr: CONTRACT_ADDRESSES.vault },
            ].map((c) => (
              <a
                key={c.label}
                href={`https://testnet.monadvision.com/address/${c.addr}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF0F4] hover:bg-pink-100 border border-[#FBCFE0] text-[10px] font-comfortaa font-extrabold text-[#9D174D] transition-colors"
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#241022] hover:bg-[#3B1837] text-white text-[10px] font-comfortaa font-bold cursor-pointer active:scale-95 transition-all"
            >
              <Presentation className="w-3.5 h-3.5 text-pink-200" />
              <span>Pitch Deck</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
