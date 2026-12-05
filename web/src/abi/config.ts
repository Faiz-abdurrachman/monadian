import { defineChain } from 'viem';

const env = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const RPC_URL = env.VITE_RPC_URL || 'https://testnet-rpc.monad.xyz';
const CHAIN_ID = env.VITE_CHAIN_ID ? Number(env.VITE_CHAIN_ID) : 10143;

export const MONAD_RPC_URLS: readonly string[] = env.VITE_RPC_URL
  ? [env.VITE_RPC_URL]
  : CHAIN_ID === 10143
  ? [
      'https://testnet-rpc.monad.xyz',
      'https://rpc.ankr.com/monad_testnet',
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
  // Live Monad Testnet (Chain ID 10143) - Hardened Contracts
  combat: env.VITE_COMBAT_ADDRESS || '0x06aceb73c56aab436096ca6e8c6860fa9a1ede4b',
  vault: env.VITE_VAULT_ADDRESS || '0x2ca2fef328627f57dc7210d0a969a91fef899416',
  game: env.VITE_GAME_ADDRESS || '0xf79106f798c69d22b2ae0c1cb445593a48363c83',
} as const;
