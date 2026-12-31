export const paperSizes = { A6: [105, 148], A4: [210, 297] } as const;
export type Paper = keyof typeof paperSizes;
export const defaultPaper: Paper = "A6";

export function parsePaper(value: string | null): Paper | null {
  if (value === null) return defaultPaper;
  return value === "A4" || value === "A6" ? value : null;
}
