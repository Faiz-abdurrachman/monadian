import { defineChain } from 'viem';

const env = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const RPC_URL = env.VITE_RPC_URL || 'https://testnet-rpc.monad.xyz';
const CHAIN_ID = env.VITE_CHAIN_ID ? Number(env.VITE_CHAIN_ID) : 10143;

export const MONAD_RPC_URLS: readonly string[] = env.VITE_RPC_URL
  ? [env.VITE_RPC_URL]
  : CHAIN_ID === 10143
  ? [
      'https://rpc.ankr.com/monad_testnet',
      'https://testnet-rpc.monad.xyz',
      'https://rpc-testnet.monadinfra.com',
    ]
  : [RPC_URL];

export const monadTestnet = defineChain({
  id: CHAIN_ID,
  name: CHAIN_ID === 10143 ? 'Monad Testnet' : `Monad Local (${CHAIN_ID})`,
  nativeCurrency: {
    name: 'Monad',
    symbol: 'MON',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [RPC_URL],
    },
    public: {
      http: [RPC_URL],
    },
  },
  blockExplorers: {
    default: {
      name: 'MonadVision',
      url: 'https://testnet.monadvision.com',
    },
  },
  ...(CHAIN_ID === 10143
    ? {
        contracts: {
          multicall3: {
            address: '0xcA11bde05977b3631167028862bE2a173976CA11' as const,
          },
        },
      }
    : {}),
  testnet: true,
});

export const CONTRACT_ADDRESSES = {
  // Live Monad Testnet (Chain ID 10143) - Hardened v2 Contracts (C-1/H-1/L-1..L-7 + EIP-1153 ReentrancyGuardTransient)
  combat: env.VITE_COMBAT_ADDRESS || '0x67d35782de37130f20f626b63438277628ce2fbd',
  vault: env.VITE_VAULT_ADDRESS || '0x0711ff1b1ef052a8dd984512563d6d3430d7fae7',
  game: env.VITE_GAME_ADDRESS || '0xb03d1552ac660b0690aca7ee05f39e94d7bacc1f',
} as const;
