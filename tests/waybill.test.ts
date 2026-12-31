import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { degrees, PDFDocument, PDFName } from "pdf-lib";
import { fitWaybill } from "@/lib/shipping/fit-waybill";
import { parsePaper, paperSizes } from "@/lib/shipping/paper";
import type { OrderRow } from "@/lib/admin/orders";
import { filterOffices, initialDraft, prepare, type Draft, type Sender } from "@/lib/shipping/waybill";
import {
  calculate,
  agreementOption,
  cancelLabel,
  CarrierRefusal,
  contract,
  issue,
  labelPdf,
  payload,
  resolveAccount,
  speedyServices,
} from "@/lib/shipping/waybill-api";
import { exampleRate } from "@/lib/shipping/waybill-preview";

const order = {
  status: "confirmed",
  customer_name: "Тест Получател",
  customer_phone: "0000000000",
  total_price: 21.75,
  currency: "EUR",
  payment_method: "cash_on_delivery",
  courier: "speedy",
  delivery_type: "office",
  privateNote: "ЗАЩИТЕНА БЕЛЕЖКА",
  note: "КЛИЕНТСКА БЕЛЕЖКА",
} as OrderRow;
const city = { id: 1, name: "Тест", postCode: "0000" };
const office = { id: 35, name: "Офис", fullAddress: "Тест", isAPS: false, code: "0035" };
const branch = { city, office: { ...office, id: 12, code: "0012" } };
const sender: Sender = {
  company: "Тест ООД",
  contact: "Иван Тест",
  phone: "0000000000",
  speedy: [branch],
  econt: [branch],
};
const draft: Draft = { ...initialDraft(order), city, office, weight: "0,450" };
const account = {
  client: "123",
  user: "fixture",
  password: "fixture",
  service: 505,
  codMode: "POSTAL_MONEY_TRANSFER",
};

test("Econt selects one bank agreement, with no client number or bank details in the quote", async (t) => {
  const agreement = {
    method: "bank",
    num: "fixture",
    moneyTransfer: false,
    bankCurrency: "EUR",
    IBAN: "never-share",
  };
  const options = [agreement];
  const profile = {
    client: { id: 123, name: sender.company, phones: [sender.phone], juridicalEntity: true },
    cdPayOptions: options,
  };
  t.mock.method(globalThis, "fetch", async () => Response.json({ profiles: [profile] }));
  const settings = { ...account, client: "auto", codMode: "auto" };
  const resolved = await resolveAccount("econt", settings, true, sender.company);
  const d = { ...draft, courier: "econt" as const };
  const body = payload(d, sender, prepare(d, sender, order), resolved, true);
  assert.equal(body.label?.senderClient.name, sender.company);
  assert.equal(body.label?.services?.cdPayOptionsTemplate, "fixture");
  assert.doesNotMatch(JSON.stringify(body), /never-share|receiverClient|clientNumber|senderAgent/);
  await assert.rejects(resolveAccount("econt", settings, true, "Друга фирма"));
  options.push({ ...agreement, num: "alternative" });
  await assert.rejects(resolveAccount("econt", settings, true));
  const selected = await resolveAccount("econt", { ...settings, codMode: "alternative" }, true);
  assert.equal(selected.codMode, "alternative");
  const choice = agreementOption(selected);
  assert.equal(choice.suffix, "tive");
  assert.doesNotMatch(JSON.stringify(choice), /alternative|never-share/);
  assert.equal(
    (await resolveAccount("econt", settings, true, sender.company, choice)).codMode,
    "alternative",
  );
  options.pop();
  await assert.rejects(resolveAccount("econt", settings, true, sender.company, choice));
  agreement.moneyTransfer = true;
  await assert.rejects(resolveAccount("econt", settings, true));
});

