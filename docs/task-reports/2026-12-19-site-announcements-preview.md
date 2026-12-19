# Site announcements preview

Preview: https://vemidi-store-rfk5hbwq2-ve-mi-di.vercel.app
Admin: /admin?tab=announcements
Production was not deployed or promoted.

## Behavior
- One editable announcement per environment, with free short and detailed text, enabled/sticky/required acknowledgement flags, Sofia schedule, templates, responsive preview, and last 20 archived revisions.
- Preview settings use announcements.preview; production uses announcements.live. Existing site_content storage and admin RLS are reused. The generic copy editor excludes announcement data.
- The compact banner is BELOW the header and main navigation, sharing their sticky container so they cannot overlap. Details use a native modal dialog. Informational banners may be dismissed for the tab session; mandatory banners remain visible.
- Cart notice and a separate explicit checkout acceptance button. Live updates invalidate earlier acceptance. Schedule boundaries are handled on already-open pages; updates are polled every 30 seconds and on focus. A failed checkout refresh blocks submission while preserving inputs.
- SQL wrapper validates the active revision and stores text/revision/server timestamp in orders.raw_payload.announcementAcceptance atomically with order creation. Existing checkout pricing, attribution and coupons are delegated to create_store_order.
- Retries return the previously created order before validating a newer notice and preserve the original snapshot. Server checks cannot be bypassed by hiding the client notice. Snapshot appears in admin details and both order emails.
- Public workshop registration remains independent of product checkout acknowledgement.

## Migration
User executed supabase/site_announcements.sql successfully. Confirmed readiness RPC and a safe rejection of an empty, unacknowledged request against preview settings. No real order or outgoing email was created by these checks.

## Validation
- TypeScript check passed; targeted ESLint passed with only the pre-existing checkout lines dependency warning.
- Standard release unit suite passed.
- 15 targeted announcement/order-email tests passed, including HTML escaping.
- 16 isolated PostgreSQL checks passed with a stub existing checkout: absent/forged/stale revision, snapshot, idempotent retry, future/expired/disabled/informational notices, coupon and attribution delegation, rollback, migration re-run, denied anonymous execution.
- Vercel preview build completed successfully (dpl_9tHXQTyp3n3F9tcz7WY2waNPYZ2D).

Test fixture: clearly marked example announcement in announcements.preview only. No live settings changed. Test packages and browser profiles live outside the repository in a temporary directory.

Final browser checks passed on the updated preview: widths 320/390/768/1440/1920, no horizontal overflow, banner immediately below sticky header/menu, details dialog, mandatory acceptance, changed revision invalidation, preserved customer input, API failure blocks submission, scheduled activation/expiry without reload, nonsticky mode scrolls away, informational dismissal. No browser runtime errors. Banner heights were 47.25px on phones and 41.5px on tablet/desktop. No order was submitted.
