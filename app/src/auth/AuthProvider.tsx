import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { readSavedSession, supabase } from "@/lib/supabase";

type AuthState = {
  session: Session | null;
  loading: boolean;
};

const AuthContext = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    let live = true;
    let latest = 0;
    // Open on the saved login at once: renewing it needs Supabase, which may be slow or down.
    void readSavedSession().then((saved) => {
      if (live && saved) setState((s) => (s.loading ? { session: saved, loading: false } : s));
    });
    // Supabase reports "no session" both when signed out and when it could not renew an expired
    // token. Only the first removes the saved login.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const turn = ++latest;
      void Promise.resolve(session ?? readSavedSession()).then((next) => {
        if (live && turn === latest) setState({ session: next, loading: false });
      });
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
