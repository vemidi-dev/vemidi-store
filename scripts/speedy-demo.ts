import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import {
  cancelLabel,
  issue,
  labelPdf,
  payload,
  speedyServices,
  calculate,
  type Contract,
} from "../lib/shipping/waybill-api";
import { prepare, type Draft } from "../lib/shipping/waybill";

// The courier hosts its fictitious customers on the live API. Never load
// production credentials here, and require separate confirmation after validation.
const out = "tmp-speedy-demo";
const api = "https://api.speedy.bg/v1/";
const nativeFetch = globalThis.fetch;
let creationAllowed = false;
const allowed = new Set([
  "client/contract",
  "client/contract/info",
  "services/destination",
  "validation/shipment",
  "calculate",
  "print",
  "shipment/cancel",
]);
globalThis.fetch = async (input, init) => {
  const path = String(input).slice(api.length);
  if (String(input) !== api + path || init?.method !== "POST") throw Error("Invalid API call");
  if (path === "shipment" && creationAllowed) creationAllowed = false;
  else if (!allowed.has(path)) throw Error("Operation not allowed");
  const r = await nativeFetch(input, { ...init, redirect: "error", signal: AbortSignal.timeout(16000) });
  console.log(path, r.status);
  if (r.headers.get("content-type")?.includes("json")) {
    const j = await r.clone().json();
    const error = j.error || j.calculations?.[0]?.error;
    if (error) console.log("Carrier error code", Number(error.code) || "unspecified");
  }
  return r;
};

function hiddenLine() {
  return new Promise<string>((resolve, reject) => {
    const stdin = process.stdin;
    if (
      !stdin.isTTY ||
      process.env.VERCEL ||
      process.env.SPEEDY_USERNAME ||
      process.env.WAYBILL_SPEEDY_USER
    )
      throw Error("Local interactive use only");
    stdin.setRawMode(true);
    stdin.resume();
    let line = "";
    const stop = () => {
      stdin.off("data", onData);
      stdin.pause();
      stdin.setRawMode(false);
      clearTimeout(timer);
    };
    const timer = setTimeout(() => {
      stop();
      reject(Error("Timed out"));
    }, 150000);
    function onData(buf: Buffer) {
      line += buf.toString();
      if (line.includes("\x03")) {
        stop();
        reject(Error("Interrupted"));
        return;
      }
      if (/[\r\n]/.test(line)) {
        stop();
        resolve(line.trim());
      }
    }
    stdin.on("data", onData);
    console.log("INPUT READY (hidden)");
  });
}

async function run() {
  console.log("Enter Speedy fictitious account username and password separated by a space.");
  const [user, password] = (await hiddenLine()).split(/\s+/);
  if (!user || !password) throw Error("Missing credentials");
  const post = async (path: string, body: object = {}) => {
    const response = await fetch(api + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userName: user, password, language: "BG", ...body }),
    });
    const data = await response.json();
    if (!response.ok || data.error) throw Error("Carrier rejected request");
    return data;
  };
  const { clients } = await post("client/contract");
  const info = await post("client/contract/info");
  const testName = (s: unknown) => typeof s === "string" && /тест|test|фиктив|demo|демо/i.test(s);
  console.log(
    "Profile flags",
    JSON.stringify(
      clients.map(
        (v: { clientId: number; clientName: string; objectName: string; privatePerson: boolean }) => ({
          business: v.privatePerson === false,
          testName: testName(v.clientName) || testName(v.objectName),
          id: !!v.clientId,
        }),
      ),
    ),
    "COD annex",
    !!info.cod?.hasCODAnnex,
  );
  if (
    !clients.length ||
    !clients.every(
      (v: { clientId: number; clientName: string; objectName: string }) =>
        Number.isSafeInteger(v.clientId) && (testName(v.clientName) || testName(v.objectName)),
    )
  )
    throw Error("Not an isolated test contract");
  const testClient =
    clients.find((v: { clientId: number }) => String(v.clientId) === user) ?? clients[0];
  const a: Contract = {
    user,
    password,
    client: String(testClient.clientId),
    service: 505,
    codMode: "CASH",
  };
  const city = { id: 1, name: "Пловдив", postCode: "4000" };
  const office = { name: "Пловдив", fullAddress: "", isAPS: false, id: 1 };
  const origin = {
    city: { ...city, name: "София", postCode: "1000" },
    office: { ...office, name: "София", id: 2 },
  };
  const sender = {
    company: "ТЕСТ",
    contact: "Тест Подател",
    phone: "0880000000",
    econt: [],
    speedy: [origin],
  };
  const draft: Draft = {
    courier: "speedy",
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
  const order = { status: "confirmed", total_price: 25, currency: "EUR" };
  const valid = new Map<boolean, object>();
  for (const cod of [false, true]) {
    const d = { ...draft, cod };
    const details = prepare(d, sender, order);
    const quote = payload(d, sender, details, a, true);
    const body = payload(d, sender, details, a, false);
    if (!quote.sender || !quote.recipient || !body.sender) throw Error("Invalid request");
    if (testClient.privatePerson) delete body.sender.contactName;
    try {
      await speedyServices(a, quote.sender, quote.recipient);
      const price = await calculate("speedy", a, quote);
      const result = await post("validation/shipment", body);
      console.log("Validation", cod ? "COD" : "prepaid", result.valid === true, price);
      if (result.valid === true) valid.set(cod, body);
    } catch {
      console.log("Cannot validate", cod ? "COD" : "prepaid");
    }
  }
  if (!valid.size || !process.argv.includes("--roundtrip")) return;
  if (existsSync(out + "/issued.json")) throw Error("Existing demo output");
  console.log("Confirm only a fictitious account: TEST-COD or TEST-PREPAID");
  const confirmation = await hiddenLine();
  if (!["TEST-COD", "TEST-PREPAID"].includes(confirmation)) return;
  const body = valid.get(confirmation === "TEST-COD");
  if (!body) throw Error("Not validated");
  mkdirSync(out, { recursive: true });
  creationAllowed = true;
  const { shipment, parcels } = await issue("speedy", a, body);
  try {
    writeFileSync(out + "/issued.json", JSON.stringify({ shipment, parcels }), { flag: "wx" });
    for (const size of ["A6", "A4"] as const) {
      const pdf = await labelPdf("speedy", a, shipment, parcels, size);
      writeFileSync(out + "/" + size + ".pdf", new Uint8Array(pdf));
    }
  } finally {
    await cancelLabel("speedy", a, shipment);
    console.log("Cancellation confirmed");
    writeFileSync(out + "/cancelled", "ok");
  }
}
run().catch(() => {
  console.error("Check the last confirmed operation before retrying.");
  process.exitCode = 1;
});
