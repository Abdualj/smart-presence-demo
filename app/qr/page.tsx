"use client";

import QRCode from "qrcode";
import { useEffect, useState, useSyncExternalStore } from "react";

// Put this page on a screen next to the check-in zone. Phones on the same
// Wi-Fi scan the code to open the login page. Nothing is
// published: the code points to this computer's network address. Opened here
// as "localhost", the page asks the app for that address (/api/lan-address),
// because "localhost" on a phone is the phone itself. NEXT_PUBLIC_APP_URL
// overrides it.
const CONFIGURED_APP_URL = process.env.NEXT_PUBLIC_APP_URL;

const subscribe = () => () => {};
const getBrowserAppUrl = () => window.location.origin;
const getServerAppUrl = () => "";

const isLocalhostUrl = (url: string) =>
  /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url);

// Same protocol and port, with this computer's network address as the host
function useNetworkAppUrl(browserAppUrl: string) {
  const [networkUrl, setNetworkUrl] = useState<string | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const needed = !CONFIGURED_APP_URL && isLocalhostUrl(browserAppUrl);

  useEffect(() => {
    if (!needed) return;
    let cancelled = false;
    fetch("/api/lan-address", { cache: "no-store" })
      .then((response) => response.json() as Promise<{ addresses?: string[] }>)
      .then(({ addresses }) => {
        if (cancelled) return;
        const ip = addresses?.[0];
        if (!ip) {
          setLookupFailed(true);
          return;
        }
        const url = new URL(browserAppUrl);
        url.hostname = ip;
        setNetworkUrl(url.origin);
      })
      .catch(() => {
        if (!cancelled) setLookupFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [browserAppUrl, needed]);

  return { networkUrl: needed ? networkUrl : null, lookupFailed: needed && lookupFailed };
}

function QrCode({ url, label }: { url: string; label: string }) {
  const [qr, setQr] = useState<{ url: string; svg: string } | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toString(url, { type: "svg", margin: 1, width: 220 })
      .then((svg) => {
        if (!cancelled) setQr({ url, svg });
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <figure className="flex flex-col items-center gap-2">
      {qr && qr.url === url ? (
        <div
          className="w-[220px] max-w-full bg-white"
          role="img"
          aria-label={`QR code: ${label}`}
          // SVG markup generated locally by the qrcode library
          dangerouslySetInnerHTML={{ __html: qr.svg }}
        />
      ) : (
        <div className="size-[220px] max-w-full bg-gray-100" />
      )}
      <figcaption className="text-center">
        <span className="block font-semibold">{label}</span>
        <span className="block break-all text-xs text-gray-500">{url}</span>
      </figcaption>
    </figure>
  );
}

export default function QrPage() {
  const browserAppUrl = useSyncExternalStore(
    subscribe,
    getBrowserAppUrl,
    getServerAppUrl,
  );
  const [editedUrl, setEditedUrl] = useState<string | null>(null);
  const { networkUrl, lookupFailed } = useNetworkAppUrl(browserAppUrl);

  const appUrl = (
    editedUrl ??
    CONFIGURED_APP_URL ??
    networkUrl ??
    browserAppUrl
  ).replace(/\/+$/, "");
  const isLocalhost = isLocalhostUrl(appUrl);

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-(--rounded-corners) p-5 shadow-lg">
        <section className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-xl font-semibold">Check in</h1>
          <p className="text-sm text-gray-600">
            Stand alone in the marked check-in zone and scan to log in.
          </p>
          {appUrl ? <QrCode url={`${appUrl}/`} label="Log in" /> : null}
        </section>

        {isLocalhost && (lookupFailed || editedUrl !== null) ? (
          <p className="mt-4 text-center text-xs text-amber-700" role="status">
            Phones can&apos;t open localhost. Connect this computer to the
            same Wi-Fi as the phones, or enter its network address below.
          </p>
        ) : null}
        {!isLocalhost ? (
          <p className="mt-4 text-center text-xs text-gray-500">
            Phones must be on the same Wi-Fi as this computer.
          </p>
        ) : null}

        <label className="mt-4 flex flex-col text-sm">
          App address
          <input
            type="url"
            value={appUrl}
            onChange={(event) => setEditedUrl(event.target.value)}
            className="border border-gray-300 rounded-(--rounded-corners) p-2"
          />
        </label>
      </div>
    </main>
  );
}
