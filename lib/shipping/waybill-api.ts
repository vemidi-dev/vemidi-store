import { prepare, requireField, WaybillError, type Draft, type Sender, type Courier } from "./waybill";
import { defaultPaper, type Paper } from "./paper";
import { fitWaybill } from "./fit-waybill";
import { createHash } from "node:crypto";

export function storeAccount(c: Courier): Contract | null {
  const speedy = c === "speedy";
  const user = (speedy ? process.env.SPEEDY_USERNAME : process.env.ECONT_API_USERNAME)?.trim();
  const password = (speedy ? process.env.SPEEDY_PASSWORD : process.env.ECONT_API_PASSWORD)?.trim();
  return user && password
    ? { user, password, client: "auto", service: 505, codMode: speedy ? "CASH" : "auto" }
    : null;
}

export type Contract = {
  sandbox?: "econt-demo";
  user: string;
  password: string;
  client: string;
  service: number;
  codMode: string;
  econtProfile?: { id: number; name: string; phones: string[] };
};

// Only explicitly enabled production credentials may issue, cancel or print.
export function contract(c: Courier): Contract | null {
  if (process.env.VERCEL_ENV !== "production") return null;
  const key = "WAYBILL_" + c.toUpperCase() + "_";
  const get = (name: string) => process.env[key + name]?.trim() || "";
  if (get("ENABLED") === "store") return storeAccount(c);
  const user = get("USER"),
    password = get("PASSWORD"),
    client = get("CLIENT");
  const service = Number(get("SERVICE"));
  if (get("ENABLED") !== "true" || !user || !password || !client) return null;
  if (
    c === "speedy" &&
    !(
      Number.isSafeInteger(service) &&
      service > 0 &&
      (client === "auto" || (/^\d+$/.test(client) && Number.isSafeInteger(Number(client))))
    )
  )
    return null;
  return { user, password, client, service, codMode: get("BANK_COD") };
}

export function canCollect(c: Courier, account: Contract) {
  return c === "speedy"
    ? ["POSTAL_MONEY_TRANSFER", "CASH"].includes(account.codMode)
    : !!account.codMode;
}

export function payload(
  d: Draft,
  sender: Sender,
  data: ReturnType<typeof prepare>,
  account: Contract,
  quote: boolean,
) {
  const { origin, weight, amount, city } = data;
  requireField(
    !amount || canCollect(d.courier, account),
    "Първо потвърдете банковото изплащане и договора за наложен платеж.",
  );
  const address = d.type === "address";
  const phone = (v: string) => v.replace(/[ ()-]/g, "");
  if (d.courier === "econt") {
    requireField(origin.office.code && (address || d.office?.code), "Липсва код на офис на Еконт.");
    return {
      mode: quote ? "calculate" : "create",
      label: {
        senderClient: {
          ...(account.econtProfile ? { id: account.econtProfile.id } : { clientNumber: account.client }),
          juridicalEntity: true,
          name: account.econtProfile?.name || sender.company,
          phones: account.econtProfile?.phones ?? [phone(sender.phone)],
        },
        ...(!quote && { senderAgent: { name: sender.contact, phones: [phone(sender.phone)] } }),
        senderOfficeCode: origin.office.code,
        ...(!quote && { receiverClient: { name: d.name, phones: [phone(d.phone)] } }),
        ...(address
          ? {
              receiverAddress: {
                city: {
                  id: city.id,
                  name: city.name,
                  postCode: city.postCode,
                  country: { code3: "BGR" },
                },
                fullAddress: d.address,
              },
            }
          : { receiverOfficeCode: d.office?.code }),
        shipmentType: "pack",
        packCount: d.packages,
        weight,
        shipmentDescription: d.contents,
        ...(d.payer === "RECIPIENT"
          ? {
              paymentReceiverMethod: "cash",
              paymentReceiverAmount: 100,
              paymentReceiverAmountIsPercent: true,
            }
          : { paymentSenderMethod: "cash" }),
        payAfterAccept: d.inspect,
        ...(amount
          ? {
              services: {
                cdAmount: amount,
                cdCurrency: "EUR",
                cdType: "get",
                cdPayOptionsTemplate: account.codMode,
              },
            }
          : {}),
      },
    };
  }
  const serviceId = account.service;
  return {
    sender: {
      clientId: Number(account.client),
      dropoffOfficeId: origin.office.id,
      ...(!quote && { contactName: sender.contact, phone1: { number: phone(sender.phone) } }),
    },
    recipient: {
      privatePerson: true,
      ...(!quote && { clientName: d.name, phone1: { number: phone(d.phone) } }),
      ...(address
        ? quote
          ? { addressLocation: { siteId: city.id } }
          : { address: { siteId: city.id, addressNote: d.address } }
        : { pickupOfficeId: d.office?.id }),
    },
    service: {
      ...(quote ? { serviceIds: [serviceId] } : { serviceId }),
      autoAdjustPickupDate: true,
      additionalServices: {
        ...(amount && { cod: { amount, currencyCode: "EUR", processingType: account.codMode } }),
        ...(d.inspect && {
          obpd: { option: "OPEN", returnShipmentServiceId: serviceId, returnShipmentPayer: "SENDER" },
        }),
      },
    },
    content: {
      parcelsCount: d.packages,
      totalWeight: weight,
      ...(!quote && { contents: d.contents, package: "Пакет" }),
    },
    payment: { courierServicePayer: d.payer },
  };
}

