import type { NextConfig } from "next";
import { getLanAddresses } from "./lan-address";

// Portfolio demo: a static site (out/) with the fake backend inside, no server.
// NEXT_PUBLIC_BASE_PATH is for a host that serves it under a sub-path, e.g.
// GitHub Pages at https://<user>.github.io/<repo> -> NEXT_PUBLIC_BASE_PATH=/<repo>
const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  // The app runs only on this computer; phones on the same Wi-Fi open it
  // through its network address. The dev server blocks its
  // scripts for any address not listed here, so allow the private network
  // ranges (home/school Wi-Fi, phone hotspots: the address changes whenever
  // the computer switches network) plus this computer's current addresses.
  // Next.js matches these patterns per dot-separated part.
  allowedDevOrigins: ["10.*.*.*", "172.*.*.*", "192.168.*.*", ...getLanAddresses()],
  ...(DEMO
    ? {
        output: "export",
        // /map -> map/index.html, which every static host serves
        trailingSlash: true,
        basePath: BASE_PATH,
      }
    : {}),
};

export default nextConfig;
