import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { prepareCategoryFormImages } from "@/lib/admin/category-form-images";
import { adminFormFields } from "@/lib/admin/form-fields";

test("category card and cover photos are compressed together and text fields remain intact", async () => {
  const data = new FormData();
  const original = new File([new Uint8Array(5 * 1024 * 1024)], "category.png", {type: "image/png"});
  const cover = new File([new Uint8Array(4 * 1024 * 1024)], "cover.jpg", {type: "image/jpeg"});
  data.set(adminFormFields.category.imageFile, original);
  data.set(adminFormFields.category.coverImageFile, cover);
  data.set("name", "Подаръци за учители");
  data.set("is_visible", "on");
  await prepareCategoryFormImages(data, async files => {
    assert.equal(files.length, 2);
    assert.deepEqual(files.map(file => file.name), ["category.png", "cover.jpg"]);
    return {files: files.map(file => new File(["small"], file.name, {type: "image/webp"})),
      originalBytes: original.size + cover.size, preparedBytes: 10, compressedCount: 2};
  });
  assert.equal((data.get(adminFormFields.category.imageFile) as File).type, "image/webp");
  assert.equal((data.get(adminFormFields.category.coverImageFile) as File).size, 5);
  assert.equal(data.get("name"), "Подаръци за учители");
  assert.equal(data.get("is_visible"), "on");
  assert.equal(original.size, 5 * 1024 * 1024);
});

test("oversized category requests fail before contacting the server if compression is insufficient", async () => {
  const data = new FormData();
  data.set(adminFormFields.category.imageFile, new File([new Uint8Array(4 * 1024 * 1024)], "large.png", {type: "image/png"}));
  await assert.rejects(prepareCategoryFormImages(data, async files => ({
    files, originalBytes: files[0].size, preparedBytes: files[0].size, compressedCount: 0,
  })), /прекалено големи/);
  const text = new FormData();
  text.set("seo_body", "a".repeat(4 * 1024 * 1024));
  await assert.rejects(prepareCategoryFormImages(text), /прекалено големи/);
});

test("empty image fields work and unsupported files produce a readable validation error", async () => {
  const empty = new FormData();
  empty.set(adminFormFields.category.imageFile, new File([], ""));
  assert.equal(await prepareCategoryFormImages(empty), empty);
  const invalid = new FormData();
  invalid.set(adminFormFields.category.imageFile, new File(["x"], "image.svg", {type: "image/svg+xml"}));
  await assert.rejects(prepareCategoryFormImages(invalid), /PNG, JPG или WEBP/);
});

test("category forms preserve entered fields after server validation and transport errors", () => {
  const source = readFileSync("components/admin/category-redirecting-form.tsx", "utf8");
  assert.match(source, /event.preventDefault\(\)/);
  assert.match(source, /await prepareCategoryFormImages\(formData\)/);
  assert.match(source, /target.searchParams.get\("error"\)/);
  assert.match(source, /fieldset disabled=\{pending\}/);
  assert.ok(!source.includes("useFormStatus"));
  assert.ok(!source.includes(".reset("));
});
