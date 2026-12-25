import type { Metadata, Viewport } from "next";
import "./globals.css";

const base = process.env.GITHUB_PAGES === "1" ? "/RandomQuest" : "";

export const metadata: Metadata = {
  title: "Random Quest",
  description: "A self-playing top-down adventure.",
  applicationName: "Random Quest",
  manifest: `${base}/manifest.webmanifest`,
  appleWebApp: {
    capable: true,
    title: "Random Quest",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: `${base}/favicon-32.png`, sizes: "32x32", type: "image/png" },
      { url: `${base}/icon-192.png`, sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: `${base}/apple-touch-icon.png`, sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#120e0a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
