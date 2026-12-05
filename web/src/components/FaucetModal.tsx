import React, { useState } from 'react';
import {
  X,
  Droplets,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import {
  FALLBACK_MONAD_FAUCETS,
  type FaucetClaimResult,
} from '../engine/faucet';
import { sounds } from '../engine/audio';

interface FaucetModalProps {
  isOpen: boolean;
  onClose: () => void;
  userAddress: string | null;
  mainBalanceMon: string;
  isClaiming: boolean;
  lastResult: FaucetClaimResult | null;
  onClaimAuto: () => void;
  onRefreshBalance: () => Promise<void>;
}

export const FaucetModal: React.FC<FaucetModalProps> = ({
  isOpen,
  onClose,
  userAddress,
  mainBalanceMon,
  isClaiming,
  lastResult,
  onClaimAuto,
  onRefreshBalance,
}) => {
  const { language } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  if (!isOpen) return null;

  const formattedBalance = Number.isFinite(Number(mainBalanceMon))
    ? Number(mainBalanceMon).toFixed(4)
    : '0.0000';

  const handleCopy = () => {
    if (!userAddress) return;
    navigator.clipboard?.writeText(userAddress).catch(() => {});
    sounds.playPickup();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    sounds.playPickup();
    try {
      await onRefreshBalance();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div
      data-faucet-modal
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2F121A]/45 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[390px] max-h-[90dvh] overflow-y-auto rounded-[28px] bg-[#FFF8F7] border-2 border-[#FFD8E2] shadow-[0_20px_50px_rgba(47,18,26,0.28)] p-5 text-left font-quicksand text-[#2F121A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#38BDF8] to-[#6366F1] flex items-center justify-center text-white shadow-sm flex-shrink-0">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-comfortaa font-extrabold text-base text-[#241022] leading-tight">
                {language === 'id' ? 'Faucet Monad Testnet' : 'Monad Testnet Faucet'}
              </h2>
              <p className="text-[11px] text-[#7A5463] font-medium">
                {language === 'id'
                  ? 'Klaim MON gratis (Chain 10143) untuk main PvP!'
                  : 'Claim free MON (Chain 10143) to play PvP!'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-[#FBCFE8] flex items-center justify-center text-[#846875] hover:text-[#FF4366] cursor-pointer flex-shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wallet Address + Balance Card */}
        <div className="rounded-2xl bg-white border border-[#FBCFE8] p-3 mb-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[10px] font-comfortaa font-bold uppercase tracking-wider text-[#846875]">
              {language === 'id' ? 'Alamat Wallet Kamu' : 'Your Wallet Address'}
            </span>
            <span
              data-faucet-modal-balance
              className="text-[11px] font-comfortaa font-extrabold px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800"
            >
              {formattedBalance} MON
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 bg-[#FFF5F7] rounded-xl px-2.5 py-2 border border-[#FFE0E9]">
            <code className="text-[11px] font-mono text-[#3B1F2D] truncate flex-1 select-all">
              {userAddress || '—'}
            </code>
            <button
              type="button"
              data-faucet-copy-btn
              onClick={handleCopy}
              disabled={!userAddress}
              className="px-2.5 py-1 rounded-lg bg-[#FF4366] hover:bg-[#E62950] text-white text-[10px] font-comfortaa font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-all flex-shrink-0 disabled:opacity-50"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>
                {copied
                  ? language === 'id'
                    ? 'Tersalin!'
                    : 'Copied!'
                  : language === 'id'
                  ? 'Salin'
                  : 'Copy'}
              </span>
            </button>
          </div>
        </div>

        {/* Primary 1-Click Auto Claim */}
        <button
          type="button"
          data-faucet-auto-claim-btn
          onClick={onClaimAuto}
          disabled={isClaiming || !userAddress}
          className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#38BDF8] via-[#6366F1] to-[#8B5CF6] text-white font-comfortaa font-extrabold text-xs sm:text-sm shadow-[0_6px_16px_rgba(99,102,241,0.32)] hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 mb-3"
        >
          <Sparkles className={`w-4 h-4 ${isClaiming ? 'animate-spin' : ''}`} />
          <span>
            {isClaiming
              ? language === 'id'
                ? 'Mengirim 1.0 MON & menunggu blok...'
                : 'Sending 1.0 MON & awaiting block...'
              : language === 'id'
              ? '⚡ Klaim 1.0 MON Otomatis (1-Klik)'
              : '⚡ Auto-Claim 1.0 MON (1-Click)'}
          </span>
        </button>

        {/* Status Result Banner */}
        {lastResult && (
          <div
            data-faucet-result
            className={`rounded-2xl p-3 mb-3 border text-xs leading-snug ${
              lastResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {lastResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <p className="font-bold">
                  {language === 'id' ? lastResult.messageId : lastResult.messageEn}
                </p>
                {lastResult.ok && lastResult.txHash && (
                  <a
                    href={`https://testnet.monadvision.com/tx/${lastResult.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-comfortaa font-extrabold text-emerald-700 underline hover:text-emerald-900"
                  >
                    <span>
                      {language === 'id' ? 'Lihat di MonadVision' : 'View on MonadVision'}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Curated Fallback Monad Testnet Faucets */}
        <div data-faucet-fallbacks className="mb-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-comfortaa font-extrabold text-[#3B1F2D]">
              {language === 'id'
                ? '🌐 Rekomendasi Faucet Resmi Cadangan'
                : '🌐 Recommended Official Backup Faucets'}
            </span>
          </div>
          <p className="text-[11px] text-[#7A5463] mb-2 leading-snug">
            {language === 'id'
              ? 'Jika klaim otomatis sedang padat/limit, salin alamat di atas lalu tempel di salah satu faucet Monad resmi ini:'
              : 'If auto-claim is busy or rate-limited, copy your address above and paste it into any official Monad faucet below:'}
          </p>

          <div className="space-y-2">
            {FALLBACK_MONAD_FAUCETS.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white hover:bg-[#FFF0F5] border border-[#FBCFE8] transition-colors group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-comfortaa font-bold text-xs text-[#241022] truncate">
                      {item.name}
                    </span>
                    <span className="text-[9px] font-comfortaa font-extrabold px-1.5 py-0.5 rounded-full bg-pink-100 text-[#D11648] flex-shrink-0">
                      {language === 'id' ? item.badgeId : item.badgeEn}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#7A5463] leading-snug mt-0.5">
                    {language === 'id' ? item.descId : item.descEn}
                  </p>
                </div>
                <ExternalLink className="w-4 h-4 text-[#FF4366] flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </a>
            ))}
          </div>
        </div>

        {/* Footer Actions: Refresh Balance + Close */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            data-faucet-refresh-btn
            onClick={handleRefresh}
            disabled={isRefreshing || !userAddress}
            className="flex-1 py-2.5 px-3 rounded-2xl bg-white hover:bg-pink-50 border-2 border-[#FBCFE8] text-[#A12D4C] font-comfortaa font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{language === 'id' ? 'Cek Ulang Saldo' : 'Refresh Balance'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-2xl bg-[#FFE4EC] hover:bg-[#FFD1DF] text-[#3B1F2D] font-comfortaa font-bold text-xs cursor-pointer active:scale-95 transition-all"
          >
            {language === 'id' ? 'Tutup' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
