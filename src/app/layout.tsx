import type { Metadata, Viewport } from "next";
import { Literata, Noto_Sans_Telugu, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const literata = Literata({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-literata",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const telugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-telugu",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#f6f1e7",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://baaki-tu-bata.vercel.app"),
  title: "Baaki Tu Bata — One book, two friends, half each",
  description:
    "You've seen the film. Your friend has read the book. One of you is wrong. Read half of The Odyssey in English and Telugu, hear each other in your own voice, and shout Abaddham! when the film lied.",
  openGraph: {
    title: "Baaki Tu Bata — One book, two friends, half each",
    description:
      "You've seen the film. Your friend has read the book. One of you is wrong.",
    siteName: "Baaki Tu Bata",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Baaki Tu Bata",
    description: "You've seen the film. Your friend has read the book. One of you is wrong.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${literata.variable} ${jakarta.variable} ${telugu.variable}`}>
      <body>{children}</body>
    </html>
  );
}
