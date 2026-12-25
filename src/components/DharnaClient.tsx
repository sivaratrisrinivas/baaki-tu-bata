"use client";

import type { DharnaStage } from "@/lib/dharna";
import { DharnaBroadsheet, type BroadsheetNote } from "./DharnaBroadsheet";

export function DharnaClient({
  roomId,
  stalledName,
  waitingName,
  part,
  initialStage,
  notes,
  placards,
}: {
  roomId: string;
  stalledName: string;
  waitingName: string;
  part: number;
  initialStage: DharnaStage;
  stalledHours: number;
  finished: boolean;
  notes: BroadsheetNote[];
  placards: string[];
}) {
  return (
    <DharnaBroadsheet
      roomId={roomId}
      stalledName={stalledName}
      waitingName={waitingName}
      part={part}
      initialStage={initialStage}
      notes={notes}
      placards={placards}
      ctaLabel={`Open Part ${part}`}
      ctaHref="/"
      showWhatsApp
      footerLink={{ label: "90s solo demo", href: "/trial" }}
    />
  );
}
