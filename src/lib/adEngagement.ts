import { supabase } from "./supabase";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Publish date & time ko Indian format mein dikhayega (e.g. "11 Dec 2026, 12:10 PM")
export function formatPublishDateTime(isoDate?: string | null): string {
  if (!isoDate) return "Recently Listed";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "Recently Listed";

  const day = String(d.getDate()).padStart(2, "0");
  const month = MONTHS[d.getMonth()];
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
}

// Agar ad 24 ghante ke andar publish hua hai to true return karega
export function isJustListed(isoDate?: string | null): boolean {
  if (!isoDate) return true;
  const createdMs = new Date(isoDate).getTime();
  if (Number.isNaN(createdMs)) return true;
  const diffHours = (Date.now() - createdMs) / (1000 * 60 * 60);
  return diffHours >= 0 && diffHours <= 24;
}

// Customer jab ad khole tab live view count +1 karein
export async function recordAdView(adId: string): Promise<number | null> {
  const { data, error } = await supabase.rpc("increment_ad_views", {
    p_ad_id: String(adId),
  });
  if (error) return null;
  return typeof data === "number" ? data : null;
}

// Like dabane par live likes_count update karein
export async function updateAdLikeCount(
  adId: string,
  liked: boolean
): Promise<number | null> {
  const { data, error } = await supabase.rpc("toggle_ad_like", {
    p_ad_id: String(adId),
    p_delta: liked ? 1 : -1,
  });
  if (error) return null;
  return typeof data === "number" ? data : null;
}

// Kisi ad ke views aur likes ko real-time mein live sunne ke liye
export function subscribeToAdStats(
  adId: string,
  onUpdate: (stats: { views_count: number; likes_count: number }) => void
) {
  const channel = supabase
    .channel(`ad-live-stats-${adId}-${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "ads",
        filter: `id=eq.${adId}`,
      },
      (payload) => {
        const updated = payload.new as any;
        onUpdate({
          views_count: Number(updated.views_count || 0),
          likes_count: Number(updated.likes_count || 0),
        });
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}