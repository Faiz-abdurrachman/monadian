import React from 'react';

interface MiniPolyProps {
  layout: number[][];
  gradient: string;
  shadow: string;
  className: string;
}

const FloatingCandyAccent: React.FC<MiniPolyProps> = ({ layout, gradient, shadow, className }) => (
  <div className={`hidden lg:block absolute pointer-events-none select-none opacity-65 ${className}`} aria-hidden="true">
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${layout[0].length}, minmax(0, 1fr))` }}
    >
      {layout.map((row, r) =>
        row.map((cell, c) => (
          <div
            key={`${r}-${c}`}
            className={`w-5 h-5 rounded-full relative ${cell ? `${gradient} ${shadow}` : 'opacity-0'}`}
          >
            {cell === 1 && (
              <span className="w-1.5 h-1.5 rounded-full bg-white/85 absolute top-1 right-1" />
            )}
          </div>
        ))
      )}
    </div>
  </div>
);

/**
 * Ambient animated Sakura tile-grid & floating candy polyominoes stage
 * rendered behind centered Host Arena & Active Game cabinets on desktop.
 */
export const AmbientPlayStage: React.FC = () => {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" aria-hidden="true">
      {/* Subtle 8x8 architectural rounded tile grid */}
      <div className="absolute inset-0 motion-tile-grid opacity-80" />

      {/* Warm cotton-candy radial lighting pools */}
      <div className="absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full bg-pink-300/35 blur-[120px]" />
      <div className="absolute top-1/3 -right-24 w-[440px] h-[440px] rounded-full bg-amber-200/35 blur-[130px]" />
      <div className="absolute -bottom-24 left-1/3 w-[420px] h-[420px] rounded-full bg-fuchsia-200/30 blur-[130px]" />

      {/* Floating translucent glossy candy blocks flanking the desktop cabinet */}
      <FloatingCandyAccent
        layout={[
          [1, 1],
          [1, 1],
        ]}
        gradient="bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#D97706]"
        shadow="shadow-[0_6px_16px_rgba(245,158,11,0.3)]"
        className="top-[14%] left-[7%] animate-orbit-a"
      />
      <FloatingCandyAccent
        layout={[[1, 1, 1, 1]]}
        gradient="bg-gradient-to-br from-[#7DD3FC] via-[#38BDF8] to-[#0284C7]"
        shadow="shadow-[0_6px_16px_rgba(56,189,248,0.32)]"
        className="bottom-[18%] left-[8%] animate-orbit-b"
      />
      <FloatingCandyAccent
        layout={[
          [1, 0],
          [1, 1],
        ]}
        gradient="bg-gradient-to-br from-[#FF758F] via-[#FF4D6D] to-[#D81B60]"
        shadow="shadow-[0_6px_16px_rgba(255,77,109,0.32)]"
        className="top-[18%] right-[8%] animate-orbit-b"
      />
      <FloatingCandyAccent
        layout={[
          [1, 1, 1],
          [0, 1, 0],
        ]}
        gradient="bg-gradient-to-br from-[#5EEAD4] via-[#2DD4BF] to-[#0D9488]"
        shadow="shadow-[0_6px_16px_rgba(45,212,191,0.32)]"
        className="bottom-[16%] right-[7%] animate-orbit-c"
      />
    </div>
  );
};
