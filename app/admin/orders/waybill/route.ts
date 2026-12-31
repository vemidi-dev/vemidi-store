import { isUuid } from "@/lib/is-uuid";
import { environment, waybillAdmin } from "@/lib/shipping/waybill-server";
import { contract, labelPdf } from "@/lib/shipping/waybill-api";
import { parsePaper } from "@/lib/shipping/paper";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!isUuid(id) || environment !== "production") return new Response(null, { status: 404, headers });
  const session = await waybillAdmin().catch(() => null);
  if (!session) return new Response(null, { status: 403, headers });
  const paper = parsePaper(url.searchParams.get("paper"));
  if (!paper) return new Response("Изберете A6 или A4.", { status: 400, headers });
  try {
    const { data } = await session.db
      .from("order_waybills")
      .select("courier,shipment,parcels")
      .eq("id", id)
      .eq("state", "issued")
      .single();
    const account = data && contract(data.courier);
    if (!account) return new Response(null, { status: 404, headers });
    const original = url.searchParams.get("original") === "1";
    const file = await labelPdf(data.courier, account, data.shipment, data.parcels, paper, original);
    const disposition = url.searchParams.has("download") ? "attachment" : "inline";
    return new Response(file, {
      headers: {
        ...headers,
        "Content-Type": "application/pdf",
        "Content-Disposition":
          disposition +
          '; filename="waybill-' +
          data.shipment +
          "-" +
          (original ? "original" : paper) +
          '.pdf"',
      },
    });
  } catch {
    return new Response("PDF файлът е недостъпен. Опитайте повторен печат от същата товарителница.", {
      status: 502,
      headers,
    });
  }
}
