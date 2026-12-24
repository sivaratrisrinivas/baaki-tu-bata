import type { Metadata } from "next";
import { Literata, Noto_Sans_Telugu, Source_Sans_3 } from "next/font/google";
import "./globals.css";

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
});

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
});

const telugu = Noto_Sans_Telugu({
  variable: "--font-telugu",
  subsets: ["telugu"],
  weight: ["400", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://baaki-tu-bata.vercel.app"),
  title: "Baaki Tu Bata",
  description: "One book, two friends, half each.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${literata.variable} ${sourceSans.variable} ${telugu.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
