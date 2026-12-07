"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export type LobbyConnectionStatus = "connecting" | "live" | "offline";

const REFRESH_DEBOUNCE_MS = 150;
const FALLBACK_POLL_INTERVAL_MS = 10_000;

/**
 * Keeps the lobby page in sync with the database.
 *
 * The database broadcasts an empty "lobby_changed" event on the private topic
 * `lobby:<id>` whenever the lobby or its seats change; the page then refetches
 * its server-rendered data. While the channel is not connected, the page falls
 * back to slow polling so nobody is stuck on a stale turn.
 */
export function useLobbyRealtime(lobbyId: string, enabled: boolean) {
  const router = useRouter();
  const [status, setStatus] = useState<LobbyConnectionStatus>("connecting");
  const refreshTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let isActive = true;
    let hasConnectedBefore = false;

    function scheduleRefresh() {
      if (refreshTimer.current !== null) {
        window.clearTimeout(refreshTimer.current);
      }

      refreshTimer.current = window.setTimeout(() => {
        refreshTimer.current = null;
        router.refresh();
      }, REFRESH_DEBOUNCE_MS);
    }

    const supabase = createClient();
    const channel = supabase.channel(`lobby:${lobbyId}`, {
      config: { private: true },
    });

    channel.on("broadcast", { event: "lobby_changed" }, scheduleRefresh);

    void supabase.realtime.setAuth().then(() => {
      if (!isActive) {
        return;
      }

      channel.subscribe((channelStatus) => {
        if (!isActive) {
          return;
        }

        if (channelStatus === "SUBSCRIBED") {
          setStatus("live");

          // Anything that happened while disconnected was missed.
          if (hasConnectedBefore) {
            scheduleRefresh();
          }

          hasConnectedBefore = true;
          return;
        }

        setStatus("offline");
      });
    });

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        scheduleRefresh();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isActive = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);

      if (refreshTimer.current !== null) {
        window.clearTimeout(refreshTimer.current);
        refreshTimer.current = null;
      }

      void supabase.removeChannel(channel);
    };
  }, [enabled, lobbyId, router]);

  useEffect(() => {
    if (!enabled || status === "live") {
      return;
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, FALLBACK_POLL_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [enabled, router, status]);

  return enabled ? status : null;
}
