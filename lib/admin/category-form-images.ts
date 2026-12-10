"use client";

import { adminFormFields } from "@/lib/admin/form-fields";
import { prepareProductImportImages } from "@/lib/admin/product-json-import-v2/client-image-compress";

const SAFE_CATEGORY_FORM_BYTES = 3.5 * 1024 * 1024;
const CATEGORY_IMAGE_FIELDS = [
  adminFormFields.category.imageFile,
  adminFormFields.category.coverImageFile,
];
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function prepareCategoryFormImages(
  data: FormData,
  prepareImages = prepareProductImportImages,
) {
  const uploads = CATEGORY_IMAGE_FIELDS.flatMap((name) => {
    const file = data.get(name);
    return file instanceof File && file.size > 0 ? [{ name, file }] : [];
  });
  for (const { file } of uploads) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      throw new Error("Снимките на категорията трябва да са PNG, JPG или WEBP.");
    }
  }

  if (uploads.length) {
    const prepared = await prepareImages(uploads.map(upload => upload.file));
    uploads.forEach((upload, index) => data.set(upload.name, prepared.files[index]));
  }

  let payloadBytes = 0;
  for (const [name, value] of data.entries()) {
    payloadBytes += new Blob([name]).size + 256;
    payloadBytes += typeof value === "string" ? new Blob([value]).size : value.size;
  }
  if (payloadBytes > SAFE_CATEGORY_FORM_BYTES) {
    throw new Error("Снимките или текстът са прекалено големи дори след компресиране. Изберете по-малки снимки и опитайте отново. Попълнените данни остават във формата.");
  }
  return data;
}
