import { NextResponse } from "next/server";
import { loadAnnouncement } from "@/lib/announcements/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return NextResponse.json(
      { settings: await loadAnnouncement() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Съобщенията временно не могат да бъдат проверени." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
