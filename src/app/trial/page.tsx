import { getSafePart } from "@/lib/book";
import { DHARNA_LINES, DHARNA_PLACARDS, fillLine } from "@/lib/dharna";
import { TrialClient } from "@/components/TrialClient";

export const metadata = {
  title: "90-Second Solo Trial · Baaki Tu Bata",
  description: "Experience Baaki Tu Bata alone in 90 seconds. No login, no second phone.",
};

const PART1_EXCERPT = [
  "Early one April morning, a young woman in a thick black veil arrived at Baker Street, shaking from head to foot — not from cold, she told Holmes, but from sheer terror.",
  "Her name was Helen Stoner, and she lived at Stoke Moran with her stepfather, Dr. Grimesby Roylott, a violent man with a fierce, uncontrollable temper.",
  "Years ago, Roylott practised medicine in Calcutta, where in a fit of rage he beat his native butler to death and spent a long term in prison before returning to England.",
  "He controlled the fortune left by Helen's late mother, under a will that gave each daughter a yearly income if she married. On his overgrown grounds, a cheetah and a baboon wandered completely free.",
];

export default function TrialPage() {
  const part1 = getSafePart(1);
  const fill = { name: "You", part: "3", friend: "Ravi" };
  const notes = DHARNA_LINES.map((line) => ({
    id: line.id,
    stage: line.stage,
    speaker: line.speaker,
    text: fillLine(line.text, fill),
  }));
  const placards = DHARNA_PLACARDS.map((p) => fillLine(p, fill));

  return (
    <TrialClient
      partTitle={part1?.title ?? "A frightened visitor"}
      excerpt={PART1_EXCERPT}
      notes={notes}
      placards={placards}
    />
  );
}
