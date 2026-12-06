import React, { useEffect, useRef } from 'react';
import {
  PrivyProvider,
  usePrivy,
  useWallets,
  useModalStatus,
  getEmbeddedConnectedWallet,
} from '@privy-io/react-auth';
import { isAddress, type Address } from 'viem';
import { monadTestnet } from '../abi/config';
import { sessionEngine } from '../engine/sessionKey';

export interface PrivySyncSnapshot {
  isReady: boolean;
  isAuthenticated: boolean;
  email: string | null;
  walletAddress: Address | null;
}

export interface PrivyBridgeActions {
  loginWithGoogle: () => Promise<void>;
  logoutGoogle: () => Promise<void>;
  exportGoogleWallet: () => Promise<boolean>;
}

interface PrivyAuthBridgeProps {
  appId: string;
  onSync: (snapshot: PrivySyncSnapshot) => void;
  actionsRef: React.MutableRefObject<PrivyBridgeActions | null>;
}

const PrivyInnerController: React.FC<{
  onSync: (snapshot: PrivySyncSnapshot) => void;
  actionsRef: React.MutableRefObject<PrivyBridgeActions | null>;
}> = ({ onSync, actionsRef }) => {
  const { ready, authenticated, user, login, logout, exportWallet, createWallet } = usePrivy();
  const { wallets, ready: walletsReady } = useWallets();
  const { isOpen: isPrivyModalOpen } = useModalStatus();
  const creatingWalletRef = useRef<boolean>(false);
  const wasModalOpenRef = useRef<boolean>(false);

  // Reset authenticating spinner if the user dismisses the Privy login modal without signing in
  useEffect(() => {
    if (wasModalOpenRef.current && !isPrivyModalOpen && !authenticated) {
      onSync({
        isReady: ready,
        isAuthenticated: false,
        email: null,
        walletAddress: null,
      });
    }
    wasModalOpenRef.current = isPrivyModalOpen;
  }, [isPrivyModalOpen, authenticated, ready, onSync]);

  // Expose imperative actions cleanly to AuthBridgeProvider without remounting children
  useEffect(() => {
    actionsRef.current = {
      loginWithGoogle: async () => {
        login({ loginMethods: ['google', 'email'] });
      },
      logoutGoogle: async () => {
        sessionEngine.clearExternalWallet();
        await logout();
      },
      exportGoogleWallet: async () => {
        if (!authenticated) return false;
        await exportWallet();
        return true;
      },
    };
    return () => {
      actionsRef.current = null;
    };
  }, [actionsRef, authenticated, exportWallet, login, logout]);

  // Auto-bind Privy embedded EVM wallet to Monadian sessionEngine whenever authenticated
  useEffect(() => {
    if (!ready) return;

    if (!authenticated) {
      creatingWalletRef.current = false;
      if (sessionEngine.getAuthMethod() === 'google') {
        sessionEngine.clearExternalWallet();
      }
      onSync({
        isReady: true,
        isAuthenticated: false,
        email: null,
        walletAddress: null,
      });
      return;
    }

    if (!walletsReady) return;

    const embeddedWallet =
      getEmbeddedConnectedWallet(wallets) ??
      wallets.find((w) => w.walletClientType === 'privy' || w.connectorType === 'embedded');

    const userEmail = user?.google?.email || user?.email?.address || null;

    if (!embeddedWallet) {
      if (!creatingWalletRef.current) {
        creatingWalletRef.current = true;
        createWallet().catch((err) => {
          console.warn('Privy embedded wallet creation retry note:', err);
          creatingWalletRef.current = false;
        });
      }
      onSync({
        isReady: true,
        isAuthenticated: true,
        email: userEmail,
        walletAddress: null,
      });
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await embeddedWallet.switchChain(monadTestnet.id).catch(() => {});
        const provider = await embeddedWallet.getEthereumProvider();
        if (cancelled) return;
        const addr = embeddedWallet.address;
        if (addr && isAddress(addr)) {
          sessionEngine.setExternalWallet(provider, addr as Address, 'google');
          onSync({
            isReady: true,
            isAuthenticated: true,
            email: userEmail,
            walletAddress: addr as Address,
          });
        }
      } catch (err) {
        console.warn('Privy embedded wallet provider sync error:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, authenticated, walletsReady, wallets, user, createWallet, onSync]);

  return null;
};

export const PrivyAuthBridge: React.FC<PrivyAuthBridgeProps> = ({
  appId,
  onSync,
  actionsRef,
}) => {
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ['google', 'email'],
        defaultChain: monadTestnet,
        supportedChains: [monadTestnet],
        appearance: {
          theme: 'light',
          accentColor: '#FF4366',
          landingHeader: 'Monadian · Monad PvP',
          loginMessage: 'Masuk dengan Google. Wallet Monad dibuat otomatis.',
        },
        embeddedWallets: {
          showWalletUIs: false,
          ethereum: {
            createOnLogin: 'users-without-wallets',
          },
        },
      }}
    >
      <PrivyInnerController onSync={onSync} actionsRef={actionsRef} />
    </PrivyProvider>
  );
};

export default PrivyAuthBridge;
