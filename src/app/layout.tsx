import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "FrameDeck",
  description:
    "Save pose inspiration, auto-tag photos, plan lighting notes, and check off shots on location.",
};

export const viewport: Viewport = {
  themeColor: "#FAFAFA",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={outfit.variable}>
      <body className="font-sans bg-zinc-50 text-zinc-950 antialiased selection:bg-yellow-300 selection:text-zinc-950">
        {children}
      </body>
    </html>
  );
}