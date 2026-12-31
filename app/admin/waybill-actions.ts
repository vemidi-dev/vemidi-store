"use server";

import { isUuid } from "@/lib/is-uuid";
import { siteConfig } from "@/config/site";
import { exampleRate } from "@/lib/shipping/waybill-preview";
import { environment, verifyLocation, waybillAdmin } from "@/lib/shipping/waybill-server";
import {
  calculate,
  agreementOption,
  econtAccounts,
  storeAccount,
  canCollect,
  cancelLabel,
  CarrierRefusal,
  contract,
  issue,
  payload,
  resolveAccount,
  speedyServices,
} from "@/lib/shipping/waybill-api";
import {
  checkSender,
  emptySender,
  prepare,
  requireField,
  WaybillError,
  type ActiveLabel,
  type Courier,
  type Draft,
  type Sender,
} from "@/lib/shipping/waybill";

const unavailable = "Неуспешна връзка. Проверете настройките и опитайте отново.";
const migration = "За съхранение на настройките е необходим supabase/order_waybills.sql.";
const uncertain = "Резултатът не е потвърден. Проверете пратката при куриера, преди да продължите.";
const errorText = (error: unknown) => (error instanceof WaybillError ? error.message : unavailable);
export async function compareExampleRates(
  grams: number,
  cents: number,
  inspect: boolean,
  locker = false,
) {
  await waybillAdmin();
  return Promise.all(
    (["speedy", "econt"] as const).map(async (courier) => {
      try {
        return { courier, ...(await exampleRate(courier, grams, cents, inspect, locker)) };
      } catch (e) {
        return { courier, error: errorText(e), price: null, services: [], agreements: [] };
      }
    }),
  );
}
function capabilities(c: Courier) {
  const a = contract(c);
  return { enabled: !!a, bank: !!a && canCollect(c, a) };
}

async function agreements(company: string) {
  const a = contract("econt") ?? storeAccount("econt");
  requireField(a, "Липсва връзка с профила на Еконт.");
  const options = (await econtAccounts(a, true, company)).map(agreementOption);
  requireField(
    new Set(options.map((o) => o.suffix)).size === options.length,
    "Номерата имат еднакъв край. Проверете споразуменията с Еконт.",
  );
  return options;
}

export async function checkSpeedyContract(company: string) {
  try {
    await waybillAdmin();
    const account = contract("speedy") ?? storeAccount("speedy");
    requireField(account, "Липсва връзка с профила на Спиди.");
    requireField(typeof company === "string" && company.trim(), "Въведете фирмата подател.");
    await resolveAccount("speedy", account, true, company);
    return "Спиди потвърди фирмата и услугата наложен платеж. Начинът на изплащане се определя от договора.";
  } catch (e) {
    return errorText(e);
  }
}

export async function loadAgreements(company: string) {
  try {
    await waybillAdmin();
    return { options: await agreements(company) };
  } catch (e) {
    return { error: errorText(e) };
  }
}

export async function loadWaybillPanel(id: string | null) {
  try {
    const { db } = await waybillAdmin();
    requireField(id === null || isUuid(id), "Невалидна поръчка.");
    const settings = await db
      .from("waybill_settings")
      .select("settings")
      .eq("environment", environment)
      .maybeSingle();
    const label =
      environment === "production" && id
        ? await db
            .from("order_waybills")
            .select("id, order_id, courier, shipment, state")
            .eq("order_id", id)
            .in("state", ["creating", "issued", "cancelling"])
            .maybeSingle()
        : null;
    const failure = settings.error || label?.error;
    if (failure && failure.code !== "PGRST205") throw new Error();
    return {
      sender: (settings.data?.settings ?? {
        ...emptySender,
        company: siteConfig.business.legalName,
        phone: siteConfig.business.phoneHref,
      }) as Sender,
      active: label?.data as ActiveLabel | undefined,
      ready: !failure,
      environment,
      speedy: capabilities("speedy"),
      econt: capabilities("econt"),
    };
  } catch (e) {
    return { error: errorText(e) };
  }
}

export async function saveWaybillSender(s: Sender) {
  try {
    const { db } = await waybillAdmin();
    checkSender(s);
    const settings: Sender = {
      company: s.company.trim(),
      phone: s.phone.trim(),
      contact: s.contact.trim(),
      speedy: [],
      econt: [],
    };
    if (s.econtAgreement) {
      settings.econtAgreement = (await agreements(settings.company)).find(
        (o) => o.key === s.econtAgreement?.key,
      );
      requireField(
        settings.econtAgreement,
        "Заредете отново споразуменията на Еконт и изберете валиден номер.",
      );
    }
    for (const c of ["speedy", "econt"] as const) {
      for (const branch of s[c]) {
        const { city, office } = await verifyLocation(
          c,
          branch.city,
          branch.office.isAPS ? "automat" : "office",
          branch.office,
        );
        if (office) settings[c].push({ city, office });
      }
    }
    const { error } = await db.from("waybill_settings").upsert({ environment, settings });
    if (error?.code === "PGRST205") throw new WaybillError(migration);
    if (error) throw new Error();
    return { settings };
  } catch (e) {
    return { error: errorText(e) };
  }
}

