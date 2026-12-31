"use client";

import { useRef, useState } from "react";
import {
  cancelWaybill,
  checkSpeedyContract,
  loadAgreements,
  loadWaybillPanel,
  saveWaybillSender,
  submitWaybill,
} from "@/app/admin/waybill-actions";
import { getOrderShortId, type OrderRow } from "@/lib/admin/orders";
import {
  checkSender,
  courierName,
  initialDraft,
  prepare,
  senderLocations,
  WaybillError,
  type ActiveLabel,
  type Branch,
  type Courier,
  type Destination,
  type Draft,
  type Sender,
} from "@/lib/shipping/waybill";
import { WaybillLocation } from "./waybill-location";
import { PaperChoice } from "./waybill-paper";
import { defaultPaper, type Paper } from "@/lib/shipping/paper";
import { adminFieldClass as field } from "./styles";

type Panel = Extract<Awaited<ReturnType<typeof loadWaybillPanel>>, { sender: Sender }>;
const primary =
  "inline-block rounded-lg bg-boutique-sage-deep px-4 py-2.5 font-semibold text-boutique-on-sage disabled:opacity-50";
const secondary =
  "inline-block rounded-lg border border-boutique-line bg-white px-4 py-2.5 font-medium disabled:opacity-50";
const grid = "grid gap-3 sm:grid-cols-2";
const section = "space-y-3 rounded-xl border border-boutique-line bg-white p-4";
const couriers = ["speedy", "econt"] as const;

function SpeedyContract({ company }: { company: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await checkSpeedyContract(company));
    } catch {
      setMessage("Няма връзка със Спиди. Опитайте отново.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h3 className="font-semibold">Спиди · фирмен договор</h3>
      <p className="text-sm">
        Договорът се определя от свързания профил на Спиди. Не е нужно да въвеждате номер.
      </p>
      <button type="button" className={secondary} disabled={busy} onClick={check}>
        {busy ? "Проверка…" : "Провери договора със Спиди"}
      </button>
      {message && <p role="status">{message}</p>}
    </>
  );
}

