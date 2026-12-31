import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  decodePDFRawStream,
  type PDFPage,
} from "pdf-lib";
import { paperSizes, type Paper } from "./paper";

// Econt sometimes places just one label Form XObject on a landscape A4.
// Trust its bounds only if it is the entire drawing. For other layouts
// (extra text, multiple labels, rotations) retain the complete page.
function singleLabel(page: PDFPage) {
  const stream = page.node.Contents();
  if (!(stream instanceof PDFRawStream) || page.getRotation().angle !== 0 || page.node.Annots()?.size())
    return;
  const ops = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1").trim();
  const placement =
    /^2 J\s+[\d.]+ w\s+q 1(?:\.0+)? 0 0 1(?:\.0+)? ([\d.]+) ([\d.]+) cm\s+\/(TPL\d+) Do Q$/.exec(ops);
  if (!placement) return;
  const resources = page.node.Resources()?.lookup(PDFName.of("XObject"));
  if (!(resources instanceof PDFDict)) return;
  const form = resources.lookup(PDFName.of(placement[3]));
  if (
    !(form instanceof PDFRawStream) ||
    form.dict.get(PDFName.of("Subtype")) !== PDFName.of("Form") ||
    form.dict.has(PDFName.of("Matrix"))
  )
    return;
  const box = form.dict.lookup(PDFName.of("BBox"));
  if (!(box instanceof PDFArray) || box.size() !== 4) return;
  const [left, bottom, right, top] = box
    .asArray()
    .map((n) => (n instanceof PDFNumber ? n.asNumber() : NaN));
  const x = Number(placement[1]) + Math.min(left, right),
    y = Number(placement[2]) + Math.min(bottom, top);
  const width = Math.abs(right - left),
    height = Math.abs(top - bottom);
  const crop = page.getCropBox();
  if (
    width > 0 &&
    height > 0 &&
    x >= crop.x &&
    y >= crop.y &&
    x + width <= crop.x + crop.width &&
    y + height <= crop.y + crop.height
  )
    return { x, y, width, height };
}

export async function fitWaybill(
  file: ArrayBuffer,
  paper: Paper,
  printerMargins = false,
): Promise<ArrayBuffer> {
  const source = await PDFDocument.load(file, { updateMetadata: false });
  const pages = source.getPages();
  if (!pages.length) throw new Error("Missing waybill pages");
  const [short, long] = paperSizes[paper].map((mm) => (mm * 72) / 25.4);
  const target = await PDFDocument.create();
  let changed = false;
  for (const page of pages) {
    const label = paper === "A6" && !printerMargins ? singleLabel(page) : undefined;
    const { x, y, width, height } = label ?? page.getCropBox();
    if (!(width > 0 && height > 0)) throw new Error("Invalid page size");
    const [w, h] = !label && width > height ? [long, short] : [short, long];
    if (!label && !printerMargins && Math.abs(width - w) < 1 && Math.abs(height - h) < 1) {
      const [copy] = await target.copyPages(source, [target.getPageCount()]);
      target.addPage(copy);
      continue;
    }
    changed = true;
    const sheet = target.addPage([w, h]);
    sheet.setRotation(page.getRotation());
    const embedded = await target.embedPage(page, {
      left: x,
      bottom: y,
      right: x + width,
      top: y + height,
    });
    const margin = label || printerMargins ? (5 * 72) / 25.4 : 0;
    const scale = Math.min((w - 2 * margin) / width, (h - 2 * margin) / height);
    sheet.drawPage(embedded, {
      x: (w - width * scale) / 2,
      y: (h - height * scale) / 2,
      width: width * scale,
      height: height * scale,
    });
  }
  if (!changed) return file;
  return new Uint8Array(await target.save()).buffer;
}
