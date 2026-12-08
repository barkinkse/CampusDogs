/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
function connect() {
  if (!url || !key) throw Error("Sunucu bağlantısı yapılandırılmadı.");
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
let client: ReturnType<typeof connect>;
export function db() {
  return (client ??= connect());
}

export const dogs = async () =>
  (
    await db()
      .from("dogs")
      .select(
        "id,name,gender,description,photo_path,estimated_birth_date,public_health_status,public_care_info",
      )
      .eq("is_active", true)
      .order("name")
      .throwOnError()
  ).data;
export type Dog = Awaited<ReturnType<typeof dogs>>[number];
export function photo(path: string | null) {
  if (!path) return "/icons/paw.png";
  return /^https?:\/\//i.test(path)
    ? path
    : db().storage.from("dog-images").getPublicUrl(path).data.publicUrl;
}
export async function dog(id: string) {
  const row = (await dogs()).find((d) => d.id === id);
  if (!row) throw new Response("Köpek bulunamadı.", { status: 404 });
  return row;
}
export async function profile(id: string) {
  const [record, care, health] = await Promise.all([
    dog(id),
    db()
      .from("dog_care_icons")
      .select("care_icons(icon_key,name,description)")
      .eq("dog_id", id)
      .throwOnError(),
    db()
      .from("health_records")
      .select("id,title,description,recorded_at,status")
      .eq("dog_id", id)
      .eq("is_public", true)
      .order("recorded_at", { ascending: false })
      .throwOnError(),
  ]);
  return { record, care: care.data, health: health.data };
}
export async function locations() {
  const [active, rows] = await Promise.all([
    dogs(),
    db()
      .from("dog_locations")
      .select("dog_id,latitude,longitude,updated_at")
      .throwOnError(),
  ]);
  return active.flatMap((d) =>
    rows.data
      .filter(
        (p) =>
          p.dog_id === d.id &&
          Number.isFinite(p.latitude) &&
          Math.abs(p.latitude) <= 90 &&
          Number.isFinite(p.longitude) &&
          Math.abs(p.longitude) <= 180,
      )
      .map((p) => ({ ...p, name: d.name, photo_path: d.photo_path })),
  );
}
export const announcements = async () =>
  (
    await db()
      .from("announcements")
      .select("id,title,body,published_at,image_path")
      .eq("is_published", true)
      .order("published_at", { ascending: false })
      .throwOnError()
  ).data;
export const date = (value: string | null, includeTime = false) =>
  value ? new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", ...(includeTime ? {hour: "2-digit", minute: "2-digit"} as const : {}) }).format(new Date(value)) : "Yayın tarihi belirtilmedi";
export const statuses: Record<string, string> = {
  normal: "Normal",
  under_observation: "Gözlem Altında",
  under_treatment: "Tedavi Altında",
  recovering: "İyileşiyor",
};
export const icons = [
  ["vision_sensitivity", "Görme Hassasiyeti", "vision-sensitivity.png", 1.75],
  [
    "hearing_sensitivity",
    "İşitme Hassasiyeti",
    "hearing-sensitivity.png",
    1.5,
  ],
  ["limit_running", "Koşma Kısıtı", "limit-running.webp", 1.45],
  ["special_diet", "Özel Beslenme", "special-diet.png", 1.5],
  ["recovery", "Yaralı", "recovery.webp", 1.9],
] as const;
