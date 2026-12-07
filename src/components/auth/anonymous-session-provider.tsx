"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { createClient } from "@/lib/supabase/client";

type SessionStatus = "error" | "loading" | "ready";

type AnonymousSessionContextValue = {
  error: string | null;
  status: SessionStatus;
};

type BootstrapResult = Omit<AnonymousSessionContextValue, "status"> & {
  status: Exclude<SessionStatus, "loading">;
};

const AnonymousSessionContext =
  createContext<AnonymousSessionContextValue | null>(null);

async function bootstrapAnonymousSession(): Promise<BootstrapResult> {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      return { error: null, status: "ready" };
    }

    const {
      data: { user: anonymousUser },
      error,
    } = await supabase.auth.signInAnonymously();

    if (error || !anonymousUser) {
      if (process.env.NODE_ENV === "development") {
        console.error("Anonymous Supabase sign-in failed.");
      }

      return {
        error: "Unable to establish an anonymous session. Please try again.",
        status: "error",
      };
    }

    return { error: null, status: "ready" };
  } catch {
    if (process.env.NODE_ENV === "development") {
      console.error("Supabase authentication is not configured correctly.");
    }

    return {
      error: "Supabase is not configured for this environment.",
      status: "error",
    };
  }
}

export function AnonymousSessionProvider({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const [state, setState] = useState<AnonymousSessionContextValue>({
    error: null,
    status: "loading",
  });
  const bootstrapPromise = useRef<Promise<BootstrapResult> | null>(null);

  useEffect(() => {
    let isMounted = true;

    bootstrapPromise.current ??= bootstrapAnonymousSession();

    void bootstrapPromise.current.then((result) => {
      if (isMounted) {
        setState(result);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <AnonymousSessionContext.Provider value={state}>
      {children}
    </AnonymousSessionContext.Provider>
  );
}

export function useAnonymousSession() {
  const context = useContext(AnonymousSessionContext);

  if (!context) {
    throw new Error(
      "useAnonymousSession must be used within an AnonymousSessionProvider.",
    );
  }

  return context;
}
