"use client";

import { useState } from "react";
import { defaultPaper, paperSizes, type Paper } from "@/lib/shipping/paper";

export function PaperChoice({ paper, change }: { paper: Paper; change: (value: Paper) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Формат за печат</legend>
      <div className="flex flex-wrap gap-2">
        {(["A6", "A4"] as const).map((size) => (
          <button
            type="button"
            key={size}
            aria-pressed={paper === size}
            onClick={() => change(size)}
            className={
              "rounded-lg border px-3 py-2 text-left " +
              (paper === size
                ? "border-boutique-sage-deep bg-boutique-sage-deep text-boutique-on-sage"
                : "border-boutique-line bg-white")
            }
          >
            <strong>{size}</strong> <span className="text-xs">{paperSizes[size].join(" × ")} мм</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function PrintSample() {
  const [paper, change] = useState<Paper>(defaultPaper);
  return (
    <details className="mt-4 rounded-xl border border-boutique-line bg-boutique-bg p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Пробен печат · A6 и A4</summary>
      <div className="mt-4 space-y-3">
        <PaperChoice paper={paper} change={change} />
        <p>
          В прозореца за печат изберете хартия {paper} и мащаб 100%. Контролната линия трябва да е 5 см.
        </p>
        <a
          className="inline-block rounded-lg border border-boutique-line bg-white px-4 py-2 font-medium"
          href={"/print/waybill-test-" + paper + ".pdf"}
          target="_blank"
          rel="noopener noreferrer"
        >
          Отвори пробна страница · {paper}
        </a>
      </div>
    </details>
  );
}
