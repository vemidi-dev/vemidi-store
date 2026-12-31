import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { checkIsAdmin } from "@/lib/supabase/admin-auth";
import { getEcontOfficesForDelivery, searchEcontCities } from "./econt";
import { getSpeedyOfficesForDelivery, searchSpeedyCities } from "./speedy";
import { requireField, type City, type Courier, type Destination, type Office } from "./waybill";

export const environment = process.env.VERCEL_ENV === "production" ? "production" : "preview";
export async function waybillAdmin() {
  const auth = await createClient();
  const user = (await auth?.auth.getUser())?.data.user;
  requireField(
    auth && user && (await checkIsAdmin(auth, user.id)).isAdmin,
    "Влезте като администратор.",
  );
  const db = createServiceClient();
  requireField(db, "Липсва сървърна връзка със Supabase.");
  return { db, admin: user.id };
}

export async function verifyLocation(c: Courier, city: City, type: Destination, office: Office | null) {
  const cities = await (c === "speedy" ? searchSpeedyCities : searchEcontCities)(city.name);
  const match = cities.find((v) => v.id === city.id);
  requireField(match, "Изберете отново населеното място.");
  if (type === "address") return { city: match, office: null };
  const offices = await (c === "speedy" ? getSpeedyOfficesForDelivery : getEcontOfficesForDelivery)(
    match.id,
    type,
  );
  const branch = offices.find((v) => v.id === office?.id && v.isAPS === (type === "automat"));
  requireField(
    branch,
    type === "automat"
      ? "Автоматът не е наличен. Изберете друг от списъка."
      : "Офисът не е наличен. Изберете друг от списъка.",
  );
  return { city: match, office: branch };
}