export class CarrierRefusal extends WaybillError {}
const refusal = "Куриерът отказа заявката. Проверете адреса, теглото и услугите по договора.";
const timeout = () =>
  ({ cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000) }) as const;

async function post(c: Courier, a: Contract, path: string, data: object) {
  const speedy = c === "speedy";
  if (speedy && a.sandbox) throw new Error("Wrong carrier for test account");
  const url = speedy
    ? "https://api.speedy.bg/v1/" + path
    : (a.sandbox === "econt-demo"
        ? "https://demo.econt.com/ee/services/"
        : "https://ee.econt.com/services/") +
      (path === "ProfileService.getClientProfiles" ? "Profile/" : "Shipments/") +
      path +
      ".json";
  return fetch(url, {
    ...timeout(),
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(!speedy && {
        Authorization: "Basic " + Buffer.from(a.user + ":" + a.password).toString("base64"),
      }),
    },
    body: JSON.stringify(
      speedy ? { userName: a.user, password: a.password, language: "BG", ...data } : data,
    ),
  });
}

async function request(c: Courier, a: Contract, path: string, data: object) {
  const res = await post(c, a, path, data);
  const json = await res.json();
  if (
    (res.ok || res.status === 400) &&
    !json?.id &&
    !json?.label &&
    (json?.error || (c === "econt" && json?.type && json?.message))
  )
    throw new CarrierRefusal(refusal);
  if (!res.ok) throw new Error("carrier unavailable");
  return json;
}

export async function calculate(c: Courier, a: Contract, body: object) {
  const json = await request(
    c,
    a,
    c === "speedy" ? "calculate" : "LabelService.createLabel",
    c === "econt" ? { ...body, mode: "calculate" } : body,
  );
  requireField(!json.payAfterAcceptIgnored, "Еконт не потвърди прегледа. Проверете избраните офиси.");
  const price = c === "speedy" ? json.calculations?.[0]?.price : json.label;
  const total = price?.total ?? price?.totalPrice;
  requireField(Number.isFinite(total) && total >= 0 && price.currency === "EUR", refusal);
  return Number(total).toFixed(2) + " €";
}

type EcontProfile = {
  client: {
    id: number;
    name: string;
    phones: string[];
    juridicalEntity: boolean;
    clientNumber?: string;
  };
  cdPayOptions?: {
    method: string;
    bankCurrency: string;
    IBAN?: string;
    num: string;
    moneyTransfer: boolean;
  }[];
};

// Keep legal identities and settlement details inside the server. Never infer a
// payment method if multiple agreements or business profiles match.
export async function resolveAccount(
  c: Courier,
  a: Contract,
  cod: boolean,
  company?: string,
  agreement?: Sender["econtAgreement"],
): Promise<Contract> {
  const ambiguous = "Проверете фирмения профил на подателя при куриера.";
  if (c === "speedy") {
    const { clients } = await request(c, a, "client/contract", {});
    const companies = clients?.filter(
      (v: { clientId: number; privatePerson: boolean }) =>
        v.privatePerson === false &&
        Number.isSafeInteger(v.clientId) &&
        (a.client === "auto" || String(v.clientId) === a.client),
    );
    requireField(companies?.length === 1, ambiguous);
    if (company !== undefined) {
      const normalize = (s: string) => s.toLowerCase().replace(/[^а-яa-z0-9]/g, "");
      requireField(
        normalize(company) && normalize(company) === normalize(companies[0].clientName || ""),
        ambiguous,
      );
    }
    if (cod) {
      const info = await request(c, a, "client/contract/info", {});
      requireField(
        info.cod?.hasCODAnnex === true &&
          canCollect(c, a) &&
          (a.codMode !== "POSTAL_MONEY_TRANSFER" || info.cod.moneyTransferAllowed === true),
        "Спиди не потвърди избрания режим на наложен платеж.",
      );
    }
    return { ...a, client: String(companies[0].clientId) };
  }
  let accounts = await econtAccounts(a, cod, company);
  if (cod && a.codMode === "auto" && agreement) {
    accounts = accounts.filter((v) => agreementOption(v).key === agreement.key);
  }
  requireField(accounts.length === 1, "Изберете конкретно банково споразумение за НП в евро при Еконт.");
  return accounts[0];
}

