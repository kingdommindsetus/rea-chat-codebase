import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "REA Chat", description: "Astra workspace for authorized reverse engineering and coding plans." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

