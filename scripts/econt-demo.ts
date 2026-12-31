import { mkdirSync, writeFileSync } from "node:fs";
import { cancelLabel, issue, labelPdf, payload, type Contract } from "../lib/shipping/waybill-api";
import { prepare, type Draft } from "../lib/shipping/waybill";
import { fitWaybill } from "../lib/shipping/fit-waybill";

const user = process.env.ECONT_DEMO_LOGIN;
const password = process.env.ECONT_DEMO_PASS;
if (!user || !password || process.env.VERCEL)
  throw new Error("Run locally with the public Econt demo account.");
const account: Contract = { user, password, sandbox: "econt-demo", client: "", service: 0, codMode: "" };
const city = { name: "Пловдив", postCode: "4000", id: 1 };
const office = { name: "Пловдив Беласица", fullAddress: "", isAPS: false, code: "4002", id: 1 };
const origin = {
  city: { ...city, name: "София", postCode: "1000" },
  office: { ...office, name: "София Аксаков", code: "1107" },
};
const sender = {
  company: "Тестова фирма ДЕМО",
  contact: "Тест Подател",
  phone: "0880000000",
  econt: [origin],
  speedy: [],
};
const draft: Draft = {
  courier: "econt",
  type: "office",
  from: 0,
  city,
  office,
  name: "Тест Получател",
  phone: "0890000000",
  address: "",
  weight: "0.5",
  packages: 1,
  contents: "ТЕСТ сувенир",
  cod: false,
  inspect: true,
  payer: "RECIPIENT",
};
const details = prepare(draft, sender, { status: "confirmed", total_price: 25, currency: "EUR" });
const body = payload(draft, sender, details, account, false);
const directory = "tmp-econt-demo";
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  if (url.origin !== "https://demo.econt.com" || !url.pathname.startsWith("/ee/"))
    throw Error("Non-demo URL blocked");
  const res = await nativeFetch(input, { ...init, redirect: "error" });
  console.log("Demo", url.pathname, res.status);
  return res;
};
async function run() {
  const check = await fetch(
    "https://demo.econt.com/ee/services/Shipments/LabelService.createLabel.json",
    {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(user + ":" + password).toString("base64"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...body, mode: "validate" }),
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!check.ok) throw Error("Demo validation failed");
  const valid = await check.json();
  if (valid.error || valid.type || valid.label?.shipmentNumber)
    throw Error("Unexpected validation response");
  console.log("Validation OK");
  if (!process.argv.includes("--roundtrip")) return;
  mkdirSync(directory, { recursive: true });
  const { shipment } = await issue("econt", account, body);
  console.log("Demo shipment created");
  try {
    const original = await labelPdf("econt", account, shipment, [], "A6", true);
    writeFileSync(directory + "/original.pdf", new Uint8Array(original));
    for (const size of ["A6", "A4"] as const) {
      const file = await fitWaybill(original, size);
      writeFileSync(directory + "/" + size + ".pdf", new Uint8Array(file));
    }
  } finally {
    await cancelLabel("econt", account, shipment);
    console.log("Demo cancellation confirmed");
  }
}
run().catch(() => {
  console.error("Demo failed. Check the last completed operation before retrying.");
  process.exitCode = 1;
});
