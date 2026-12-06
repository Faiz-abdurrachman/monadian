import React from 'react';
import { PIECES } from '../engine/bitwise';
import { sounds } from '../engine/audio';
import { AlertCircle } from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { CANDY_THEMES, getPieceThemeIndex } from './Board3D';
import { ToxicCubeIcon } from './MonadianIcons';

interface HandTrayProps {
  pieces: number[];
  used: boolean[];
  canFit?: boolean[];
  toxicSlots?: boolean[];
  disabled?: boolean;
  isRespawning?: boolean;
  selectedSlot: number | null;
  draggedSlot?: number | null;
  onSelectSlot: (slot: number) => void;
  onDragStart?: (slot: number, clientX: number, clientY: number, pointerId?: number) => void;
}

export const HandTray: React.FC<HandTrayProps> = ({
  pieces,
  used,
  canFit,
  toxicSlots,
  disabled = false,
  isRespawning = false,
  selectedSlot,
  draggedSlot = null,
  onSelectSlot,
  onDragStart,
}) => {
  const { language } = useLanguage();
  const allSlotsEmpty = used.length === 3 && used.every(Boolean);

  return (
    // Section - Bottom Kawaii Block Spawner Dock (Plush Sakura Kinetic Clay)
    <div className="clay-card w-full max-w-[396px] mx-auto px-3 py-2.5 rounded-[32px] sm:rounded-[36px] flex justify-between items-center gap-2.5 sm:gap-3 select-none relative z-20 ring-2 ring-white/80">
      {pieces.map((pieceId, slot) => {
        const piece = PIECES[pieceId];
        const isUsed = used[slot];
        const isBeingDragged = draggedSlot === slot;
        const isSelected = selectedSlot === slot;
        const cannotFit = !isUsed && canFit && canFit[slot] === false;
        const isToxic = !isUsed && Boolean(toxicSlots && toxicSlots[slot]);
        const isLocked = disabled || cannotFit;
        const themeIdx = getPieceThemeIndex(pieceId, slot);
        const theme = CANDY_THEMES[themeIdx % CANDY_THEMES.length];

        // 1. Used Piece Slot (Clean Empty Recessed Socket, or gentle pulse if syncing hand)
        if (isUsed || !piece) {
          const showSyncPulse = isRespawning && allSlotsEmpty;
          return (
            <div
              key={slot}
              className={`flex-1 h-[82px] sm:h-[90px] rounded-[22px] sm:rounded-[24px] border border-dashed border-[#FBCFE8]/75 bg-[#FFF6FA]/65 flex flex-col items-center justify-center shadow-[inset_0_2px_6px_rgba(255,160,185,0.16)] pointer-events-none ${
                showSyncPulse ? 'animate-pulse' : ''
              }`}
            >
              <div className="w-6 h-6 rounded-full border border-pink-200/70 bg-white/60 flex items-center justify-center">
                <div
                  className={`w-1.5 h-1.5 rounded-full ${
                    showSyncPulse ? 'bg-[#FF4D79] animate-ping' : 'bg-pink-300/60'
                  }`}
                />
              </div>
            </div>
          );
        }

        // 2. Currently Being Dragged Slot (Piece is lifted)
        if (isBeingDragged) {
          return (
            <div
              key={slot}
              className="flex-1 h-[82px] sm:h-[90px] rounded-[22px] sm:rounded-[24px] border-2 border-dashed border-[#FF758F]/70 bg-[#FFF0F5]/75 flex flex-col items-center justify-center shadow-[inset_0_3px_10px_rgba(255,117,143,0.22)] relative overflow-hidden transition-all pointer-events-none"
            >
              <div className="w-7 h-7 rounded-full border-2 border-dashed border-[#FF758F]/60 flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-[#FF4D6D] animate-ping" />
              </div>
            </div>
          );
        }

        // Adaptive Cell Sizing: pieces with 4 or 5 blocks scale down dynamically so they NEVER overflow!
        const maxDim = Math.max(piece.width, piece.height);
        const cellSize = maxDim >= 5 ? 12 : maxDim === 4 ? 15 : maxDim === 3 ? 18 : 22;
        const cellGap = maxDim >= 5 ? 'gap-1' : 'gap-1.5';

        // 3. Interactive Piece Slot (Draggable Polyomino Bubble Jewel)
        return (
          <button
            key={slot}
            data-slot={slot}
            data-piece-id={pieceId}
            data-toxic-slot={isToxic ? 'true' : undefined}
            type="button"
            disabled={isLocked}
            onPointerDown={(e) => {
              if (isLocked) return;
              if (e.button === 0 || e.pointerType === 'touch') {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                onDragStart?.(slot, e.clientX, e.clientY, e.pointerId);
              }
            }}
            onClick={() => {
              if (isLocked) return;
              sounds.playPickup();
              onSelectSlot(slot);
            }}
            className={`flex-1 h-[82px] sm:h-[90px] rounded-[22px] sm:rounded-[24px] transition-all duration-200 flex flex-col items-center justify-center p-1.5 relative touch-none select-none cursor-grab active:cursor-grabbing overflow-hidden group ${
              isLocked
                ? 'opacity-40 grayscale-[60%] border border-dashed border-rose-300 bg-rose-50 cursor-not-allowed shadow-none'
                : isToxic
                ? 'bg-gradient-to-b from-fuchsia-50 via-rose-50 to-purple-100 border-2 border-fuchsia-500 shadow-[0_4px_0_#A21CAF,0_8px_20px_rgba(217,70,239,0.34)] active:translate-y-0.5'
                : isSelected
                ? 'bg-gradient-to-b from-white to-[#FFF0F5] border-2 border-[#FF4D79] shadow-[0_4px_0_#FF9AB2,0_8px_18px_rgba(255,77,121,0.28)] -translate-y-0.5 active:translate-y-0'
                : 'bg-gradient-to-b from-white to-[#FFF4F8] hover:to-[#FFEBF2] border border-[#FED4E2] shadow-[0_3px_0_#FBCFE0,inset_0_1.5px_0_rgba(255,255,255,0.95)] hover:-translate-y-0.5 active:translate-y-0.5'
            }`}
          >
            {/* Warning badge if piece cannot fit anywhere */}
            {cannotFit && (
              <div className="absolute top-1 bg-[#FF4D6D] text-white text-[7.5px] font-comfortaa font-bold px-1.5 py-0.5 rounded-full shadow-md tracking-wider flex items-center gap-0.5 z-10 animate-pulse border border-white">
                <AlertCircle className="w-2.5 h-2.5" />
                <span>{language === 'id' ? 'PENUH' : 'FULL'}</span>
              </div>
            )}

            {/* Toxic Hand curse badge (on-chain SQR_3X3 curse indicator) */}
            {isToxic && !cannotFit && (
              <div
                data-toxic-badge="true"
                className="absolute top-1 bg-gradient-to-r from-fuchsia-600 to-rose-600 text-white text-[7.5px] font-comfortaa font-extrabold px-1.5 py-0.5 rounded-full shadow-md tracking-wider flex items-center gap-0.5 z-10 border border-white"
              >
                <ToxicCubeIcon className="w-2.5 h-2.5" />
                <span>TOXIC</span>
              </div>
            )}

            {/* Render 3D Bubble Gem Polyomino Layout */}
            <div
              className={`grid ${cellGap} items-center justify-center m-auto transition-transform duration-200 ${
                isSelected ? 'scale-108' : 'group-hover:scale-105'
              }`}
              style={{
                gridTemplateColumns: `repeat(${piece.width}, minmax(0, 1fr))`,
              }}
            >
              {piece.layout.map((row, rIdx) =>
                row.map((val, cIdx) => (
                  <div
                    key={`${rIdx}-${cIdx}`}
                    style={{ width: `${cellSize}px`, height: `${cellSize}px` }}
                    className={`rounded-full relative transition-all duration-150 ${
                      val === 1
                        ? isLocked
                          ? 'bg-zinc-400 border border-zinc-300'
                          : isToxic
                          ? 'bg-gradient-to-b from-fuchsia-300 via-purple-600 to-rose-700 border-b-2 border-purple-900 shadow-[0_2px_8px_rgba(192,38,211,0.55)]'
                          : `${theme.bg} ${theme.glow} border-b-2 ${theme.borderBottom}`
                        : 'opacity-0'
                    }`}
                  >
                    {/* Dual Glossy Specular Highlight */}
                    {val === 1 && !isLocked && (
                      <>
                        <div className="w-1.5 h-1 rounded-full bg-white/90 absolute top-0.5 right-0.5 -rotate-12" />
                        <div className="w-1 h-1 rounded-full bg-white/35 absolute bottom-0.5 left-1" />
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};
