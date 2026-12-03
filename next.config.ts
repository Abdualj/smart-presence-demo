import type { NextConfig } from "next";
import { getLanAddresses } from "./lan-address";

const nextConfig: NextConfig = {
  // The app runs only on this computer; phones on the same Wi-Fi open it
  // through its network address (QR code on /qr). The dev server blocks its
  // scripts for any address not listed here, so allow the private network
  // ranges (home/school Wi-Fi, phone hotspots: the address changes whenever
  // the computer switches network) plus this computer's current addresses.
  // Next.js matches these patterns per dot-separated part.
  allowedDevOrigins: ["10.*.*.*", "172.*.*.*", "192.168.*.*", ...getLanAddresses()],
};

export default nextConfig;
