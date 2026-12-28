import assert from "node:assert/strict";
import test from "node:test";
import { parseOrderNote, NOTE_LIMIT, orderNoteLoadError } from "@/lib/admin/order-note";
import { buildOrdersCsv, type OrderRow } from "@/lib/admin/orders";

const id = "d594ddce-2fb5-49e0-859d-9ff91e752b9d";

test("only missing tables prompt the administrator to apply SQL", () => {
  assert.match(orderNoteLoadError("PGRST205"), /order_admin_notes\.sql/);
  assert.match(orderNoteLoadError("42501"), /права/);
  assert.doesNotMatch(orderNoteLoadError("500"), /\.sql/);
});

test("private comments keep line breaks, blank input clears only this order", () => {
  assert.deepEqual(parseOrderNote(id, "  потвърдено\nв петък "), {
    order_id: id, body: "потвърдено\nв петък",
  });
  assert.deepEqual(parseOrderNote(id, "  "), { order_id: id, body: "" });
  assert.equal(parseOrderNote("invalid", "text"), null);
  assert.equal(parseOrderNote(id, "x".repeat(NOTE_LIMIT + 1)), null);
});

test("CSV note contains only the customer's message", () => {
  const order = {
    id, created_at: "2026-12-01T10:00:00Z", status: "new", total_price: null,
    note: "Клиентски текст", privateNote: "Личен текст", raw_payload: {},
  } as OrderRow;
  const csv = buildOrdersCsv([order], ["note"]);
  assert.match(csv, /Клиентски текст/);
  assert.doesNotMatch(csv, /Личен текст/);
});
