import { getSafePart } from "@/lib/book";
import { HomeBookClient } from "@/components/HomeBookClient";

export default function Home() {
  const part1 = getSafePart(1);
  return (
    <HomeBookClient
      partTitle={part1.title}
      paragraphs={part1.paragraphs}
    />
  );
}