export async function submitWaybill(
  id: string,
  draft: Draft,
  expectedAmount: number,
  originId: number,
  confirmedPrice?: string,
) {
  try {
    const { db, admin } = await waybillAdmin();
    requireField(
      isUuid(id) && (draft.courier === "speedy" || draft.courier === "econt"),
      "Невалидна поръчка или куриер.",
    );
    const courier = draft.courier;
    const credentials = contract(courier);
    requireField(credentials, "Издаването е изключено за този куриер.");
    const { data: order } = await db
      .from("orders")
      .select("status,total_price,currency")
      .eq("id", id)
      .single();
    const { data } = await db
      .from("waybill_settings")
      .select("settings")
      .eq("environment", environment)
      .single();
    requireField(order && data, "Проверете поръчката и запазете настройките на подателя.");
    const sender: Sender = data.settings;
    const info = prepare(draft, sender, order);
    requireField(
      info.origin.office.id === originId,
      "Мястото на изпращане е променено. Отворете поръчката отново.",
    );
    requireField(info.amount === expectedAmount, "Сумата е променена. Презаредете поръчката.");
    const location = await verifyLocation(courier, info.city, draft.type, draft.office);
    const origin = await verifyLocation(
      courier,
      info.origin.city,
      info.origin.office.isAPS ? "automat" : "office",
      info.origin.office,
    );
    requireField(origin.office, "Проверете мястото на изпращане.");
    const d = { ...draft, ...location };
    const details = {
      ...info,
      city: location.city,
      origin: { city: origin.city, office: origin.office },
    };
    const account = await resolveAccount(
      courier,
      credentials,
      draft.cod,
      sender.company,
      sender.econtAgreement,
    );
    const quote = payload(d, sender, details, account, true);
    if (quote.sender && quote.recipient) await speedyServices(account, quote.sender, quote.recipient);
    const price = await calculate(courier, account, quote);
    if (confirmedPrice === undefined) return { price };
    requireField(confirmedPrice === price, "Цената е променена. Изчислете отново.");
    const body = payload(d, sender, details, account, false);
    const { data: lock, error } = await db
      .from("order_waybills")
      .insert({ order_id: id, courier, created_by: admin, state: "creating" })
      .select("id")
      .single();
    requireField(
      !error && lock,
      error?.code === "23505"
        ? "Вече има заявка. Отворете поръчката отново."
        : "Не може да се запази заявката. Проверете таблицата за товарителници.",
    );
    let result;
    try {
      result = await issue(courier, account, body);
    } catch (e) {
      if (e instanceof CarrierRefusal) {
        const saved = await db.from("order_waybills").update({ state: "rejected" }).eq("id", lock.id);
        if (!saved.error) throw e;
      }
      return { error: uncertain, blocked: true };
    }
    const { shipment, parcels, ignored } = result;
    const recovery = {
      error: "Издадена е № " + shipment + ". Записът е неуспешен. Проверете при куриера.",
      blocked: true,
    };
    try {
      const saved = await db
        .from("order_waybills")
        .update({ state: "issued", shipment, parcels })
        .eq("id", lock.id)
        .eq("state", "creating")
        .select("id, order_id, courier, shipment, state")
        .single();
      if (saved.error) return recovery;
      return { active: saved.data as ActiveLabel, ignored };
    } catch {
      return recovery;
    }
  } catch (e) {
    return { error: errorText(e) };
  }
}

export async function cancelWaybill(id: string) {
  try {
    const { db } = await waybillAdmin();
    requireField(environment === "production" && isUuid(id), "Анулирането е изключено.");
    const { data } = await db
      .from("order_waybills")
      .select("courier,shipment")
      .eq("id", id)
      .eq("state", "issued")
      .single();
    requireField(data, "Няма активна товарителница.");
    const account = contract(data.courier);
    requireField(account, "Липсва достъп за анулиране.");
    const lock = await db
      .from("order_waybills")
      .update({ state: "cancelling" })
      .eq("id", id)
      .eq("state", "issued")
      .select("id")
      .single();
    requireField(!lock.error, "Проверете текущия статус на товарителницата.");
    let rejected = false;
    try {
      await cancelLabel(data.courier, account, data.shipment);
    } catch (e) {
      if (!(e instanceof CarrierRefusal)) return { error: uncertain, blocked: true };
      rejected = true;
    }
    const saved = await db
      .from("order_waybills")
      .update({ state: rejected ? "issued" : "cancelled" })
      .eq("id", id)
      .eq("state", "cancelling")
      .select("id")
      .single();
    if (saved.error) return { error: uncertain, blocked: true };
    return rejected
      ? { error: "Куриерът отказа анулиране. Проверете дали пратката вече е приета." }
      : { cancelled: true };
  } catch (e) {
    return { error: errorText(e) };
  }
}