test("comparison prices each agreement without exposing account details or choosing one", async (t) => {
  const old = process.env;
  try {
    process.env = {
      ...old,
      VERCEL_ENV: "preview",
      ECONT_API_USERNAME: "fixture",
      ECONT_API_PASSWORD: "fixture",
    };
    const options = ["reference1234", "reference9876"].map((num) => ({
      num,
      method: "bank",
      IBAN: "private",
      moneyTransfer: false,
      bankCurrency: "EUR",
    }));
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      if (url.includes("ProfileService")) {
        return Response.json({
          profiles: [
            {
              client: { id: 8, name: "Company", phones: ["0000000000"], juridicalEntity: true },
              cdPayOptions: options,
            },
          ],
        });
      }
      const body = JSON.parse(String(init.body));
      assert.equal(body.mode, "calculate");
      const totalPrice = body.label.services.cdPayOptionsTemplate === "reference1234" ? 4 : 5;
      return Response.json({ label: { totalPrice, currency: "EUR" } });
    });
    const result = await exampleRate("econt", 500, 2500, true);
    assert.equal(result.price, null);
    assert.deepEqual(result.agreements, [
      { suffix: "1234", price: "4.00 €" },
      { suffix: "9876", price: "5.00 €" },
    ]);
    assert.doesNotMatch(JSON.stringify(result), /reference|private|Company|0000000000/);
  } finally {
    process.env = old;
  }
});

test("Office search covers codes, mixed case and address fragments beyond the first 100 results", () => {
  const target = { ...office, code: undefined, id: 298, name: "МЛАДОСТ 3 (ЖК), БЛ. 378" };
  const list = [...Array(100).fill(office), target];
  for (const q of ["298", "Младост 3, бл. 378", "378 младост"]) {
    assert.deepEqual(filterOffices(list, q), [target]);
  }
  assert.deepEqual(filterOffices([office], "0035"), [office]);
  assert.equal(filterOffices(list, "").length, 101);
});

test("Speedy respects the contracted COD mode and available destination services", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json(
      url.endsWith("contract")
        ? { clients: [{ privatePerson: false, clientId: 42, clientName: "ТЕСТ ООД" }] }
        : url.endsWith("info")
          ? { cod: { hasCODAnnex: true, moneyTransferAllowed: false } }
          : { services: [{ id: 505, name: "Стандарт", extra: "private" }] },
    ),
  );
  const a = { ...account, client: "auto" };
  await assert.rejects(resolveAccount("speedy", a, true));
  await assert.rejects(resolveAccount("speedy", { ...a, codMode: "CASH" }, true, "Друга фирма"));
  const result = await resolveAccount("speedy", { ...a, codMode: "CASH" }, true, sender.company);
  assert.equal(result.client, "42");
  assert.deepEqual(await speedyServices(result, {}, {}), [{ id: 505, name: "Стандарт" }]);
  await assert.rejects(speedyServices({ ...result, service: 999 }, {}, {}));
});

test("preview comparison accepts only sample inputs and never requests creation", async (t) => {
  const old = process.env;
  const calls: string[] = [];
  try {
    process.env = {
      ...old,
      VERCEL_ENV: "preview",
      ECONT_API_USERNAME: "fixture",
      ECONT_API_PASSWORD: "fixture",
    };
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      calls.push(url);
      if (url.includes("ProfileService"))
        return Response.json({
          profiles: [
            { client: { id: 1, juridicalEntity: true, name: "Fixture", phones: ["0000000000"] } },
          ],
        });
      const body = JSON.parse(String(init.body));
      assert.equal(body.mode, "calculate");
      assert.equal(body.label.receiverClient, undefined);
      return Response.json({ label: { totalPrice: 4, currency: "EUR" } });
    });
    await assert.rejects(exampleRate("econt", 0, 2500, true));
    await assert.rejects(exampleRate("econt", 100, -1, true));
    assert.equal(calls.length, 0);
    assert.equal((await exampleRate("econt", 500, 0, false)).price, "4.00 €");
    await calculate("econt", account, { mode: "create", label: {} });
    process.env.VERCEL_ENV = "production";
    await assert.rejects(exampleRate("econt", 500, 0, false));
    assert.equal(calls.length, 3);
  } finally {
    process.env = old;
  }
});

test("new waybill has no guessed weight, recipient pays, no private text", () => {
  const d = initialDraft(order);
  assert.equal(d.weight, "");
  assert.equal(d.contents, "сувенир");
  assert.equal(d.payer, "RECIPIENT");
  assert.equal(d.cod && d.inspect, true);
  assert.doesNotMatch(JSON.stringify(d), /БЕЛЕЖКА/);
  assert.equal(initialDraft({ ...order, office_name: "Еконтомат" }).inspect, false);
});

