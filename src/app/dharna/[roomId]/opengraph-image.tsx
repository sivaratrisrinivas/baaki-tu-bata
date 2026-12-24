import { ImageResponse } from "next/og";
import { publicDharnaFromRoom } from "@/lib/dharna";
import { getRoom } from "@/lib/supabase";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  let stalledName = "Friend";
  let part = 1;
  try {
    const room = await getRoom(roomId);
    if (room) {
      const view = publicDharnaFromRoom(room);
      stalledName = view.stalledName;
      part = view.part;
    }
  } catch {
    // Keep the generic card if the room cannot be loaded.
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#e7c98a",
          color: "#2a211c",
          padding: "64px 72px",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 4, color: "#7a3b2e" }}>
          BAAKI TU BATA · DHARNA
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: 72, lineHeight: 1.05 }}>
            {stalledName}, Part {part} is waiting
          </div>
          <div style={{ display: "flex", fontSize: 36, color: "#5c241c" }}>
            Characters are on dharna. Baaki eppudu cheptav?
          </div>
        </div>
        <div style={{ display: "flex", gap: 18 }}>
          <div
            style={{
              display: "flex",
              background: "#f6e7c1",
              border: "3px solid #6b3a28",
              padding: "14px 22px",
              fontSize: 28,
              transform: "rotate(-3deg)",
            }}
          >
            Part {part} open jeyi!
          </div>
          <div
            style={{
              display: "flex",
              background: "#f6e7c1",
              border: "3px solid #6b3a28",
              padding: "14px 22px",
              fontSize: 28,
              transform: "rotate(2deg)",
            }}
          >
            Bookmark kaadu, nyaayam kaavale!
          </div>
        </div>
      </div>
    ),
    size,
  );
}