export function agreementOption(a: Contract) {
  requireField(a.econtProfile && a.codMode.length > 4, "Проверете номера на споразумението при Еконт.");
  return {
    key: createHash("sha256")
      .update(JSON.stringify([a.econtProfile.id, a.codMode]))
      .digest("hex"),
    suffix: a.codMode.slice(-4),
  };
}

export async function econtAccounts(a: Contract, cod: boolean, company?: string): Promise<Contract[]> {
  const ambiguous = "Проверете фирмения профил на подателя при Еконт.";
  const { profiles } = await request("econt", a, "ProfileService.getClientProfiles", {});
  const companies: EcontProfile[] = profiles?.filter(
    (v: EcontProfile) =>
      v.client?.juridicalEntity === true && (a.client === "auto" || v.client.clientNumber === a.client),
  );
  requireField(companies?.length === 1, ambiguous);
  const { client, cdPayOptions } = companies[0];
  requireField(
    Number.isSafeInteger(client.id) && client.id > 0 && client.name && client.phones?.length,
    ambiguous,
  );
  if (company !== undefined)
    requireField(
      company.trim().toLowerCase() === client.name.trim().toLowerCase(),
      "Името на фирмата трябва да съвпада с профила в Еконт.",
    );
  const resolved = { ...a, econtProfile: { id: client.id, name: client.name, phones: client.phones } };
  if (!cod) return [resolved];
  const choices = cdPayOptions?.filter(
    (o) =>
      o.method?.toLowerCase() === "bank" &&
      o.bankCurrency === "EUR" &&
      o.IBAN &&
      o.num &&
      o.moneyTransfer === false &&
      (a.codMode === "auto" || String(o.num) === a.codMode),
  );
  requireField(choices?.length, "Проверете банковото споразумение за НП в евро при Еконт.");
  return choices.map((o) => ({ ...resolved, codMode: String(o.num) }));
}

export async function speedyServices(a: Contract, sender: object, recipient: object) {
  const { services } = await request("speedy", a, "services/destination", { sender, recipient });
  const choices: { id: number; name: string }[] = (services ?? []).map(
    (s: { id: number; name: string }) => ({ id: s.id, name: s.name }),
  );
  requireField(
    choices.some((s) => s.id === a.service),
    "Избраната услуга на Спиди не се предлага за този маршрут.",
  );
  return choices;
}

export async function issue(c: Courier, a: Contract, body: object) {
  const json = await request(c, a, c === "speedy" ? "shipment" : "LabelService.createLabel", body);
  const shipment = String(c === "speedy" ? json.id : json.label?.shipmentNumber);
  if (!/^\d+$/.test(shipment)) throw new Error("unknown result");
  const parcels: string[] =
    c === "speedy" ? (json.parcels || []).map((p: { id: string }) => String(p.id)) : [];
  return { shipment, parcels, ignored: Boolean(json.payAfterAcceptIgnored) };
}

export async function cancelLabel(c: Courier, a: Contract, shipment: string) {
  if (c === "speedy") {
    const json = await request(c, a, "shipment/cancel", {
      shipmentId: shipment,
      comment: "Анулирана от подателя",
    });
    if (!json || json.error || Object.keys(json).length) throw new Error("unconfirmed cancellation");
  } else {
    const json = await request(c, a, "LabelService.deleteLabels", { shipmentNumbers: [shipment] });
    const row = json.results?.[0];
    if (String(row?.shipmentNum) !== shipment) throw new Error("unconfirmed cancellation");
    if (row.error) throw new CarrierRefusal(refusal);
  }
}

export async function labelPdf(
  c: Courier,
  a: Contract,
  shipment: string,
  parcels: string[],
  paper: Paper = defaultPaper,
  original = false,
) {
  let res: Response;
  if (c === "speedy") {
    requireField(parcels.length && parcels.every((id) => /^\d+$/.test(id)), "Липсва номер на пакет.");
    res = await post(c, a, "print", {
      format: "pdf",
      paperSize: paper,
      parcels: parcels.map((id) => ({ parcel: { id } })),
    });
  } else {
    const json = await request(c, a, "ShipmentService.getShipmentStatuses", {
      shipmentNumbers: [shipment],
    });
    const status = json.shipmentStatuses?.[0]?.status;
    const url = new URL(status?.pdfURL);
    if (
      String(status.shipmentNumber) !== shipment ||
      url.username ||
      url.password ||
      !(
        a.sandbox === "econt-demo" ? ["demo.econt.com"] : ["ee.econt.com", "www.econt.com", "econt.com"]
      ).includes(url.hostname) ||
      !["http:", "https:"].includes(url.protocol) ||
      url.port
    )
      throw new Error("invalid PDF link");
    url.protocol = "https:";
    res = await fetch(url, timeout());
  }
  if (!res.ok) throw new Error("missing PDF");
  const file = await res.arrayBuffer();
  if (Buffer.from(file, 0, 5).toString() !== "%PDF-") throw new Error("invalid PDF");
  if (original || (c === "speedy" && paper === "A4")) return file;
  return fitWaybill(file, paper, c === "speedy");
}
