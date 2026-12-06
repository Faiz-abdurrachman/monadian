import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { RotateCcw, Home, Share2, Award, CheckCircle, ExternalLink, Loader2 } from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import {
  TrophyBadgeIcon,
  PrizeCoinIcon,
  ComboHeartIcon,
  ManaBoltIcon,
} from './MonadianIcons';
import { MonaBunnyMascot } from './MonaBunnyMascot';

interface GameOverModalProps {
  isWinner: boolean;
  rank: number;
  score: number;
  prizeMon: number;
  maxCombo?: number;
  sabotageCount?: number;
  playerName?: string;
  maxPlayers?: number;
  onRestart: () => void;
  onBackToLobby?: () => void;
  onClaimPrize?: () => Promise<string | void>;
  sessionBalanceMon?: string;
  isSweepingGas?: boolean;
  onSweepSessionGas?: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  isWinner,
  rank,
  score,
  prizeMon,
  maxCombo = 1,
  sabotageCount = 0,
  playerName,
  maxPlayers = 16,
  onRestart,
  onBackToLobby,
  onClaimPrize,
  sessionBalanceMon,
  isSweepingGas = false,
  onSweepSessionGas,
}) => {
  const { language } = useLanguage();
  const [isClaiming, setIsClaiming] = useState<boolean>(false);
  const [claimedTx, setClaimedTx] = useState<string | null>(null);
  const [claimedAmountMon, setClaimedAmountMon] = useState<number | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  useEffect(() => {
    if (isWinner) {
      confetti({
        particleCount: 160,
        spread: 100,
        origin: { y: 0.55 },
        colors: ['#FF5C7A', '#FCD34D', '#2DD4BF', '#38BDF8', '#C084FC'],
      });
    }
  }, [isWinner]);

  const handleClaim = async () => {
    if (isClaiming || claimedTx) return;
    setIsClaiming(true);
    setClaimError(null);
    const amountSnapshot = prizeMon;
    try {
      if (!onClaimPrize) {
        throw new Error(
          language === 'id'
            ? 'Klaim hadiah hanya tersedia untuk ronde on-chain terverifikasi.'
            : 'Prize claims are only available for verified on-chain rounds.'
        );
      }
      const tx = await onClaimPrize();
      if (typeof tx === 'string' && /^0x[0-9a-fA-F]{64}$/.test(tx)) {
        setClaimedAmountMon(amountSnapshot);
        setClaimedTx(tx);
      } else {
        throw new Error(
          language === 'id'
            ? 'Transaksi klaim tidak mengembalikan hash on-chain yang valid.'
            : 'Claim transaction did not return a valid on-chain hash.'
        );
      }
    } catch (err: any) {
      console.warn('Gagal klaim hadiah:', err);
      setClaimError(err.message || (language === 'id' ? 'Klaim dibatalkan atau gagal' : 'Claim cancelled or failed'));
    } finally {
      setIsClaiming(false);
    }
  };

  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    `Saya baru saja mencetak skor ${score.toLocaleString()} di Monadian - On-Chain Puzzle Royale di Monad! #Monad #Monadian`
  )}`;

  const hasSweepableGas = Number(sessionBalanceMon || '0') > 0.003 && !!onSweepSessionGas;
  const formatMonPrize = (val: number) => (val > 0 ? Number(val.toFixed(4)).toString() : '0');
  const displayPrizeMon = claimedAmountMon ?? prizeMon;
  const canClaimPrize = Boolean(onClaimPrize) && (prizeMon > 0 || Boolean(claimedTx));

  return (
    <div className="fixed inset-0 z-50 bg-[#241022]/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn font-quicksand select-none">
      <div className="relative w-full max-w-[350px] sm:max-w-[375px] flex flex-col items-center animate-modal-pop">
        {/* TOP BUNNY EARS */}
        <div className="absolute -top-6 left-0 right-0 flex items-center justify-center gap-7 pointer-events-none z-0">
          <div className={`w-8 h-11 rounded-t-full bg-white border-2 shadow-xs flex items-center justify-center pt-2 animate-ear-left origin-bottom ${isWinner ? 'border-amber-400' : 'border-[#FF758F]'}`}>
            <div className={`w-4 h-6 rounded-t-full ${isWinner ? 'bg-amber-200/75' : 'bg-[#FF8DA1]/60'}`} />
          </div>
          <div className={`w-8 h-11 rounded-t-full bg-white border-2 shadow-xs flex items-center justify-center pt-2 animate-ear-right origin-bottom ${isWinner ? 'border-amber-400' : 'border-[#FF758F]'}`}>
            <div className={`w-4 h-6 rounded-t-full ${isWinner ? 'bg-amber-200/75' : 'bg-[#FF8DA1]/60'}`} />
          </div>
        </div>

        <div className="clay-card relative z-10 w-full rounded-[34px] sm:rounded-[38px] pt-6 pb-7 px-6 sm:pt-7 sm:pb-8 sm:px-7 flex flex-col items-center text-center text-[#241022] ring-2 ring-white/80">
          <div className="mb-1.5">
            <MonaBunnyMascot mood={isWinner ? 'victory' : 'sad'} size={64} showAura={true} />
          </div>

          <h2
            className={`font-fredoka font-bold text-[27px] sm:text-[31px] tracking-tight uppercase leading-none mb-1.5 ${
              isWinner ? 'kinetic-gradient-text' : 'text-[#241022]'
            }`}
          >
            {isWinner ? 'VICTORY ROYALE' : 'GAME OVER'}
          </h2>
          <p className="text-xs font-bold text-[#795B6B] mb-3.5 inline-flex items-center gap-1.5">
            {isWinner ? (
              <>
                <TrophyBadgeIcon className="w-4 h-4" />
                <span>{language === 'id' ? 'Juara 1 Turnamen Monad' : '1st Place Monad Champion'}</span>
              </>
            ) : (
              <span>{`${playerName || 'Pemain'} • Peringkat #${rank} / ${maxPlayers}`}</span>
            )}
          </p>

          {/* Stats Pill Row */}
          <div className="flex items-center justify-center gap-2 sm:gap-2.5 w-full mb-3.5">
            <div className="flex-1 bg-[#FFF0F4] border border-[#FBCFE0] rounded-full py-1.5 px-3 flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
              <span className="text-[10px] sm:text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B]">
                SCORE
              </span>
              <span className="font-comfortaa font-extrabold text-sm sm:text-base text-[#E11D48] tracking-tight">
                {score.toLocaleString()}
              </span>
            </div>

            <div className="flex-1 bg-gradient-to-b from-[#FFFDF2] to-[#FEF3C7] border border-[#FDE047] rounded-full py-1.5 px-3 flex items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(251,191,36,0.2)]">
              <PrizeCoinIcon className="w-4 h-4 flex-shrink-0" />
              <span className="font-comfortaa font-extrabold text-xs sm:text-sm text-[#241022] tracking-tight truncate">
                {displayPrizeMon > 0 ? `+${formatMonPrize(displayPrizeMon)} MON` : '0 MON'}
              </span>
            </div>
          </div>

          {/* Secondary Stats Grid */}
          <div className="w-full grid grid-cols-2 gap-2 mb-3 text-left">
            <div className="p-2.5 bg-white rounded-[18px] border border-[#FBCFE0]">
              <span className="text-[10px] font-comfortaa font-bold text-[#795B6B] inline-flex items-center gap-1">
                <ComboHeartIcon className="w-3.5 h-3.5" />
                <span>{language === 'id' ? 'Kombo Terbaik' : 'Best Combo'}</span>
              </span>
              <span className="font-comfortaa font-extrabold text-sm text-[#241022] mt-0.5 block">
                {maxCombo}x Combo
              </span>
            </div>
            <div className="p-2.5 bg-white rounded-[18px] border border-[#FBCFE0]">
              <span className="text-[10px] font-comfortaa font-bold text-[#795B6B] inline-flex items-center gap-1">
                <ManaBoltIcon className="w-3.5 h-3.5 text-[#E11D48]" />
                <span>{language === 'id' ? 'Sabotase Keluar' : 'Attacks Fired'}</span>
              </span>
              <span className="font-comfortaa font-extrabold text-sm text-[#241022] mt-0.5 block">
                {sabotageCount} {language === 'id' ? 'Serangan' : 'Hits'}
              </span>
            </div>
          </div>

          {/* Monad Finality Info */}
          <div className="w-full py-1.5 px-3 rounded-full bg-[#FFF0F4] border border-[#FBCFE0] flex items-center justify-between text-[10px] font-comfortaa font-bold text-[#795B6B] mb-4">
            <span className="inline-flex items-center gap-1">
              <ManaBoltIcon className="w-3 h-3 text-[#E11D48]" />
              <span>Monad Finality</span>
            </span>
            <span className="text-[#E11D48] font-extrabold font-mono">0.3s BLOCK</span>
          </div>

          {canClaimPrize ? (
            <>
              {!claimedTx ? (
                <button
                  type="button"
                  data-claim-prize-btn
                  onClick={handleClaim}
                  disabled={isClaiming}
                  className="shine-sweep w-full h-14 sm:h-[56px] rounded-[22px] bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] text-[#78350F] border-b-[5px] border-[#B45309] shadow-[0_12px_26px_rgba(245,158,11,0.36)] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase mb-3 select-none disabled:opacity-75"
                >
                  {isClaiming ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>{language === 'id' ? 'KONFIRMASI WALLET...' : 'WALLET CONFIRMING...'}</span>
                    </>
                  ) : (
                    <>
                      <Award className="w-5 h-5 fill-[#78350F]" />
                      <span>
                        {language === 'id'
                          ? `KLAIM HADIAH (+${formatMonPrize(prizeMon)} MON)`
                          : `CLAIM PRIZE (+${formatMonPrize(prizeMon)} MON)`}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="w-full p-3 rounded-[20px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-comfortaa font-bold mb-3 flex flex-col items-center gap-1">
                  <span className="flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                    <span>{language === 'id' ? 'Hadiah Berhasil Diklaim ke Dompet' : 'Prize Claimed to Wallet'}</span>
                  </span>
                  <a
                    href={`https://testnet.monadvision.com/tx/${claimedTx}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] text-emerald-600 underline flex items-center gap-1 hover:text-emerald-800"
                  >
                    <span>Lihat Transaksi di MonadVision</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {claimError && (
                <p className="text-[11px] font-comfortaa font-bold text-rose-500 mb-2">
                  {claimError}
                </p>
              )}

              {onBackToLobby && (
                <button
                  type="button"
                  onClick={onBackToLobby}
                  className="w-full py-2.5 rounded-full bg-[#FFF0F4] hover:bg-pink-100 border border-[#FBCFE0] text-[#9D174D] font-comfortaa font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none mb-2"
                >
                  <Home className="w-4 h-4 stroke-[2.2]" />
                  <span>{language === 'id' ? 'KEMBALI KE LOBI UTAMA' : 'RETURN TO MAIN LOBBY'}</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onRestart}
                className="shine-sweep w-full h-14 sm:h-[56px] rounded-[22px] bg-gradient-to-r from-[#FF5577] via-[#FF3B66] to-[#E11D48] text-white border-b-[5px] border-[#A81136] shadow-[0_12px_26px_rgba(225,29,72,0.34)] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-black text-lg tracking-wider uppercase mb-3 select-none"
              >
                <RotateCcw className="w-5 h-5 stroke-[2.5]" />
                <span>{language === 'id' ? 'MAIN LAGI' : 'PLAY AGAIN'}</span>
              </button>

              {onBackToLobby && (
                <button
                  type="button"
                  onClick={onBackToLobby}
                  className="text-[#4A2E3B] hover:text-[#E11D48] font-comfortaa font-bold text-xs sm:text-sm tracking-wider uppercase flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none py-1 mb-1"
                >
                  <Home className="w-4 h-4 stroke-[2.2]" />
                  <span>{language === 'id' ? 'KEMBALI KE LOBI' : 'BACK TO LOBBY'}</span>
                </button>
              )}
            </>
          )}

          {hasSweepableGas && (
            <button
              type="button"
              onClick={onSweepSessionGas}
              disabled={isSweepingGas}
              className="w-full py-2 mt-1 mb-1 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-comfortaa font-bold text-slate-700 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>
                {isSweepingGas
                  ? language === 'id'
                    ? 'Menarik sisa gas...'
                    : 'Sweeping gas...'
                  : language === 'id'
                  ? `Tarik Sisa Gas Session (${Number(sessionBalanceMon).toFixed(4)} MON)`
                  : `Sweep Session Gas (${Number(sessionBalanceMon).toFixed(4)} MON)`}
              </span>
            </button>
          )}

          <a
            href={twitterUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-comfortaa font-bold text-[#E11D48] hover:underline flex items-center gap-1 mt-1 cursor-pointer"
          >
            <Share2 className="w-3 h-3 text-[#E11D48]" />
            <span>Bagikan ke X (Twitter)</span>
          </a>
        </div>
      </div>
    </div>
  );
};
