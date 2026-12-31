import type { OrderRow } from "@/lib/admin/orders";

export type Courier = "speedy" | "econt";
export type Destination = "address" | "office" | "automat";
export type City = { id: number; name: string; postCode: string; regionName?: string };
export type Office = { id: number; name: string; fullAddress: string; code?: string; isAPS: boolean };
export type Branch = { city: City; office: Office };
export function filterOffices(offices: Office[], query: string) {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^а-яa-z0-9]+/g, " ")
      .trim();
  const terms = normalize(query).split(/ +/);
  return offices
    .filter((office) => {
      const label = normalize([office.code || office.id, office.name, office.fullAddress].join(" "));
      return terms.every((term) => label.includes(term));
    })
    .sort((a, b) => a.name.localeCompare(b.name, "bg", { numeric: true }));
}
export type Sender = {
  econtAgreement?: { key: string; suffix: string };
  company: string;
  contact: string;
  phone: string;
  speedy: Branch[];
  econt: Branch[];
};
export const emptySender: Sender = { company: "", contact: "", phone: "", speedy: [], econt: [] };
export type Draft = {
  courier: Courier;
  from: number;
  fromLocker?: boolean;
  type: Destination;
  city: City | null;
  office: Office | null;
  name: string;
  phone: string;
  address: string;
  contents: string;
  weight: string;
  packages: number;
  cod: boolean;
  inspect: boolean;
  payer: "SENDER" | "RECIPIENT";
};
export type ActiveLabel = {
  id: string;
  order_id: string;
  courier: Courier;
  shipment: string | null;
  state: "creating" | "issued" | "cancelling";
};
export const courierName = { speedy: "Спиди", econt: "Еконт" };
export function initialDraft(order: OrderRow): Draft {
  const office = order.office_name || order.delivery_details || "";
  const type =
    order.delivery_type === "address"
      ? "address"
      : order.delivery_type === "automat" || /автомат|еконтомат|\bAPS\b/i.test(office)
        ? "automat"
        : "office";
  return {
    courier: order.courier === "speedy" ? "speedy" : "econt",
    from: 0,
    fromLocker: false,
    name: order.customer_name,
    phone: order.customer_phone,
    city: null,
    office: null,
    type,
    address: type === "address" ? (order.delivery_details || "").split("\n")[0] : "",
    contents: "сувенир",
    weight: "",
    packages: 1,
    cod: order.payment_method === "cash_on_delivery",
    inspect: type !== "automat",
    payer: "RECIPIENT",
  };
}

export class WaybillError extends Error {}
export function requireField(condition: unknown, message: string): asserts condition {
  if (!condition) throw new WaybillError(message);
}
function filled(value: unknown, limit: number, min = 1) {
  return typeof value === "string" && value.trim().length >= min && value.length <= limit;
}
function phone(value: string) {
  return filled(value, 30) && /^\+?\d{8,15}$/.test(value.replace(/[ ()-]/g, ""));
}
export function checkSender(s: Sender) {
  requireField(
    filled(s.company, 100) && filled(s.contact, 60, 3) && phone(s.phone),
    "Попълнете фирма, лице за контакт и телефон в настройките.",
  );
  for (const offices of [s.speedy, s.econt]) {
    requireField(
      Array.isArray(offices) &&
        offices.length <= 20 &&
        offices.every(
          (b) => b.city?.id > 0 && b.office?.id > 0 && typeof b.office.isAPS === "boolean",
        ) &&
        new Set(offices.map((b) => b.office.id)).size === offices.length,
      "Проверете офисите и автоматите за изпращане. Запазете до 20 различни обекта за куриер.",
    );
  }
}

export function senderLocations(s: Sender, d: Pick<Draft, "courier" | "fromLocker">) {
  return s[d.courier].filter((b) => b.office.isAPS === (d.fromLocker ?? false));
}

export function prepare(
  d: Draft,
  s: Sender,
  order: Pick<OrderRow, "total_price" | "currency" | "status">,
) {
  checkSender(s);
  requireField(d.courier === "speedy" || d.courier === "econt", "Изберете куриер.");
  requireField(
    ["new", "confirmed", "making"].includes(order.status || ""),
    "Проверете статуса на поръчката преди изпращане.",
  );
  const origin = senderLocations(s, d)[d.from];
  requireField(
    Number.isInteger(d.from) && origin,
    d.fromLocker
      ? "Добавете и изберете автомат за изпращане."
      : "Добавете и изберете офис за изпращане.",
  );
  requireField(filled(d.name, 60, 3) && phone(d.phone), "Проверете името и телефона на получателя.");
  requireField(
    d.city && Number.isSafeInteger(d.city.id) && d.city.id > 0,
    "Изберете населено място от списъка.",
  );
  requireField(["office", "automat", "address"].includes(d.type), "Изберете вид доставка.");
  if (d.type === "address") requireField(filled(d.address, 200, 5), "Въведете точен адрес.");
  else
    requireField(
      d.office && d.office.id > 0 && d.office.isAPS === (d.type === "automat"),
      "Изберете офис или автомат.",
    );
  requireField(
    typeof d.cod === "boolean" &&
      typeof d.inspect === "boolean" &&
      (d.payer === "SENDER" || d.payer === "RECIPIENT"),
    "Проверете условията на доставка.",
  );
  requireField(
    d.type !== "automat" || (!d.inspect && d.packages === 1),
    "За автомат изберете един пакет без преглед.",
  );
  requireField(
    Number.isInteger(d.packages) && d.packages >= 1 && d.packages <= 99,
    "Проверете броя пакети.",
  );
  requireField(filled(d.contents, 100), "Въведете съдържание.");
  const weight = Number(d.weight.replace(",", "."));
  requireField(
    /^\d{1,4}([.,]\d{1,3})?$/.test(d.weight) && weight > 0,
    "Въведете общото тегло в кг, например 0,450.",
  );
  const amount = Number(order.total_price);
  if (origin.office.isAPS) {
    requireField(d.packages === 1, "За изпращане от автомат изберете един пакет.");
    if (d.courier === "econt") requireField(weight <= 50, "Еконтомат приема пратки до 50 кг.");
    if (d.courier === "speedy") {
      requireField(weight <= 20, "Спиди приема от автомат пратки до 20 кг.");
      requireField(
        !d.cod || amount <= 2000,
        "При изпращане от автомат на Спиди наложеният платеж е до 2000 €.",
      );
    }
  }
  requireField(
    !d.cod || (order.currency === "EUR" && Number.isFinite(amount) && amount > 0),
    "За наложен платеж е необходима валидна сума в евро.",
  );
  return { origin, weight, amount: d.cod ? Math.round(amount * 100) / 100 : 0, city: d.city };
}
