import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./console.css";
import "./intelligence.css";

export const metadata: Metadata = {
  title: { default: "ORBIT AI · Maritime Intelligence", template: "%s · ORBIT AI" },
  description: "Predictive maritime operations, vessel ETA, port risk, and network disruption simulation in a transparent research replay.",
  icons: { icon: "/orbit.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
