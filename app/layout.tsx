import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import CameraStatusBanner from "./CameraStatusBanner";
import { SocketProvider } from "./SocketProvider";
import { DEMO } from "./demo/config";
import DemoBanner from "./demo/DemoBanner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Smart Human Presence Digital Twin",
  description:
    "A digital twin for monitoring human presence in smart environments",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SocketProvider>
          {DEMO ? <DemoBanner /> : null}
          <CameraStatusBanner />
          {children}
        </SocketProvider>
      </body>
    </html>
  );
}
