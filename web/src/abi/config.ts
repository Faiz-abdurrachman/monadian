import { defineChain } from 'viem';

const env = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const RPC_URL = env.VITE_RPC_URL || 'https://testnet-rpc.monad.xyz';
const CHAIN_ID = env.VITE_CHAIN_ID ? Number(env.VITE_CHAIN_ID) : 10143;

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
  testnet: true,
});

export const CONTRACT_ADDRESSES = {
  // Live Monad Testnet (Chain ID 10143) - Hardened Contracts
  combat: env.VITE_COMBAT_ADDRESS || '0x13b52c272f2c4bf0c4617e9079e3190b7925363f',
  vault: env.VITE_VAULT_ADDRESS || '0xc7149cc165aaa6618b2fa01c2a60149453229366',
  game: env.VITE_GAME_ADDRESS || '0x7ef7dfd1855ed792cbcf8640e69b6879f9f8cf49',
} as const;
