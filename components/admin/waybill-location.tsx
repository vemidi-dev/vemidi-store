"use client";

import { useEffect, useRef, useState } from "react";
import type { City, Courier, Destination, Office } from "@/lib/shipping/waybill";
import { adminFieldClass } from "./styles";
import { filterOffices } from "@/lib/shipping/waybill";

type Props = {
  courier: Courier;
  type: Destination;
  initialCity?: string;
  originalOffice?: string;
  onSelect: (city: City | null, office: Office | null) => void;
};

export function WaybillLocation({ courier, type, initialCity = "", originalOffice, onSelect }: Props) {
  const [query, setQuery] = useState(initialCity);
  const [cities, setCities] = useState<City[]>([]);
  const [city, setCity] = useState<City | null>(null);
  const [offices, setOffices] = useState<Office[]>([]);
  const [filter, setFilter] = useState("");
  const matches = filterOffices(offices, filter);
  const [selected, setSelected] = useState<Office | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);

  async function lookup(path: string) {
    task.current?.abort();
    const request = new AbortController();
    task.current = request;
    const response = await fetch("/api/shipping/" + courier + "/" + path, { signal: request.signal });
    const data = await response.json();
    request.signal.throwIfAborted();
    if (!response.ok) throw new Error(data.error);
    return data;
  }
  async function choose(next: City | null) {
    setCity(next);
    setFilter("");
    setSelected(null);
    setOffices([]);
    onSelect(next, null);
    if (!next || type === "address") return;
    setBusy(true);
    setMessage("");
    try {
      const data = await lookup("offices?cityId=" + next.id + "&deliveryType=" + type);
      const list: Office[] = data.offices;
      setOffices(list);
      if (!list.length) setMessage("Няма намерени обекти за този вид доставка.");
      const matched = list.find(
        (o) =>
          originalOffice === o.name + " — " + o.fullAddress ||
          originalOffice === o.name + " — " + o.fullAddress + " (ID: " + o.id + ")",
      );
      if (matched) {
        setSelected(matched);
        onSelect(next, matched);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Опитайте отново.");
    } finally {
      setBusy(false);
    }
  }
  async function search() {
    setBusy(true);
    setMessage("");
    setCities([]);
    await choose(null);
    try {
      const { cities: list } = await lookup("cities?q=" + encodeURIComponent(query.trim()));
      setCities(list);
      if (!list.length) setMessage("Няма резултат. Проверете името на населеното място.");
      if (list.length === 1) await choose(list[0]);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Опитайте отново.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          Населено място
          <input
            className={adminFieldClass}
            value={query}
            disabled={busy}
            maxLength={40}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim().length >= 2) {
                e.preventDefault();
                void search();
              }
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setCities([]);
              setMessage("");
              void choose(null);
            }}
          />
        </label>
        <button
          type="button"
          className="rounded-lg border border-boutique-line px-4 py-2.5 disabled:opacity-50"
          disabled={busy || query.trim().length < 2}
          onClick={search}
        >
          {busy ? "Търсене…" : "Търси"}
        </button>
      </div>
      {cities.length > 0 && (
        <label className="block">
          Изберете населено място
          <select
            className={adminFieldClass}
            value={city?.id ?? ""}
            disabled={busy}
            onChange={(e) => void choose(cities.find((v) => v.id === Number(e.target.value)) ?? null)}
          >
            <option value="">Изберете от списъка</option>
            {cities.map((v) => (
              <option key={v.id} value={v.id}>
                {[v.name, v.postCode, v.regionName].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </label>
      )}
      {offices.length > 0 && (
        <label className="block">
          Търсене по номер, име, квартал или адрес
          <input
            className={adminFieldClass}
            type="search"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              if (selected) {
                setSelected(null);
                onSelect(city, null);
              }
            }}
          />
          <span role="status" className="text-xs">
            {matches.length
              ? `Намерени ${matches.length} от ${offices.length}`
              : "Няма съвпадения. Опитайте с друг номер или част от адреса."}
          </span>
        </label>
      )}
      {matches.length > 0 && (
        <label className="block">
          {type === "automat" ? "Автомат" : "Офис"}
          <select
            className={adminFieldClass}
            value={selected?.id ?? ""}
            onChange={(e) => {
              const office = offices.find((o) => o.id === Number(e.target.value)) ?? null;
              setSelected(office);
              onSelect(city, office);
            }}
          >
            <option value="">Изберете от списъка</option>
            {matches.map((o) => (
              <option key={o.id} value={o.id}>
                №{o.code || o.id} · {o.name} · {o.fullAddress}
              </option>
            ))}
          </select>
          {selected && (
            <span className="mt-1 block text-xs text-boutique-muted">{selected.fullAddress}</span>
          )}
        </label>
      )}
      {message && (
        <p role="alert" className="text-red-700">
          {message}
        </p>
      )}
    </div>
  );
}