test("Offices remain the default, locker origins are independent of recipient and inspection", () => {
  const locker = { city, office: { ...office, id: 9002, code: "17131", isAPS: true } };
  const s = { ...sender, speedy: [locker, branch], econt: [branch, locker] };
  for (const courier of ["speedy", "econt"] as const) {
    const d = { ...draft, courier, fromLocker: true };
    assert.equal(prepare({ ...d, fromLocker: false }, s, order).origin, branch);
    assert.throws(() => prepare(d, sender, order));
    assert.throws(() => prepare({ ...d, packages: 2 }, s, order));
    assert.throws(() => prepare({ ...d, weight: courier === "speedy" ? "20.01" : "51" }, s, order));
    assert.throws(() => prepare({ ...d, type: "automat", office: locker.office }, s, order));
    const info = prepare(d, s, order);
    assert.equal(info.origin, locker);
    for (const quote of [true, false]) {
      const body = payload(d, s, info, account, quote);
      if (courier === "speedy") {
        assert.equal(body.sender?.dropoffOfficeId, 9002);
        assert.equal(body.service?.additionalServices.obpd?.option, "OPEN");
        assert.equal(body.service?.additionalServices.cod?.amount, 21.75);
      } else {
        assert.equal(body.label?.senderOfficeCode, "17131");
        assert.ok(body.label && "receiverOfficeCode" in body.label);
        assert.equal(body.label.receiverOfficeCode, "0035");
        assert.equal(body.label?.payAfterAccept, true);
        assert.equal(body.label?.services?.cdAmount, 21.75);
      }
    }
  }
  assert.throws(() => prepare({ ...draft, fromLocker: true }, s, { ...order, total_price: 2001 }));
});

test("incomplete or incompatible orders cannot be issued", () => {
  for (const change of [
    { weight: "" },
    { weight: "-1" },
    { weight: "0" },
    { phone: "1" },
    { packages: 1.5 },
    { from: 3 },
    { city: null },
    { office: null },
    { type: "automat" as const, office: { ...office, isAPS: true } },
  ]) {
    assert.throws(() => prepare({ ...draft, ...change }, sender, order));
  }
  for (const change of [{ status: "cancelled" }, { currency: "BGN" }, { total_price: null }]) {
    assert.throws(() => prepare(draft, sender, { ...order, ...change }));
  }
});

test("Speedy contract sender, recipient and server COD, options and price requests", () => {
  const info = prepare(draft, sender, order);
  const created = payload(draft, sender, info, account, false);
  assert.ok("sender" in created && created.sender && created.recipient && created.service);
  assert.equal(created.sender.dropoffOfficeId, 12);
  assert.ok("pickupOfficeId" in created.recipient);
  assert.equal(created.recipient.pickupOfficeId, 35);
  assert.equal(created.content.totalWeight, 0.45);
  assert.equal(created.service.additionalServices.cod?.amount, 21.75);
  assert.equal(created.service.additionalServices.obpd?.option, "OPEN");
  const price = payload(draft, sender, info, account, true);
  assert.ok(price.service && "serviceIds" in price.service);
  assert.deepEqual(price.service.serviceIds, [505]);
  assert.doesNotMatch(JSON.stringify(price), /Тест Получател/);
});

test("Econt uses office codes with leading zeros and a confirmed bank template", () => {
  const d = { ...draft, courier: "econt" as const };
  const info = prepare(d, sender, order);
  assert.throws(() => payload(d, sender, info, { ...account, codMode: "" }, false));
  const a = { ...account, codMode: "template" };
  const label = payload(d, sender, info, a, false).label;
  assert.equal(label?.senderOfficeCode, "0012");
  assert.ok(label && "receiverOfficeCode" in label);
  assert.equal(label.receiverOfficeCode, "0035");
  assert.equal(label?.services?.cdPayOptionsTemplate, "template");
  assert.equal(label?.services?.cdAmount, 21.75);
  assert.equal(payload(d, sender, info, a, true).mode, "calculate");
});

test("prepaid address shipments omit office and COD", () => {
  for (const courier of ["speedy", "econt"] as const) {
    const d = { ...draft, courier, type: "address" as const, address: "Тест 100", cod: false };
    const body = payload(d, sender, prepare(d, sender, order), { ...account, codMode: "" }, false);
    assert.doesNotMatch(JSON.stringify(body), /pickupOfficeId|receiverOfficeCode|cdAmount|"cod"/);
    assert.match(JSON.stringify(body), /Тест 100/);
  }
});

