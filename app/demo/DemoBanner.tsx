"use client";

import { backendFetch } from "../backend-fetch";
import { usePrivacyStatus } from "../privacy-status";

// Always on top in the demo, so nobody mistakes it for a live camera feed
export default function DemoBanner() {
  const { status, refresh } = usePrivacyStatus();

  const reset = async () => {
    await backendFetch("/api/privacy/reset", { method: "POST" });
    void refresh();
  };

  return (
    <div className="bg-amber-100 px-4 py-2 text-sm text-amber-950 border-b border-amber-300">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p>
          <span className="font-semibold">Demo: simulated people, no cameras.</span>{" "}
          Everything runs in your browser; nothing you type is sent anywhere.
        </p>
        {status?.filmingAllowed === false ? (
          <button
            type="button"
            onClick={() => void reset()}
            className="rounded-(--rounded-corners) border border-amber-400 bg-white px-2 py-1 font-medium hover:bg-amber-50 cursor-pointer"
          >
            Reset session (turn cameras back on)
          </button>
        ) : null}
      </div>
    </div>
  );
}
