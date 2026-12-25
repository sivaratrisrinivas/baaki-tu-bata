import type { Metadata } from "next";
import { Archivo_Black, Libre_Baskerville, Ramabhadra } from "next/font/google";
import "./globals.css";

const libreBaskerville = Libre_Baskerville({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

const archivoBlack = Archivo_Black({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

const ramabhadra = Ramabhadra({
  variable: "--font-telugu",
  subsets: ["telugu"],
  weight: "400",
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
      className={`${libreBaskerville.variable} ${archivoBlack.variable} ${ramabhadra.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