test("preview never enables production even with a complete contract", () => {
  const old = process.env;
  try {
    process.env = {
      ...old,
      VERCEL_ENV: "preview",
      WAYBILL_ECONT_ENABLED: "true",
      WAYBILL_ECONT_USER: "fixture",
      WAYBILL_ECONT_PASSWORD: "fixture",
      WAYBILL_ECONT_CLIENT: "fixture",
    };
    assert.equal(contract("econt"), null);
    process.env.VERCEL_ENV = "production";
    assert.ok(contract("econt"));
    process.env.ECONT_API_USERNAME = "fixture";
    process.env.ECONT_API_PASSWORD = "fixture";
    process.env.WAYBILL_ECONT_ENABLED = "store";
    assert.equal(contract("econt")?.codMode, "auto");
    process.env.VERCEL_ENV = "preview";
    assert.equal(contract("econt"), null);
  } finally {
    process.env = old;
  }
});

test("A6 is the default, A4 is optional and both print samples have exact paper dimensions", async () => {
  assert.equal(parsePaper(null), "A6");
  assert.equal(parsePaper("A4"), "A4");
  assert.equal(parsePaper("letter"), null);
  for (const paper of ["A6", "A4"] as const) {
    const pdf = await PDFDocument.load(readFileSync("public/print/waybill-test-" + paper + ".pdf"));
    const { width, height } = pdf.getPage(0).getSize();
    assert.deepEqual(
      [width, height].map((v) => Math.round((v * 25.4) / 72)),
      paperSizes[paper],
    );
  }
});

test("A6 isolates a single Econt form, retaining full sheets with additional content", async () => {
  const doc = await PDFDocument.create();
  for (const extra of ["", " 0 0 m 100 100 l S"]) {
    const page = doc.addPage([842, 595]);
    const form = doc.context.flateStream("1 1 270 250 re S", {
      Type: "XObject",
      Subtype: "Form",
      BBox: [0, 255.12, 283.46, 0],
      Resources: {},
    });
    page.node.set(PDFName.Resources, doc.context.obj({ XObject: { TPL1: doc.context.register(form) } }));
    const ops = "2 J\n0.57 w\nq 1.0000 0 0 1.0000 8.50 320.32 cm\n/TPL1 Do Q\n" + extra;
    page.node.set(PDFName.Contents, doc.context.register(doc.context.flateStream(ops)));
  }
  const original = new Uint8Array(await doc.save()).buffer;
  const result = await PDFDocument.load(await fitWaybill(original, "A6"));
  assert.deepEqual(
    result.getPages().map((p) => Math.round((p.getWidth() * 25.4) / 72)),
    [105, 148],
  );
});

test("demo credentials stay on the Econt demo host for issue, PDF and cancellation", async (t) => {
  const demo = { ...account, sandbox: "econt-demo" as const };
  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL) => {
    const url = new URL(input);
    assert.equal(url.origin, "https://demo.econt.com");
    paths.push(url.pathname);
    if (url.pathname.endsWith("getShipmentStatuses.json"))
      return Response.json({
        shipmentStatuses: [
          {
            status: {
              shipmentNumber: "123",
              pdfURL: "https://ee.econt.com/api_export.php",
            },
          },
        ],
      });
    if (url.pathname.endsWith("deleteLabels.json"))
      return Response.json({ results: [{ shipmentNum: "123" }] });
    return Response.json({ label: { shipmentNumber: "123" } });
  });
  const { shipment } = await issue("econt", demo, {});
  await assert.rejects(labelPdf("econt", demo, shipment, []), /invalid PDF link/);
  await cancelLabel("econt", demo, shipment);
  await assert.rejects(issue("speedy", demo, {}), /Wrong carrier/);
  assert.equal(paths.length, 3);
  assert.ok(paths.every((path) => path.startsWith("/ee/services/Shipments/")));
});

