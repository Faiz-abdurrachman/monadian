import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { Address } from 'viem';
import type { PrivyBridgeActions, PrivySyncSnapshot } from './PrivyAuthBridge';

const LazyPrivyAuthBridge = React.lazy(() => import('./PrivyAuthBridge'));

const env = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const PRIVY_APP_ID = (env.VITE_PRIVY_APP_ID || '').trim();

export interface GoogleLoginResult {
  ok: boolean;
  reason?: 'NOT_CONFIGURED' | 'NOT_READY' | 'ERROR';
  message?: string;
}

export interface MonadianAuthContextValue {
  isPrivyConfigured: boolean;
  isPrivyReady: boolean;
  isGoogleAuthenticated: boolean;
  isGoogleAuthenticating: boolean;
  googleEmail: string | null;
  googleWalletAddress: Address | null;
  loginWithGoogle: () => Promise<GoogleLoginResult>;
  logoutGoogle: () => Promise<void>;
  exportGoogleWallet: () => Promise<boolean>;
}

const DEFAULT_AUTH_CONTEXT: MonadianAuthContextValue = {
  isPrivyConfigured: false,
  isPrivyReady: true,
  isGoogleAuthenticated: false,
  isGoogleAuthenticating: false,
  googleEmail: null,
  googleWalletAddress: null,
  loginWithGoogle: async () => ({ ok: false, reason: 'NOT_CONFIGURED' }),
  logoutGoogle: async () => {},
  exportGoogleWallet: async () => false,
};

const MonadianAuthContext = createContext<MonadianAuthContextValue>(DEFAULT_AUTH_CONTEXT);

export const useMonadianAuth = (): MonadianAuthContextValue => useContext(MonadianAuthContext);

class PrivyErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.warn('PrivyAuthBridge isolated error (Classic Wallet & Solo remain active):', error);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export const AuthBridgeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isPrivyConfigured = PRIVY_APP_ID.length > 0;
  const actionsRef = useRef<PrivyBridgeActions | null>(null);

  const [snapshot, setSnapshot] = useState<PrivySyncSnapshot>({
    isReady: !isPrivyConfigured,
    isAuthenticated: false,
    email: null,
    walletAddress: null,
  });
  const [isGoogleAuthenticating, setIsGoogleAuthenticating] = useState<boolean>(false);

  const handleSync = useCallback((next: PrivySyncSnapshot) => {
    setSnapshot((prev) => {
      if (
        prev.isReady === next.isReady &&
        prev.isAuthenticated === next.isAuthenticated &&
        prev.email === next.email &&
        prev.walletAddress === next.walletAddress
      ) {
        return prev;
      }
      return next;
    });
    if (next.walletAddress || !next.isAuthenticated) {
      setIsGoogleAuthenticating(false);
    }
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<GoogleLoginResult> => {
    if (!isPrivyConfigured) {
      return { ok: false, reason: 'NOT_CONFIGURED' };
    }
    if (!actionsRef.current) {
      return { ok: false, reason: 'NOT_READY' };
    }
    setIsGoogleAuthenticating(true);
    try {
      await actionsRef.current.loginWithGoogle();
      return { ok: true };
    } catch (err: any) {
      setIsGoogleAuthenticating(false);
      return {
        ok: false,
        reason: 'ERROR',
        message: err?.message || 'Google login error',
      };
    }
  }, [isPrivyConfigured]);

  const logoutGoogle = useCallback(async () => {
    setIsGoogleAuthenticating(false);
    if (actionsRef.current) {
      await actionsRef.current.logoutGoogle().catch(() => {});
    }
    setSnapshot((prev) => ({
      ...prev,
      isAuthenticated: false,
      email: null,
      walletAddress: null,
    }));
  }, []);

  const exportGoogleWallet = useCallback(async (): Promise<boolean> => {
    if (!actionsRef.current) return false;
    try {
      return await actionsRef.current.exportGoogleWallet();
    } catch {
      return false;
    }
  }, []);

  const contextValue = useMemo<MonadianAuthContextValue>(
    () => ({
      isPrivyConfigured,
      isPrivyReady: snapshot.isReady,
      isGoogleAuthenticated: snapshot.isAuthenticated,
      isGoogleAuthenticating,
      googleEmail: snapshot.email,
      googleWalletAddress: snapshot.walletAddress,
      loginWithGoogle,
      logoutGoogle,
      exportGoogleWallet,
    }),
    [
      isPrivyConfigured,
      snapshot.isReady,
      snapshot.isAuthenticated,
      isGoogleAuthenticating,
      snapshot.email,
      snapshot.walletAddress,
      loginWithGoogle,
      logoutGoogle,
      exportGoogleWallet,
    ]
  );

  return (
    <MonadianAuthContext.Provider value={contextValue}>
      {isPrivyConfigured && (
        <PrivyErrorBoundary>
          <React.Suspense fallback={null}>
            <LazyPrivyAuthBridge
              appId={PRIVY_APP_ID}
              onSync={handleSync}
              actionsRef={actionsRef}
            />
          </React.Suspense>
        </PrivyErrorBoundary>
      )}
      {children}
    </MonadianAuthContext.Provider>
  );
};
