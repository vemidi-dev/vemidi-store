import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  activeAnnouncement,
  announcementStatus,
  emptyAnnouncement,
  parseAnnouncement,
  getOrderAnnouncement,
  announcementText,
  type Announcement,
} from "@/lib/announcements/model";
import { parseEventDateTime } from "@/lib/events/event-datetime";
const notice: Announcement = {
  ...emptyAnnouncement,
  revision: "r1",
  shortText: "Пауза",
  details: "Обработваме от 4 януари.",
  enabled: true,
  requireAcceptance: true,
  startsAt: "2026-12-20T08:00:00Z",
  endsAt: "2027-01-04T08:00:00Z",
};
test("announcement has exclusive end and inclusive start", () => {
  assert.equal(
    announcementStatus(notice, Date.parse("2026-12-20T07:59:59Z")),
    "scheduled",
  );
  assert.equal(
    activeAnnouncement(notice, Date.parse(notice.startsAt!))?.revision,
    "r1",
  );
  assert.equal(activeAnnouncement(notice, Date.parse(notice.endsAt!)), null);
  assert.equal(announcementStatus({ ...notice, enabled: false }), "draft");
});
test("empty settings default to disabled; malformed config is not silently ignored", () => {
  assert.equal(parseAnnouncement(null).enabled, false);
  assert.throws(() => parseAnnouncement("{bad"));
  assert.throws(() =>
    parseAnnouncement(JSON.stringify({ ...notice, enabled: "true" })),
  );
  assert.throws(() =>
    parseAnnouncement(JSON.stringify({ ...notice, startsAt: "bad" })),
  );
  assert.throws(() =>
    parseAnnouncement(JSON.stringify({ ...notice, shortText: "" })),
  );
});
test("Sofia schedules support winter and summer 24 hour times", () => {
  assert.equal(
    parseEventDateTime("20/12/2026 14:30"),
    "2026-12-20T12:30:00.000Z",
  );
  assert.equal(
    parseEventDateTime("20/07/2026 14:30"),
    "2026-07-20T11:30:00.000Z",
  );
  assert.equal(parseEventDateTime("31/02/2026 14:30"), undefined);
});
test("order snapshot keeps original full text after settings are edited", () => {
  const raw = {
    announcementAcceptance: {
      revision: "r1",
      text: announcementText(notice),
      acceptedAt: "2026-12-21T08:00:00Z",
    },
  };
  assert.equal(getOrderAnnouncement(raw)?.text, "Обработваме от 4 януари.");
  assert.equal(announcementText({ ...notice, details: "" }), "Пауза");
  assert.equal(
    getOrderAnnouncement({ announcementAcceptance: { revision: 1 } }),
    null,
  );
  assert.equal(getOrderAnnouncement(null), null);
});
test("checkout migration checks acceptance in order transaction and returns retries before new notice checks", () => {
  const sql = readFileSync("supabase/site_announcements.sql", "utf8");
  assert.ok(
    sql.indexOf("if v_order_id is not null then return v_order_id") <
      sql.indexOf("announcement_acceptance_required"),
  );
  assert.ok(sql.includes("for share"));
  assert.ok(sql.includes("pg_advisory_xact_lock"));
  assert.ok(sql.includes("announcementAcceptance"));
  assert.ok(sql.includes("to service_role"));
  assert.ok(sql.includes("from public,anon,authenticated"));
});
