import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { supabase } from "./supabase";

const EAS_PROJECT_ID = "b430109f-a847-4913-8cfd-166f04d5a50e";

// App foreground mein ho tab bhi pop-up banner aur sound dikhayein
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
} catch {}

export interface AppNotification {
  id: number;
  user_id: number | null;
  title: string;
  body: string;
  type: "ad" | "message" | "promo" | string;
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

// 1. Permission maang kar Android Heads-Up Channel aur Push Token register karein
export async function registerForPushNotificationsAsync(
  userId: number
): Promise<string | null> {
  try {
    if (Platform.OS === "android") {
      try {
        await Notifications.setNotificationChannelAsync("scout-alerts", {
          name: "Scout Alerts & Messages",
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#E64A00",
          enableVibrate: true,
          showBadge: true,
        });
      } catch {
        // Expo Go mein channel creation unsupported ho to ignore karein
      }
    }

    if (!Device.isDevice) {
      return null;
    }

    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: EAS_PROJECT_ID,
    });
    const token = tokenData.data;

    if (token && userId) {
      await supabase
        .from("users")
        .update({ expo_push_token: token })
        .eq("id", userId);
    }
    return token;
  } catch {
    return null;
  }
}

// 2. Phone ki screen par turant Pop-Up Notification dikhayein (App ke andar ya baahar)
export async function triggerLocalPopupNotification(
  title: string,
  body: string,
  data?: Record<string, any>
) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: data || {},
      },
      trigger:
        Platform.OS === "android" ? { channelId: "scout-alerts" } : null,
    });
  } catch {
    // Agar native module unavailable ho to app crash na ho
  }
}

// 3. Kisi ek user ko Notification bhejein (Chat message ya personal alert ke liye)
export async function sendNotificationToUser(params: {
  targetUserId: number;
  title: string;
  body: string;
  type: "ad" | "message" | "promo";
  referenceId?: string;
}) {
  const { targetUserId, title, body, type, referenceId } = params;

  // Bell icon list ke liye Supabase table mein save karein
  await supabase.from("notifications").insert([
    {
      user_id: targetUserId,
      title,
      body,
      type,
      reference_id: referenceId || null,
      is_read: false,
    },
  ]);

  // Agar user ka app band (killed) hai to Expo Push server se pop-up bhejein
  const { data: targetUser } = await supabase
    .from("users")
    .select("expo_push_token")
    .eq("id", targetUserId)
    .maybeSingle();

  if (targetUser?.expo_push_token) {
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: targetUser.expo_push_token,
        sound: "default",
        title,
        body,
        channelId: "scout-alerts",
        priority: "high",
        data: { type, referenceId },
      }),
    }).catch(() => {});
  }
}

// 4. Naye Ad ya Offer ka Notification sabhi users ko bhejein
export async function broadcastAdNotification(params: {
  excludeUserId?: number;
  title: string;
  body: string;
  adId?: string;
}) {
  const { excludeUserId, title, body, adId } = params;

  let query = supabase.from("users").select("id, expo_push_token");
  if (excludeUserId) {
    query = query.neq("id", excludeUserId);
  }

  const { data: allUsers } = await query;
  if (!allUsers || allUsers.length === 0) return;

  // Sabhi users ke Bell Icon ke liye notifications insert karein
  const rows = allUsers.map((u) => ({
    user_id: u.id,
    title,
    body,
    type: "ad",
    reference_id: adId || null,
    is_read: false,
  }));
  await supabase.from("notifications").insert(rows);

  // Sabke phone par baahar pop-up bhejne ke liye Expo Push batch
  const pushMessages = allUsers
    .filter((u) => Boolean(u.expo_push_token))
    .map((u) => ({
      to: u.expo_push_token,
      sound: "default",
      title,
      body,
      channelId: "scout-alerts",
      priority: "high",
      data: { type: "ad", referenceId: adId },
    }));

  if (pushMessages.length > 0) {
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(pushMessages),
    }).catch(() => {});
  }
}

// 5. Admin ki taraf se sabhi users ko Custom Offer / Announcement Pop-up bhejein
export async function sendAdminBroadcastNotification(params: {
  title: string;
  body: string;
  includeSelf?: boolean;
  adminUserId?: number;
}): Promise<number> {
  const { title, body, includeSelf = true, adminUserId } = params;

  let query = supabase.from("users").select("id, expo_push_token");
  if (!includeSelf && adminUserId) {
    query = query.neq("id", adminUserId);
  }

  const { data: allUsers, error } = await query;
  if (error || !allUsers || allUsers.length === 0) return 0;

  const rows = allUsers.map((u) => ({
    user_id: u.id,
    title: title.trim(),
    body: body.trim(),
    type: "promo",
    reference_id: null,
    is_read: false,
  }));

  await supabase.from("notifications").insert(rows);

  const pushMessages = allUsers
    .filter((u) => Boolean(u.expo_push_token))
    .map((u) => ({
      to: u.expo_push_token,
      sound: "default",
      title: title.trim(),
      body: body.trim(),
      channelId: "scout-alerts",
      priority: "high",
      data: { type: "promo" },
    }));

  if (pushMessages.length > 0) {
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(pushMessages),
    }).catch(() => {});
  }

  return allUsers.length;
}