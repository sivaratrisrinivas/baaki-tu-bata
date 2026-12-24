import book from "../../data/speckled-band.json";
import { ReaderApp } from "@/components/ReaderApp";

function paragraphsOf(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

export default function Home() {
  const part = book.parts.find((p) => p.number === 1);
  const paragraphs = paragraphsOf(part?.text ?? "");
  return <ReaderApp paragraphs={paragraphs} />;
}
