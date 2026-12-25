"use client";

import { useCallback, useEffect, useState } from "react";
import type { BackendState, PrivacyStatus } from "./backend-contracts";
import { backendFetch } from "./backend-fetch";
import { useSocket } from "./SocketProvider";

const POLL_MS = 1000;

// Kill switch status for every page, logged in or not. Live from state:update
// when the socket is connected, plus polling GET /api/privacy so it still
// works when the socket is down (e.g. after logout).
export function usePrivacyStatus() {
  const socket = useSocket();
  const [status, setStatus] = useState<PrivacyStatus | null>(null);
  const [reachable, setReachable] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await backendFetch("/api/privacy", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(String(response.status));
      setStatus((await response.json()) as PrivacyStatus);
      setReachable(true);
    } catch {
      setReachable(false);
    }
  }, []);

  useEffect(() => {
    const handleState = (state: BackendState) => {
      if (state.privacy) {
        setStatus(state.privacy);
        setReachable(true);
      }
    };
    socket.on("state:update", handleState);

    const poll = () => void refresh();
    const timer = window.setInterval(poll, POLL_MS);
    const first = window.setTimeout(poll, 0);

    return () => {
      socket.off("state:update", handleState);
      window.clearInterval(timer);
      window.clearTimeout(first);
    };
  }, [refresh, socket]);

  return { status, reachable, refresh };
}

export async function declineFilming() {
  const response = await backendFetch("/api/privacy/decline", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: "web" }),
  });
  if (!response.ok) throw new Error(`Decline failed (${response.status})`);
  return (await response.json()) as PrivacyStatus;
}