function SenderFields({ value, change }: { value: Sender; change: (s: Sender) => void }) {
  const [carrier, setCarrier] = useState<Courier>("speedy");
  const [locker, setLocker] = useState(false);
  const [branch, setBranch] = useState<Branch | null>(null);
  const list = value[carrier];
  const [options, setOptions] = useState<NonNullable<Sender["econtAgreement"]>[]>([]);
  const [notice, setNotice] = useState("");
  async function lookup() {
    setNotice("Зареждане…");
    try {
      const result = await loadAgreements(value.company);
      setOptions(result.options ?? []);
      setNotice(result.error ?? "");
    } catch {
      setNotice("Няма връзка с Еконт. Опитайте отново.");
    }
  }
  return (
    <section className={section}>
      <h3 className="font-semibold">Фирма подател</h3>
      <div className={grid}>
        {(
          [
            ["company", "Фирма"],
            ["contact", "Лице за контакт"],
            ["phone", "Телефон"],
          ] as const
        ).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              className={field}
              value={value[k]}
              onChange={(e) => change({ ...value, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <SpeedyContract key={value.company} company={value.company} />
      <h3 className="font-semibold">Еконт · банково изплащане на наложен платеж в евро</h3>
      <p className="text-sm">
        {value.econtAgreement
          ? "Споразумение …" + value.econtAgreement.suffix
          : "Избери споразумението, което използваш в Еконт. Номерът е на споразумението, не на сметката."}
      </p>
      <button type="button" className={secondary} onClick={lookup}>
        Зареди споразуменията от Еконт
      </button>
      {notice && <p role="status">{notice}</p>}
      {options.length > 0 && (
        <select
          className={field}
          aria-label="Банково споразумение на Еконт"
          value={value.econtAgreement?.key ?? ""}
          onChange={(e) =>
            change({ ...value, econtAgreement: options.find((o) => o.key === e.target.value) })
          }
        >
          <option value="">Без избрано споразумение</option>
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              Споразумение …{o.suffix}
            </option>
          ))}
        </select>
      )}
      <h3 className="font-semibold">Офиси и автомати за изпращане</h3>
      <p className="text-xs text-boutique-muted">
        Първоначално се избира основният офис. При смяна на „Автомат“ се избира основният автомат за
        същия куриер.
      </p>
      {couriers.map((c) =>
        value[c].map((b, i) => (
          <div key={c + b.office.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {courierName[c]} · {b.office.isAPS ? "Автомат" : "Офис"} №{b.office.code || b.office.id} ·{" "}
              {b.office.name}
              <small className="block">{b.office.fullAddress}</small>
            </span>
            {i === value[c].findIndex((x) => x.office.isAPS === b.office.isAPS) ? (
              <strong className="text-sm">Основен</strong>
            ) : (
              <button
                type="button"
                className="underline"
                onClick={() => change({ ...value, [c]: [b, ...value[c].filter((_, j) => j !== i)] })}
              >
                Направи основен
              </button>
            )}
            <button
              type="button"
              className="text-red-700 underline"
              onClick={() => change({ ...value, [c]: value[c].filter((_, j) => j !== i) })}
            >
              Премахни
            </button>
          </div>
        )),
      )}
      <label className="block">
        Добавяне на обект за
        <select
          className={field}
          value={carrier}
          onChange={(e) => {
            setCarrier(e.target.value as Courier);
            setBranch(null);
          }}
        >
          {couriers.map((c) => (
            <option key={c} value={c}>
              {courierName[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        Вид обект
        <select
          className={field}
          value={locker ? "automat" : "office"}
          onChange={(e) => {
            setLocker(e.target.value === "automat");
            setBranch(null);
          }}
        >
          <option value="office">Офис</option>
          <option value="automat">{carrier === "speedy" ? "Спиди автомат" : "Еконтомат"}</option>
        </select>
      </label>
      <WaybillLocation
        key={carrier + String(locker)}
        courier={carrier}
        type={locker ? "automat" : "office"}
        onSelect={(city, office) => setBranch(city && office ? { city, office } : null)}
      />
      <button
        className={secondary}
        type="button"
        disabled={!branch || list.some((b) => b.office.id === branch.office.id)}
        onClick={() => branch && change({ ...value, [carrier]: [...list, branch] })}
      >
        {locker ? "Добави автомат" : "Добави офис"}
      </button>
    </section>
  );
}

export function WaybillSettings() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sender, setSender] = useState<Sender>();
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function edit(save: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (save && sender) {
        const result = await saveWaybillSender(sender);
        if (!result.settings) return setMessage(result.error);
        setSender(result.settings);
        setMessage("Настройките са запазени.");
      } else {
        setSender(undefined);
        dialog.current?.showModal();
        const result = await loadWaybillPanel(null);
        if (!result.sender) return setMessage(result.error);
        setPreview(result.environment === "preview");
        setSender(result.sender);
      }
    } catch {
      setMessage("Връзката прекъсна. Опитайте отново.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className={secondary} type="button" disabled={busy} onClick={() => edit(false)}>
        Подател и офиси
      </button>
      <dialog
        ref={dialog}
        aria-label="Подател и офиси"
        className="m-auto max-h-[90dvh] w-[min(94vw,46rem)] space-y-3 overflow-auto rounded-xl bg-white p-4 text-boutique-ink backdrop:bg-black/40"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Подател и офиси</h2>
          <button className={secondary} type="button" onClick={() => dialog.current?.close()}>
            Затвори
          </button>
        </div>
        {sender && (
          <fieldset disabled={busy}>
            {preview && <p className="mb-3">Промените тук важат само за тестовата версия.</p>}
            <SenderFields
              value={sender}
              change={(s) => {
                setMessage("");
                setSender(s);
              }}
            />
            <button type="button" className={primary + " mt-3"} onClick={() => edit(true)}>
              Запази настройките
            </button>
          </fieldset>
        )}
        <p role="status">{busy ? "Моля, изчакайте…" : message}</p>
      </dialog>
    </>
  );
}

export function WaybillPanel({ order }: { order: OrderRow }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const [active, setActive] = useState<ActiveLabel>();
  const [sender, setSender] = useState<Sender>();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => initialDraft(order));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [price, setPrice] = useState("");
  const [checked, setChecked] = useState(false);
  const c = draft.courier;
  const origins = panel ? senderLocations(panel.sender, draft) : [];
  const amount = draft.cod ? Number(order.total_price) : 0;
  const original = order.office_name || order.delivery_details || "";
  const available = panel?.ready && panel[c].enabled && (!draft.cod || panel[c].bank);
  const [paper, setPaper] = useState<Paper>(defaultPaper);
  const pdf = "/admin/orders/waybill?id=" + active?.id + "&paper=" + paper;
  function reset() {
    setError("");
    setMessage("");
    setPrice("");
    setChecked(false);
  }
  function update(patch: Partial<Draft>) {
    reset();
    setDraft((v) => ({ ...v, ...patch }));
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof WaybillError
          ? e.message
          : "Връзката прекъсна. Проверете статуса преди повторен опит.",
      );
    } finally {
      setBusy(false);
    }
  }
  function open() {
    setPaper(defaultPaper);
    dialog.current?.showModal();
    reset();
    void run(async () => {
      const result = await loadWaybillPanel(order.id);
      if (!result.sender) {
        setPanel(undefined);
        setError(result.error);
        return;
      }
      const current =
        !result.ready && result.environment === "preview" && panel
          ? { ...result, sender: panel.sender }
          : result;
      setPanel(current);
      setActive(result.active);
      setBlocked(false);
      if (!editing) setSender(current.sender);
    });
  }
  function save() {
    if (!sender || !panel) return;
    void run(async () => {
      checkSender(sender);
      if (!panel.ready && panel.environment === "preview") {
        setPanel({ ...panel, sender });
        setEditing(false);
        update({ from: 0, fromLocker: false });
        setMessage("Настройките важат само за тази отворена форма.");
        return;
      }
      const result = await saveWaybillSender(sender);
      if (!result.settings) {
        setError(result.error);
        return;
      }
      setPanel({ ...panel, sender: result.settings });
      setSender(result.settings);
      setEditing(false);
      update({ from: 0, fromLocker: false });
      setMessage("Настройките са запазени.");
    });
  }
  function submit(create: boolean) {
    if (!panel) return;
    void run(async () => {
      const info = prepare(draft, panel.sender, order);
      if (!available) {
        setMessage("Полетата са попълнени. Не е изпратена заявка до куриер.");
        return;
      }
      if (create && (!price || !checked)) return;
      const result = await submitWaybill(
        order.id,
        draft,
        info.amount,
        info.origin.office.id,
        create ? price : undefined,
      );
      reset();
      if (result.error) {
        setError(result.error);
        setBlocked(!!result.blocked);
      }
      if (result.price) setPrice(result.price);
      if (result.active) {
        setActive(result.active);
        if (result.ignored) setMessage("Куриерът не е приложил преглед. Проверете документа.");
      }
    });
  }
  function cancel() {
    if (!active || !window.confirm("Анулиране на товарителница № " + active.shipment + " при куриера?"))
      return;
    void run(async () => {
      const result = await cancelWaybill(active.id);
      if (result.cancelled) {
        setActive(undefined);
        reset();
        setMessage("Товарителницата е анулирана.");
      } else {
        setError(result.error || "Проверете статуса при куриера.");
        setBlocked(!!result.blocked);
      }
    });
  }

  return (
    <div>
      <button type="button" className={primary} onClick={open}>
        {active?.shipment ? "Товарителница № " + active.shipment : "Товарителница и печат"}
      </button>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        aria-label="Товарителница"
        className="fixed inset-0 m-auto max-h-[92dvh] w-[min(94vw,44rem)] overflow-y-auto rounded-2xl bg-boutique-bg text-left text-sm text-boutique-ink backdrop:bg-black/40"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-boutique-line bg-white p-4">
          <h2 className="font-heading text-xl">Товарителница · #{getOrderShortId(order)}</h2>
          <button
            className={secondary}
            type="button"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Затвори
          </button>
        </header>
        <fieldset disabled={busy || blocked} className="min-w-0 space-y-4 p-4">
          {panel &&
            (active ? (
              <section className={section}>
                <h3 className="text-lg font-semibold">
                  {courierName[active.courier]} · {active.shipment || "Заявка за издаване"}
                </h3>
                {active.state === "issued" ? (
                  <>
                    <PaperChoice paper={paper} change={setPaper} />
                    <p>
                      В прозореца за печат изберете хартия {paper}. Можете да смените размера и да
                      разпечатате отново същия номер.
                    </p>
                    {(active.courier === "econt" || paper === "A6") && (
                      <p className="text-xs">
                        PDF файлът се оразмерява пропорционално. При дребен баркод изберете A4 или
                        отворете{" "}
                        <a
                          className="underline"
                          href={pdf + "&original=1"}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          оригинала
                        </a>
                        .
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <a className={primary} href={pdf} target="_blank" rel="noopener noreferrer">
                        Печат на {paper}
                      </a>
                      <a className={secondary} href={pdf + "&download=1"}>
                        Изтегли PDF · {paper}
                      </a>
                      <button type="button" className="px-3 text-red-700 underline" onClick={cancel}>
                        Анулирай
                      </button>
                    </div>
                  </>
                ) : (
                  <p>Непотвърдена заявка. Проверете при куриера. Повторното издаване е блокирано.</p>
                )}
              </section>
            ) : (
              <>
                {panel.environment === "preview" && (
                  <p className="rounded-lg bg-boutique-warm p-3">
                    Тестова версия · Издаването и печатът са изключени. За примерна цена използвайте
                    „Сравни цени“ над списъка с поръчки.
                    {!panel.ready && " До изпълнение на SQL настройките остават само в тази форма."}
                  </p>
                )}
                {editing && sender ? (
                  <>
                    <SenderFields value={sender} change={setSender} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={primary} onClick={save}>
                        {panel.ready ? "Запази настройките" : "Приложи във формата"}
                      </button>
                      <button
                        type="button"
                        className={secondary}
                        onClick={() => {
                          setSender(panel.sender);
                          setEditing(false);
                          reset();
                        }}
                      >
                        Отказ
                      </button>
                    </div>
                  </>
                ) : null}
                <div className={editing ? "hidden" : "space-y-4"}>
                  <section className={section}>
                    <div className="flex flex-wrap justify-between gap-2">
                      <h3 className="font-semibold">Място на изпращане</h3>
                      <button
                        className="underline"
                        type="button"
                        onClick={() => {
                          reset();
                          setEditing(true);
                        }}
                      >
                        Настройки на подателя
                      </button>
                    </div>
                    {panel.sender.company && (
                      <p>
                        {panel.sender.company} · {panel.sender.contact} · {panel.sender.phone}
                      </p>
                    )}
                    <div className={grid}>
                      <label>
                        Куриер
                        <select
                          className={field}
                          value={c}
                          onChange={(e) =>
                            update({
                              courier: e.target.value as Courier,
                              from: 0,
                              fromLocker: false,
                              office: null,
                              city: null,
                            })
                          }
                        >
                          {couriers.map((v) => (
                            <option key={v} value={v}>
                              {courierName[v]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Изпращане от
                        <select
                          className={field}
                          value={draft.fromLocker ? "automat" : "office"}
                          onChange={(e) => {
                            const fromLocker = e.target.value === "automat";
                            update({ fromLocker, from: 0, packages: fromLocker ? 1 : draft.packages });
                          }}
                        >
                          <option value="office">Офис</option>
                          <option value="automat">Автомат</option>
                        </select>
                      </label>
                      <label className="sm:col-span-2">
                        {draft.fromLocker ? "Автомат на подателя" : "Офис на подателя"}
                        <select
                          className={field}
                          disabled={!origins.length}
                          value={draft.from}
                          onChange={(e) => update({ from: Number(e.target.value) })}
                        >
                          {!origins.length && (
                            <option value={0}>Добавете от настройките на подателя</option>
                          )}
                          {origins.map((b, i) => (
                            <option key={b.office.id} value={i}>
                              №{b.office.code || b.office.id} · {b.office.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {origins[draft.from] && (
                      <p className="text-sm">{origins[draft.from].office.fullAddress}</p>
                    )}
                    {draft.fromLocker && (
                      <p className="text-sm">
                        Един пакет. Проверете дали се побира в клетка.
                        {c === "speedy"
                          ? " За Спиди е необходим идентифициран профил. Максимално тегло 20 кг."
                          : " За Еконтомат размерите са до 61 × 44 × 37 см, а теглото до 50 кг."}
                      </p>
                    )}
                  </section>
                  <section className={section}>
                    <h3 className="font-semibold">Получател</h3>
                    <p className="break-words text-xs text-boutique-muted">
                      По поръчка ·{" "}
                      {order.courier === "speedy"
                        ? "Спиди"
                        : order.courier === "econt"
                          ? "Еконт"
                          : order.courier}{" "}
                      · {order.city} · {original}
                    </p>
                    <div className={grid}>
                      <label>
                        Име
                        <input
                          className={field}
                          value={draft.name}
                          onChange={(e) => update({ name: e.target.value })}
                        />
                      </label>
                      <label>
                        Телефон
                        <input
                          type="tel"
                          className={field}
                          value={draft.phone}
                          onChange={(e) => update({ phone: e.target.value })}
                        />
                      </label>
                    </div>
                    <label className="block">
                      Доставка до
                      <select
                        className={field}
                        value={draft.type}
                        onChange={(e) => {
                          const type = e.target.value as Destination;
                          update({
                            type,
                            city: null,
                            office: null,
                            inspect: type !== "automat",
                            packages: type === "automat" ? 1 : draft.packages,
                          });
                        }}
                      >
                        <option value="office">Офис</option>
                        <option value="automat">Автомат</option>
                        <option value="address">Адрес</option>
                      </select>
                    </label>
                    <WaybillLocation
                      key={c + draft.type}
                      courier={c}
                      type={draft.type}
                      initialCity={draft.city?.name || order.city || ""}
                      originalOffice={c === order.courier ? original : undefined}
                      onSelect={(city, office) => update({ city, office })}
                    />
                    {draft.type === "address" && (
                      <label className="block">
                        Точен адрес
                        <input
                          className={field}
                          value={draft.address}
                          onChange={(e) => update({ address: e.target.value })}
                        />
                      </label>
                    )}
                  </section>
                  <section className={section}>
                    <h3 className="font-semibold">Пратка и плащане</h3>
                    <label className="block">
                      Съдържание
                      <input
                        className={field}
                        value={draft.contents}
                        onChange={(e) => update({ contents: e.target.value })}
                      />
                    </label>
                    <div className={grid}>
                      <label>
                        Общо тегло (кг)
                        <input
                          inputMode="decimal"
                          placeholder="Задължително"
                          className={field}
                          value={draft.weight}
                          onChange={(e) => update({ weight: e.target.value })}
                        />
                      </label>
                      <label>
                        Брой пакети
                        <input
                          className={field}
                          type="number"
                          min={1}
                          max={99}
                          disabled={draft.type === "automat" || draft.fromLocker}
                          value={draft.packages || ""}
                          onChange={(e) => update({ packages: Number(e.target.value) })}
                        />
                      </label>
                    </div>
                    <label className="block">
                      Доставка за сметка на
                      <select
                        className={field}
                        value={draft.payer}
                        onChange={(e) => update({ payer: e.target.value as Draft["payer"] })}
                      >
                        <option value="RECIPIENT">Получателя</option>
                        <option value="SENDER">Подателя</option>
                      </select>
                    </label>
                    <label className="block">
                      <input
                        type="checkbox"
                        checked={draft.cod}
                        onChange={(e) => update({ cod: e.target.checked })}
                      />{" "}
                      Наложен платеж ·{" "}
                      {draft.cod
                        ? Number(order.total_price).toFixed(2) + " " + order.currency
                        : "без събиране на сума"}
                    </label>
                    {draft.cod && (
                      <p className="text-xs">
                        По банков път ·{" "}
                        {c === "econt" && panel.sender.econtAgreement
                          ? "споразумение …" + panel.sender.econtAgreement.suffix
                          : panel[c].bank
                            ? "по договор"
                            : "очаква потвърждение на договора"}
                      </p>
                    )}
                    <label className="block">
                      <input
                        type="checkbox"
                        disabled={draft.type === "automat"}
                        checked={draft.inspect}
                        onChange={(e) => update({ inspect: e.target.checked })}
                      />{" "}
                      Преглед преди плащане {draft.type === "automat" && "(не се предлага за автомат)"}
                    </label>
                    {draft.inspect && c === "speedy" && (
                      <p className="text-xs">При отказ връщането е за сметка на подателя.</p>
                    )}
                  </section>
                  {!available && panel.environment === "production" && (
                    <p>Издаването е изключено. Проверете настройките на куриера и договора.</p>
                  )}
                  {price && (
                    <section className={section}>
                      <strong>Цена за доставка · {price}</strong>
                      <p>
                        От {draft.fromLocker ? "автомат" : "офис"} · {origins[draft.from]?.office.name}
                      </p>
                      <p>
                        {courierName[c]} · {draft.name} · {draft.city?.name} ·{" "}
                        {draft.office?.name || draft.address}
                      </p>
                      <label className="block">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setChecked(e.target.checked)}
                        />{" "}
                        Потвърждавам издаване на реална товарителница{" "}
                        {draft.cod
                          ? "с наложен платеж " + amount.toFixed(2) + " €"
                          : "без наложен платеж"}
                        .
                      </label>
                    </section>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={secondary} onClick={() => submit(false)}>
                      {available ? "Изчисли доставка" : "Провери полетата"}
                    </button>
                    {available && (
                      <button
                        type="button"
                        className={primary}
                        disabled={!checked || !price}
                        onClick={() => submit(true)}
                      >
                        Създай товарителница
                      </button>
                    )}
                  </div>
                </div>
              </>
            ))}
        </fieldset>
        <div className="sticky bottom-0 bg-white" aria-live="polite">
          {busy && <p className="p-3">Моля, изчакайте…</p>}
          {error && (
            <p role="alert" className="p-3 text-red-700">
              {error}
            </p>
          )}
          {message && <p className="p-3 text-boutique-ink">{message}</p>}
        </div>
      </dialog>
    </div>
  );
}