test("resizing preserves all pages, crop origins and rotated orientations", async () => {
  const doc = await PDFDocument.create();
  for (const rotation of [0, 90]) {
    const page = doc.addPage([600, 900]);
    page.setCropBox(15, 35, 550, 810);
    page.setRotation(degrees(rotation));
    page.drawText("TEST", { x: 25, y: 50 });
  }
  const file = new Uint8Array(await doc.save()).buffer;
  for (const size of ["A6", "A4"] as const) {
    const result = await PDFDocument.load(await fitWaybill(file, size));
    assert.equal(result.getPageCount(), 2);
    assert.deepEqual(
      result.getPages().map((p) => p.getRotation().angle),
      [0, 90],
    );
    for (const page of result.getPages()) {
      const { width, height } = page.getSize();
      assert.deepEqual(
        [width, height].map((v) => Math.round((v * 25.4) / 72)),
        paperSizes[size],
      );
    }
  }
});

test("Speedy quote, issue, print A6, reprint A4 and cancel use separate calls", async (t) => {
  const native = await PDFDocument.create();
  native.addPage([283, 417]).drawText("Demo");
  const file = new Uint8Array(await native.save());
  const calls: string[] = [];
  const papers: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push(url.split("/v1/")[1]);
    if (url.endsWith("/calculate"))
      return Response.json({ calculations: [{ price: { total: 4.5, currency: "EUR" } }] });
    if (url.endsWith("/shipment")) return Response.json({ id: "44", parcels: [{ id: "45" }] });
    if (url.endsWith("/print")) {
      const body = JSON.parse(String(init.body));
      papers.push(body.paperSize);
      assert.equal(body.parcels[0].parcel.id, "45");
      return new Response(file);
    }
    return Response.json({});
  });
  assert.equal(await calculate("speedy", account, {}), "4.50 €");
  const { shipment, parcels } = await issue("speedy", account, {});
  assert.equal(shipment, "44");
  const result = await PDFDocument.load(await labelPdf("speedy", account, shipment, parcels));
  const { width, height } = result.getPage(0).getSize();
  assert.deepEqual(
    [width, height].map((v) => Math.round((v * 25.4) / 72)),
    [105, 148],
  );
  await labelPdf("speedy", account, shipment, parcels, "A4");
  assert.deepEqual(papers, ["A6", "A4"]);
  await cancelLabel("speedy", account, shipment);
  assert.deepEqual(calls, ["calculate", "shipment", "print", "print", "shipment/cancel"]);
});

test("Econt prints only the matching official PDF and validates cancellation", async (t) => {
  const original = readFileSync("public/print/waybill-test-A4.pdf");
  let link = "https://ee.econt.com/api_export.php";
  t.mock.method(globalThis, "fetch", async (url: string | URL) => {
    if (url instanceof URL) {
      assert.equal(url.host, "ee.econt.com");
      return new Response(original);
    }
    if (url.endsWith("getShipmentStatuses.json"))
      return Response.json({ shipmentStatuses: [{ status: { shipmentNumber: "789", pdfURL: link } }] });
    if (url.endsWith("deleteLabels.json")) return Response.json({ results: [{ shipmentNum: "789" }] });
    return Response.json({ label: { shipmentNumber: "789", totalPrice: 3, currency: "EUR" } });
  });
  assert.equal(await calculate("econt", account, {}), "3.00 €");
  assert.equal((await issue("econt", account, {})).shipment, "789");
  const small = await PDFDocument.load(await labelPdf("econt", account, "789", []));
  assert.equal(Math.round((small.getPage(0).getWidth() * 25.4) / 72), 105);
  assert.deepEqual(Buffer.from(await labelPdf("econt", account, "789", [], "A4")), original);
  assert.deepEqual(Buffer.from(await labelPdf("econt", account, "789", [], "A6", true)), original);
  await assert.rejects(labelPdf("econt", account, "700", []));
  link = "https://example.org/pdf";
  await assert.rejects(labelPdf("econt", account, "789", []));
  await cancelLabel("econt", account, "789");
});

test("only explicit refusals release the reservation, unknown responses do not", async (t) => {
  let fail = false;
  t.mock.method(globalThis, "fetch", async () => {
    if (fail) throw new Error("timeout");
    return Response.json({ error: { code: 1 } });
  });
  await assert.rejects(issue("speedy", account, {}), CarrierRefusal);
  fail = true;
  await assert.rejects(issue("speedy", account, {}), /timeout/);
  const sql = readFileSync("supabase/order_waybills.sql", "utf8");
  assert.match(sql, /unique index[\s\S]*where state in \('creating','issued','cancelling'\)/);
  assert.match(sql, /revoke all[\s\S]*from public, anon, authenticated/);
});
