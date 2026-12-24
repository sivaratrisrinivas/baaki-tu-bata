import { getSafePart } from "@/lib/book";
import { ReaderApp } from "@/components/ReaderApp";

export default function CheckPage() {
  const part = getSafePart(1);
  return <ReaderApp paragraphs={part.paragraphs} />;
}
