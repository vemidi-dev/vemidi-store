"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  buildOrdersListHref,
  describeOrderDeleteError,
  isOrderStatus,
  parseOrdersQuery,
} from "@/lib/admin/orders";
import { checkIsAdmin } from "@/lib/supabase/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/is-uuid";
import { parseOrderNote } from "@/lib/admin/order-note";

function redirectToOrders(
  kind: "success" | "error",
  message: string,
  query: ReturnType<typeof parseOrdersQuery>,
): never {
  const params = new URLSearchParams(buildOrdersListHref(query).split("?")[1] ?? "");
  params.set(kind, message);
  redirect(`/admin?${params.toString()}`);
}

function parseReturnQuery(formData: FormData) {
  return parseOrdersQuery({
    status: String(formData.get("return_status") ?? ""),
    search: String(formData.get("return_q") ?? ""),
    orderId: String(formData.get("return_order_id") ?? ""),
    source: String(formData.get("return_source") ?? ""),
    dateFrom: String(formData.get("return_date_from") ?? ""),
    dateTo: String(formData.get("return_date_to") ?? ""),
    payment: String(formData.get("return_payment") ?? ""),
    delivery: String(formData.get("return_delivery") ?? ""),
    sort: String(formData.get("return_sort") ?? ""),
    page: String(formData.get("return_page") ?? ""),
    pageSize: String(formData.get("return_page_size") ?? ""),
  });
}

export async function updateOrderStatus(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();
  const query = parseReturnQuery(formData);

  if (!id || !isOrderStatus(status)) {
    redirectToOrders("error", "Невалидни данни за поръчката.", query);
  }

  const supabase = await createClient();
  if (!supabase) {
    redirectToOrders("error", "Supabase не е конфигуриран.", query);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login?message=Моля, влезте като администратор.");
  }

  const { isAdmin, error: adminError } = await checkIsAdmin(supabase, user.id);
  if (adminError || !isAdmin) {
    redirect("/admin/login?message=Профилът няма администраторски права.");
  }

  const { error } = await supabase.from("orders").update({ status }).eq("id", id);
  if (error) {
    redirectToOrders("error", "Статусът не беше променен.", query);
  }

  revalidatePath("/admin");
  redirectToOrders("success", "Статусът на поръчката е обновен.", query);
}

export async function deleteOrder(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  const query = parseReturnQuery(formData);
  const queryWithoutOrder = { ...query, orderId: "" };

  if (!id || !isUuid(id)) {
    redirectToOrders("error", "Невалидни данни за поръчката.", queryWithoutOrder);
  }

  const supabase = await createClient();
  if (!supabase) {
    redirectToOrders("error", "Supabase не е конфигуриран.", queryWithoutOrder);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login?message=Моля, влезте като администратор.");
  }

  const { isAdmin, error: adminError } = await checkIsAdmin(supabase, user.id);
  if (adminError || !isAdmin) {
    redirect("/admin/login?message=Профилът няма администраторски права.");
  }

  const { error, count } = await supabase
    .from("orders")
    .delete({ count: "exact" })
    .eq("id", id);

  if (error) {
    redirectToOrders("error", describeOrderDeleteError(error), queryWithoutOrder);
  }

  if (!count) {
    redirectToOrders(
      "error",
      "Поръчката не беше намерена или вече е изтрита.",
      queryWithoutOrder,
    );
  }

  revalidatePath("/admin");
  redirect(`/admin?tab=orders&success=${encodeURIComponent("Поръчката е изтрита.")}`);
}

export async function saveOrderNote(id: string, value: string) {
  const note = parseOrderNote(id, value);
  if (!note) return { error: "Проверете поръчката и дължината на коментара." };

  const supabase = await createClient();
  if (!supabase) return { error: "Няма връзка с базата. Опитайте отново." };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !(await checkIsAdmin(supabase, user.id)).isAdmin) {
    return { error: "Влезте отново като администратор в друг прозорец и повторете записа." };
  }

  const notes = supabase.from("order_admin_notes");
  const { error } = note.body
    ? await notes.upsert({ ...note, admin_id: user.id }, { onConflict: "order_id,admin_id" })
    : await notes.delete().eq("order_id", note.order_id).eq("admin_id", user.id);

  if (error) return { error: "Коментарът не е запазен. Опитайте отново." };
  revalidatePath("/admin");
  return { body: note.body };
}
