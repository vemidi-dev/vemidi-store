"use client";

import { useState } from "react";
import { compareExampleRates } from "@/app/admin/waybill-actions";
import { adminFieldClass } from "./styles";
import { courierName } from "@/lib/shipping/waybill";

export function WaybillCalculator() {
  const [grams, setGrams] = useState("500");
  const [amount, setAmount] = useState("25");
  const [inspect, setInspect] = useState(true);
  const [locker, setLocker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rates, setRates] = useState<Awaited<ReturnType<typeof compareExampleRates>>>();
  function clear() {
    setRates(undefined);
    setError("");
  }
  async function compare() {
    clear();
    if (!/^\d+$/.test(grams) || !/^\d{1,4}([.,]\d{1,2})?$/.test(amount)) {
      setError("Въведете цели грамове и сума в евро. За предплатена пратка въведете 0.");
      return;
    }
    setBusy(true);
    try {
      setRates(
        await compareExampleRates(
          Number(grams),
          Math.round(Number(amount.replace(",", ".")) * 100),
          inspect,
          locker,
        ),
      );
    } catch {
      setError("Проверете връзката и администраторския достъп.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-4 rounded-xl border border-boutique-line bg-boutique-bg p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Сравни цени · Спиди и Еконт</summary>
      <p className="mt-3">
        Примерна пратка от {locker ? "автомат" : "офис"} в София до офис в Пловдив. Един пакет за сметка
        на получателя. Не се издава товарителница.
      </p>
      <fieldset disabled={busy} className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label>
          <input
            type="checkbox"
            checked={locker}
            onChange={(e) => {
              clear();
              setLocker(e.target.checked);
            }}
          />{" "}
          От автомат
        </label>
        <label>
          Тегло в грамове
          <input
            className={adminFieldClass}
            inputMode="numeric"
            value={grams}
            onChange={(e) => {
              clear();
              setGrams(e.target.value);
            }}
          />
        </label>
        <label>
          НП в евро (0 без НП)
          <input
            className={adminFieldClass}
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              clear();
              setAmount(e.target.value);
            }}
          />
        </label>
        <label className="py-2">
          <input
            type="checkbox"
            checked={inspect}
            onChange={(e) => {
              clear();
              setInspect(e.target.checked);
            }}
          />{" "}
          Преглед
        </label>
        <button
          className="rounded-lg bg-boutique-sage-deep px-4 py-2.5 font-semibold text-boutique-on-sage disabled:opacity-60"
          type="button"
          onClick={compare}
        >
          {busy ? "Изчисляване…" : "Сравни цени"}
        </button>
      </fieldset>
      <div aria-live="polite">
        {error && <p className="mt-3 text-red-700">{error}</p>}
        {rates && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {rates.map((r) => (
              <div key={r.courier} className="rounded-xl border border-boutique-line bg-white p-4">
                <header className="flex items-center justify-between gap-2">
                  <strong>{courierName[r.courier]}</strong>
                  <span className="text-xl font-semibold">{r.price}</span>
                </header>
                {r.error ? (
                  <p className="mt-2 text-red-700">{r.error}</p>
                ) : (
                  <>
                    {r.agreements.map((a, i) => (
                      <div className="mt-2 flex justify-between gap-2" key={i}>
                        <span>
                          Споразумение {i + 1} {a.suffix && " · …" + a.suffix}
                        </span>
                        <strong>{a.price || "Цена недостъпна"}</strong>
                      </div>
                    ))}
                    <p className="mt-2 text-xs">
                      {r.courier === "speedy"
                        ? (locker ? "Автомат 9002" : "Офис 2") + " → офис 1 · Услуга 505"
                        : (locker ? "Еконтомат 17131" : "Офис 10016") + " → офис 4044 · Колет"}
                    </p>
                    {Number(amount.replace(",", ".")) > 0 && (
                      <p className="mt-2">
                        {r.courier === "speedy"
                          ? "НП без ППП · банковото изплащане предстои да се потвърди"
                          : "Банково споразумение в евро без ППП"}
                      </p>
                    )}
                    {r.services?.length ? (
                      <p className="mt-2 text-xs text-boutique-muted">
                        Достъпни услуги за маршрута · {r.services.map((s) => s.name || s.id).join(", ")}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
