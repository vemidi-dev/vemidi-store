import { calculate, payload, resolveAccount, speedyServices, econtAccounts } from "./waybill-api";
import { emptySender, requireField, type Courier, type Draft } from "./waybill";

// Fixed public locations only. Never accept orders or recipient data here.
export async function exampleRate(
  c: Courier,
  grams: number,
  cents: number,
  inspect: boolean,
  locker = false,
) {
  requireField(process.env.VERCEL_ENV === "preview", "Достъпно само в тестовата версия.");
  requireField(
    Number.isSafeInteger(grams) &&
      grams > 0 &&
      grams <= 20000 &&
      Number.isSafeInteger(cents) &&
      cents >= 0 &&
      cents <= 999999 &&
      typeof inspect === "boolean" &&
      typeof locker === "boolean",
    "Въведете тегло от 1 до 20 000 г и валидна сума до 9 999,99 €.",
  );
  const env = process.env;
  const speedy = c === "speedy";
  const user = (speedy ? env.SPEEDY_USERNAME : env.ECONT_API_USERNAME)?.trim();
  const password = (speedy ? env.SPEEDY_PASSWORD : env.ECONT_API_PASSWORD)?.trim();
  requireField(user && password, "Липсва достъп за справка в тестовата среда.");
  const credentials = {
    user,
    password,
    client: "auto",
    service: 505,
    codMode: speedy ? "CASH" : "auto",
  };
  const accounts = speedy
    ? [await resolveAccount(c, credentials, cents > 0)]
    : await econtAccounts(credentials, cents > 0);
  const city = { id: 0, name: "Пловдив", postCode: "4000" };
  const location = { name: "", isAPS: false, fullAddress: "" };
  const origin = {
    city: { ...city, name: "София", postCode: "1000" },
    office: locker
      ? { ...location, isAPS: true, id: 9002, code: "17131" }
      : { ...location, id: 2, code: "10016" },
  };
  const d: Draft = {
    courier: c,
    city,
    office: { ...location, id: 1, code: "4044" },
    from: 0,
    type: "office",
    inspect,
    cod: cents > 0,
    packages: 1,
    contents: "сувенир",
    payer: "RECIPIENT",
    weight: String(grams / 1000),
    address: "",
    phone: "",
    name: "",
  };
  const buildQuote = (account: (typeof accounts)[number]) =>
    payload(d, emptySender, { origin, city, weight: grams / 1000, amount: cents / 100 }, account, true);
  const quote = buildQuote(accounts[0]);
  const services =
    quote.sender && quote.recipient
      ? await speedyServices(accounts[0], quote.sender, quote.recipient)
      : [];
  if (accounts.length === 1)
    return { price: await calculate(c, accounts[0], quote), services, agreements: [] };
  requireField(
    accounts.length <= 5,
    "Налични са повече от пет споразумения. Изберете конкретен договор.",
  );
  const agreements = await Promise.all(
    accounts.map(async (account) => ({
      suffix: account.codMode.length > 4 ? account.codMode.slice(-4) : "",
      price: await calculate(c, account, buildQuote(account)).catch(() => null),
    })),
  );
  return { price: null, services, agreements };
}
