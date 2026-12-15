import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../lib/supabase";

export type Category =
  | "Cars"
  | "Properties"
  | "Mobiles"
  | "Jobs"
  | "Fashion"
  | "Books"
  | "Sports & Hobbies"
  | "Bikes"
  | "Electronics & Appliances"
  | "Furniture"
  | "Service";

export type ChatRole = "selling" | "buying";
export type MessageStatus = "sent" | "delivered" | "read";

export interface BuyerCandidate {
  id: string;
  name: string;
  dateLabel: string;
}

export interface AdItem {
  id: string;
  userId?: number;
  title: string;
  price: string;
  city: string;
  category: Category;
  image: string;
  images?: string[];
  description: string;
  sellerPhone: string;
  sellerName?: string;
  createdAt?: string;
  created_at?: string;
  isMine?: boolean;
  isPublished?: boolean;
  isSold?: boolean;
  soldToBuyer?: string;
  viewsCount?: number;
  views_count?: number;
  likesCount?: number;
  likes_count?: number;
  chatsCount?: number;
  callsCount?: number;
  wishlistCount?: number;
  viewedBy?: string[];
  wishlistedBy?: string[];
}

export interface ChatMessage {
  id: string;
  sender: "me" | "seller";
  text: string;
  time: string;
  status?: MessageStatus;
}

export interface ChatThread {
  id: string;
  adTitle: string;
  sellerName: string;
  sellerPhone: string;
  lastMessage: string;
  type: ChatRole;
  isOtherOnline?: boolean;
  messages: ChatMessage[];
}

export interface UserProfile {
  name: string;
  city: string;
  phone: string;
}

export const SAMPLE_BUYERS: BuyerCandidate[] = [
  { id: "b1", name: "Ayan", dateLabel: "25 Oct 2026" },
  { id: "b2", name: "kanaiya patel", dateLabel: "18 Oct 2026" },
  { id: "b3", name: "Saiyed tajuddin", dateLabel: "18 Oct 2026" },
  { id: "b4", name: "Mohsin Mansuri", dateLabel: "18 Oct 2026" },
  { id: "b5", name: "Rohit Agarwal", dateLabel: "18 Oct 2026" },
  { id: "b6", name: "abdullahpatel", dateLabel: "18 Oct 2026" },
  { id: "b7", name: "sameer", dateLabel: "18 Oct 2026" },
];

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600";
const MULTI_IMAGES_STORAGE_KEY = "SCOUT_MULTI_IMAGES_V1";
const WISHLIST_STORAGE_KEY = "SCOUT_WISHLIST_IDS_V1";

let localImagesMap: Record<string, string[]> = {};
let isLocalMapLoaded = false;
let isWishlistLoaded = false;

function buildAdKey(title: string, price: string, city: string): string {
  return `${title.trim().toLowerCase()}|${price.trim()}|${city
    .trim()
    .toLowerCase()}`;
}

async function loadLocalImagesMap(): Promise<void> {
  if (isLocalMapLoaded) return;
  try {
    const raw = await AsyncStorage.getItem(MULTI_IMAGES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        localImagesMap = parsed;
      }
    }
  } catch {
    // Ignore storage read error
  } finally {
    isLocalMapLoaded = true;
  }
}

async function loadWishlistStorage(): Promise<void> {
  if (isWishlistLoaded) return;
  try {
    const raw = await AsyncStorage.getItem(WISHLIST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        wishlistIds = parsed.map((id) => String(id));
      }
    }
  } catch {
    // Ignore storage read error
  } finally {
    isWishlistLoaded = true;
  }
}

function saveWishlistStorage(ids: string[]): void {
  AsyncStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(ids)).catch(
    () => {}
  );
}

async function saveLocalImages(
  id: string,
  title: string,
  price: string,
  city: string,
  imgs: string[]
): Promise<void> {
  if (imgs.length <= 1) return;
  await loadLocalImagesMap();
  localImagesMap[id] = imgs;
  localImagesMap[buildAdKey(title, price, city)] = imgs;
  try {
    await AsyncStorage.setItem(
      MULTI_IMAGES_STORAGE_KEY,
      JSON.stringify(localImagesMap)
    );
  } catch {
    // Ignore storage write error
  }
}

function parseStoredImages(rawImageUrl?: string | null): string[] {
  if (!rawImageUrl || typeof rawImageUrl !== "string") {
    return [DEFAULT_IMAGE];
  }
  const trimmed = rawImageUrl.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (u): u is string => typeof u === "string" && u.trim().length > 0
        );
        if (valid.length > 0) return valid;
      }
    } catch {
      // Fallback to single image
    }
  }
  return trimmed.length > 0 ? [trimmed] : [DEFAULT_IMAGE];
}

function formatDateTime(date: Date = new Date()): string {
  const day = date.getDate();
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const month = months[date.getMonth()];

  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  if (hours === 0) hours = 12;

  return `${day} ${month}, ${hours}:${minutes} ${ampm}`;
}

let currentUserId: number | null = null;
let adsList: AdItem[] = [];
let chatThreads: ChatThread[] = [];
let wishlistIds: string[] = [];

let userProfile: UserProfile = {
  name: "User",
  city: "Surat",
  phone: "",
};

export function setCurrentUserId(id: number | null): void {
  currentUserId = id;
  adsList = adsList.map((ad) => ({
    ...ad,
    isMine:
      currentUserId !== null &&
      ad.userId !== undefined &&
      Number(ad.userId) === Number(currentUserId),
  }));
  if (id) {
    pingUserOnlineStatus();
  }
}

export async function pingUserOnlineStatus(): Promise<void> {
  if (!currentUserId) return;
  try {
    await supabase
      .from("users")
      .update({ last_seen: new Date().toISOString() })
      .eq("id", currentUserId);
  } catch {
    // Ignore offline errors silently
  }
}

async function checkPhoneOnline(phone: string): Promise<boolean> {
  const clean = phone.replace(/\D/g, "");
  if (!clean) return false;
  try {
    const { data } = await supabase
      .from("users")
      .select("last_seen")
      .eq("phone", clean)
      .maybeSingle();

    if (!data?.last_seen) return false;
    const lastSeenMs = new Date(data.last_seen).getTime();
    return Date.now() - lastSeenMs <= 40000;
  } catch {
    return false;
  }
}

export async function syncAdsFromServer(): Promise<AdItem[]> {
  try {
    await loadLocalImagesMap();
    await loadWishlistStorage();

    // Pehle se memory mein maujood multi-photos aur timestamps preserve rakhein
    const memoryImagesById: Record<string, string[]> = {};
    const memoryImagesByKey: Record<string, string[]> = {};
    const memoryCreatedAtById: Record<string, string> = {};

    adsList.forEach((existingAd) => {
      if (existingAd.images && existingAd.images.length > 1) {
        memoryImagesById[existingAd.id] = existingAd.images;
        memoryImagesByKey[
          buildAdKey(existingAd.title, existingAd.price, existingAd.city)
        ] = existingAd.images;
      }
      const existingTimestamp =
        existingAd.created_at || existingAd.createdAt;
      if (existingTimestamp) {
        memoryCreatedAtById[existingAd.id] = existingTimestamp;
      }
    });

    const { data: rows, error } = await supabase
      .from("ads")
      .select("*")
      .order("id", { ascending: false });

    if (error) {
      console.warn("Supabase se ads load nahi ho sake:", error.message);
      return adsList;
    }

    if (Array.isArray(rows)) {
      const pendingLocalAds = adsList.filter((a) => a.id.startsWith("temp-"));

      const serverAds: AdItem[] = rows.map((row: any) => {
        const idStr = String(row.id);
        const titleStr = row.title || "";
        const priceStr = row.price || "₹0";
        const cityStr = row.city || "Surat";
        const keyStr = buildAdKey(titleStr, priceStr, cityStr);

        let parsedImages = parseStoredImages(row.image_url);
        if (parsedImages.length <= 1) {
          const fallbackMulti =
            memoryImagesById[idStr] ||
            localImagesMap[idStr] ||
            memoryImagesByKey[keyStr] ||
            localImagesMap[keyStr];

          if (fallbackMulti && fallbackMulti.length > 1) {
            parsedImages = fallbackMulti;
          }
        }

        const resolvedCreatedAt =
          row.created_at || memoryCreatedAtById[idStr] || undefined;
        const resolvedViews = Number(row.views_count ?? 0);
        const resolvedLikes = Number(
          row.likes_count ?? row.wishlist_count ?? 0
        );

        return {
          id: idStr,
          userId: row.user_id ? Number(row.user_id) : undefined,
          title: titleStr,
          price: priceStr,
          city: cityStr,
          category: (row.category as Category) || "Mobiles",
          image: parsedImages[0] || DEFAULT_IMAGE,
          images: parsedImages,
          description:
            row.description || "Seller ne koi extra description nahi diya hai.",
          sellerPhone: row.seller_phone || userProfile.phone || "",
          sellerName: row.seller_name || undefined,
          createdAt: resolvedCreatedAt,
          created_at: resolvedCreatedAt,
          isMine:
            currentUserId !== null &&
            row.user_id !== null &&
            Number(row.user_id) === Number(currentUserId),
          isPublished: Boolean(row.is_published ?? true),
          isSold: Boolean(row.is_sold ?? false),
          viewsCount: resolvedViews,
          views_count: resolvedViews,
          likesCount: resolvedLikes,
          likes_count: resolvedLikes,
          chatsCount: Number(row.chats_count ?? 0),
          callsCount: Number(row.calls_count ?? 0),
          wishlistCount: resolvedLikes,
          viewedBy: [],
          wishlistedBy: [],
        };
      });

      adsList = [...pendingLocalAds, ...serverAds];
    }
  } catch (err) {
    console.warn("Supabase ads sync error:", err);
  }
  return adsList;
}

export function getAds(): AdItem[] {
  return adsList.filter((item) => item.isPublished);
}

export function getMyAds(): AdItem[] {
  return adsList.filter((item) => item.isMine);
}

export function getAdById(id: string): AdItem | undefined {
  return adsList.find((item) => item.id === id);
}

export function getAdByTitle(adTitle: string): AdItem | undefined {
  return adsList.find((item) => item.title === adTitle);
}

export function addAd(
  newAd: Omit<AdItem, "id" | "image" | "isMine"> & {
    image?: string;
    images?: string[];
  }
): AdItem {
  const tempId = `temp-${Date.now()}`;
  const publishedIso =
    newAd.created_at || newAd.createdAt || new Date().toISOString();

  const validImages = (newAd.images || [])
    .map((u) => u.trim())
    .filter((u) => u.length > 0);

  if (
    validImages.length === 0 &&
    newAd.image &&
    newAd.image.trim().length > 0
  ) {
    validImages.push(newAd.image.trim());
  }

  const finalImages = validImages.length > 0 ? validImages : [DEFAULT_IMAGE];

  const createdAd: AdItem = {
    id: tempId,
    userId: newAd.userId ?? currentUserId ?? undefined,
    title: newAd.title.trim(),
    price: newAd.price.startsWith("₹")
      ? newAd.price.trim()
      : `₹${newAd.price.trim()}`,
    city: newAd.city.trim(),
    category: newAd.category,
    image: finalImages[0],
    images: finalImages,
    description:
      newAd.description.trim().length > 0
        ? newAd.description.trim()
        : "Seller ne koi extra description nahi diya hai.",
    sellerPhone: newAd.sellerPhone.trim() || userProfile.phone || "",
    sellerName: newAd.sellerName || userProfile.name || "Seller",
    createdAt: publishedIso,
    created_at: publishedIso,
    isMine: true,
    isPublished: true,
    isSold: false,
    viewsCount: 0,
    views_count: 0,
    likesCount: 0,
    likes_count: 0,
    chatsCount: 0,
    callsCount: 0,
    wishlistCount: 0,
    viewedBy: [],
    wishlistedBy: [],
  };

  adsList = [createdAd, ...adsList];
  saveLocalImages(
    tempId,
    createdAd.title,
    createdAd.price,
    createdAd.city,
    finalImages
  );

  const serializedImageUrl =
    finalImages.length > 1 ? JSON.stringify(finalImages) : finalImages[0];

  const basePayload = {
    user_id: createdAd.userId ?? currentUserId,
    title: createdAd.title,
    price: createdAd.price,
    category: createdAd.category,
    city: createdAd.city,
    description: createdAd.description,
    seller_phone: createdAd.sellerPhone,
    is_published: true,
    is_sold: false,
  };

  supabase
    .from("ads")
    .insert([
      {
        ...basePayload,
        image_url: serializedImageUrl,
        created_at: publishedIso,
        views_count: 0,
        likes_count: 0,
      },
    ])
    .select()
    .single()
    .then(async ({ data, error }) => {
      if (!error && data?.id) {
        const realId = String(data.id);
        await saveLocalImages(
          realId,
          createdAd.title,
          createdAd.price,
          createdAd.city,
          finalImages
        );
        adsList = adsList.map((a) =>
          a.id === tempId
            ? {
                ...a,
                id: realId,
                createdAt: data.created_at || publishedIso,
                created_at: data.created_at || publishedIso,
              }
            : a
        );
        return;
      }

      // Fallback agar extra columns ya multi-image string limit ho to core fields ke saath save karein
      const retry = await supabase
        .from("ads")
        .insert([{ ...basePayload, image_url: finalImages[0] }])
        .select()
        .single();

      if (retry.data?.id) {
        const realId = String(retry.data.id);
        await saveLocalImages(
          realId,
          createdAd.title,
          createdAd.price,
          createdAd.city,
          finalImages
        );
        adsList = adsList.map((a) =>
          a.id === tempId
            ? {
                ...a,
                id: realId,
                createdAt: retry.data.created_at || publishedIso,
                created_at: retry.data.created_at || publishedIso,
              }
            : a
        );
      }
    });

  return createdAd;
}

export function publishAdById(id: string): void {
  adsList = adsList.map((item) =>
    item.id === id ? { ...item, isPublished: true } : item
  );

  supabase
    .from("ads")
    .update({ is_published: true })
    .eq("id", id)
    .then(({ error }) => {
      if (error)
        console.warn(
          "Publish status Supabase par update nahi hua:",
          error.message
        );
    });
}

export function markAdAsSoldWithBuyer(id: string, buyerName: string): void {
  adsList = adsList.map((item) =>
    item.id === id
      ? { ...item, isSold: true, isPublished: true, soldToBuyer: buyerName }
      : item
  );

  supabase
    .from("ads")
    .update({ is_sold: true, is_published: true })
    .eq("id", id)
    .then(({ error }) => {
      if (error)
        console.warn(
          "Sold status Supabase par update nahi hua:",
          error.message
        );
    });
}

export async function syncChatsFromServer(): Promise<ChatThread[]> {
  try {
    await pingUserOnlineStatus();

    const { data: threads, error: threadErr } = await supabase
      .from("chat_threads")
      .select("*")
      .order("updated_at", { ascending: false });

    if (threadErr || !threads) {
      console.warn("Chats Supabase se load nahi ho sake:", threadErr?.message);
      return chatThreads;
    }

    if (threads.length === 0) {
      chatThreads = [];
      return chatThreads;
    }

    const { data: messages, error: msgErr } = await supabase
      .from("chat_messages")
      .select("*")
      .order("created_at", { ascending: true });

    if (msgErr) {
      console.warn("Chat messages load error:", msgErr.message);
      return chatThreads;
    }

    const { data: usersData } = await supabase
      .from("users")
      .select("phone, last_seen");

    const onlinePhoneSet = new Set<string>();
    const now = Date.now();
    (usersData || []).forEach((u: any) => {
      if (u.phone && u.last_seen) {
        const clean = String(u.phone).replace(/\D/g, "");
        if (now - new Date(u.last_seen).getTime() <= 40000) {
          onlinePhoneSet.add(clean);
        }
      }
    });

    const idsToMarkDelivered: string[] = [];

    chatThreads = threads.map((t: any) => {
      const cleanOtherPhone = String(t.seller_phone || "").replace(/\D/g, "");
      const isOtherOnline = onlinePhoneSet.has(cleanOtherPhone);

      const threadMsgs: ChatMessage[] = (messages || [])
        .filter((m: any) => m.chat_id === t.id)
        .map((m: any) => {
          let msgStatus: MessageStatus =
            (m.status as MessageStatus) || "sent";

          if (m.sender === "me" && msgStatus === "sent" && isOtherOnline) {
            msgStatus = "delivered";
            idsToMarkDelivered.push(m.id);
          }

          return {
            id: m.id,
            sender: m.sender,
            text: m.text,
            time: m.time_label,
            status: msgStatus,
          };
        });

      return {
        id: t.id,
        adTitle: t.ad_title || "",
        sellerName: t.seller_name || "User",
        sellerPhone: t.seller_phone || "",
        lastMessage: t.last_message || "",
        type: (t.type as ChatRole) || "buying",
        isOtherOnline,
        messages: threadMsgs,
      };
    });

    if (idsToMarkDelivered.length > 0) {
      supabase
        .from("chat_messages")
        .update({ status: "delivered" })
        .in("id", idsToMarkDelivered)
        .then(() => {});
    }
  } catch (err) {
    console.warn("Supabase chats sync error:", err);
  }
  return chatThreads;
}

export async function markChatMessagesAsRead(chatId: string): Promise<void> {
  chatThreads = chatThreads.map((thread) => {
    if (thread.id !== chatId) return thread;
    return {
      ...thread,
      messages: thread.messages.map((m) => ({
        ...m,
        status: "read",
      })),
    };
  });

  try {
    await supabase
      .from("chat_messages")
      .update({ status: "read" })
      .eq("chat_id", chatId)
      .neq("status", "read");
  } catch {
    // Ignore silently
  }
}

export function getChats(): ChatThread[] {
  return chatThreads;
}

export function getChatById(chatId: string): ChatThread | undefined {
  return chatThreads.find((c) => c.id === chatId);
}

export function deleteChatById(chatId: string): void {
  chatThreads = chatThreads.filter((c) => c.id !== chatId);

  supabase
    .from("chat_threads")
    .delete()
    .eq("id", chatId)
    .then(({ error }) => {
      if (error)
        console.warn("Chat delete Supabase par fail hua:", error.message);
    });
}

export function startOrOpenChatForAd(ad: AdItem): ChatThread {
  const existing = chatThreads.find((c) => c.adTitle === ad.title);
  if (existing) return existing;

  // Ad ka chatsCount increment karein
  adsList = adsList.map((item) =>
    item.id === ad.id
      ? { ...item, chatsCount: Number(item.chatsCount ?? 0) + 1 }
      : item
  );

  const isSellingAd = Boolean(ad.isMine);
  const firstMsg: ChatMessage = {
    id: `msg-${Date.now()}`,
    sender: "me",
    text: `Hi, "${ad.title}" (${ad.price}) ke baare mein baat karni thi.`,
    time: formatDateTime(new Date()),
    status: "sent",
  };

  const newThread: ChatThread = {
    id: `chat-${Date.now()}`,
    adTitle: ad.title,
    sellerName: isSellingAd ? `Buyer (${ad.city})` : `Seller (${ad.city})`,
    sellerPhone: ad.sellerPhone,
    lastMessage: `Interested in "${ad.title}"`,
    type: isSellingAd ? "selling" : "buying",
    isOtherOnline: false,
    messages: [firstMsg],
  };

  chatThreads = [newThread, ...chatThreads];

  checkPhoneOnline(ad.sellerPhone).then((online) => {
    const initialStatus: MessageStatus = online ? "delivered" : "sent";
    chatThreads = chatThreads.map((t) =>
      t.id === newThread.id
        ? {
            ...t,
            isOtherOnline: online,
            messages: t.messages.map((m) =>
              m.id === firstMsg.id ? { ...m, status: initialStatus } : m
            ),
          }
        : t
    );

    supabase
      .from("chat_threads")
      .insert([
        {
          id: newThread.id,
          ad_title: newThread.adTitle,
          seller_name: newThread.sellerName,
          seller_phone: newThread.sellerPhone,
          last_message: newThread.lastMessage,
          type: newThread.type,
        },
      ])
      .then(({ error }) => {
        if (error) {
          console.warn("New chat Supabase par save nahi hua:", error.message);
          return;
        }
        supabase
          .from("chat_messages")
          .insert([
            {
              id: firstMsg.id,
              chat_id: newThread.id,
              sender: firstMsg.sender,
              text: firstMsg.text,
              time_label: firstMsg.time,
              status: initialStatus,
            },
          ])
          .then(({ error: msgErr }) => {
            if (msgErr)
              console.warn("First message save error:", msgErr.message);
          });
      });
  });

  return newThread;
}

export function sendOfferForAd(
  ad: AdItem,
  offerAmount: number,
  note?: string
): ChatThread {
  const formattedOffer = `₹${Math.round(offerAmount).toLocaleString("en-IN")}`;
  const trimmedNote = (note || "").trim();

  const offerMessageText = trimmedNote
    ? `💰 OFFER: ${formattedOffer} (Asking: ${ad.price})\n"${trimmedNote}"`
    : `💰 OFFER: ${formattedOffer} (Asking: ${ad.price})`;

  const existing = chatThreads.find((c) => c.adTitle === ad.title);
  if (existing) {
    sendMessageInChat(existing.id, offerMessageText);
    return getChatById(existing.id) || existing;
  }

  // Naya chat thread seedha Offer message ke saath start karein
  adsList = adsList.map((item) =>
    item.id === ad.id
      ? { ...item, chatsCount: Number(item.chatsCount ?? 0) + 1 }
      : item
  );

  const isSellingAd = Boolean(ad.isMine);
  const firstMsg: ChatMessage = {
    id: `msg-${Date.now()}`,
    sender: "me",
    text: offerMessageText,
    time: formatDateTime(new Date()),
    status: "sent",
  };

  const newThread: ChatThread = {
    id: `chat-${Date.now()}`,
    adTitle: ad.title,
    sellerName: isSellingAd ? `Buyer (${ad.city})` : `Seller (${ad.city})`,
    sellerPhone: ad.sellerPhone,
    lastMessage: `💰 Offer: ${formattedOffer}`,
    type: isSellingAd ? "selling" : "buying",
    isOtherOnline: false,
    messages: [firstMsg],
  };

  chatThreads = [newThread, ...chatThreads];

  checkPhoneOnline(ad.sellerPhone).then((online) => {
    const initialStatus: MessageStatus = online ? "delivered" : "sent";
    chatThreads = chatThreads.map((t) =>
      t.id === newThread.id
        ? {
            ...t,
            isOtherOnline: online,
            messages: t.messages.map((m) =>
              m.id === firstMsg.id ? { ...m, status: initialStatus } : m
            ),
          }
        : t
    );

    supabase
      .from("chat_threads")
      .insert([
        {
          id: newThread.id,
          ad_title: newThread.adTitle,
          seller_name: newThread.sellerName,
          seller_phone: newThread.sellerPhone,
          last_message: newThread.lastMessage,
          type: newThread.type,
        },
      ])
      .then(({ error }) => {
        if (error) {
          console.warn("Offer chat Supabase par save nahi hua:", error.message);
          return;
        }
        supabase
          .from("chat_messages")
          .insert([
            {
              id: firstMsg.id,
              chat_id: newThread.id,
              sender: firstMsg.sender,
              text: firstMsg.text,
              time_label: firstMsg.time,
              status: initialStatus,
            },
          ])
          .then(({ error: msgErr }) => {
            if (msgErr)
              console.warn("Offer message save error:", msgErr.message);
          });
      });
  });

  return newThread;
}

export function sendMessageInChat(
  chatId: string,
  text: string
): ChatThread | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;

  const currentDateTime = formatDateTime(new Date());
  const newMsgId = `msg-${Date.now()}`;
  const targetThread = getChatById(chatId);
  const initialStatus: MessageStatus = targetThread?.isOtherOnline
    ? "delivered"
    : "sent";

  chatThreads = chatThreads.map((thread) => {
    if (thread.id !== chatId) return thread;
    const updatedMessages: ChatMessage[] = [
      ...thread.messages,
      {
        id: newMsgId,
        sender: "me",
        text: trimmed,
        time: currentDateTime,
        status: initialStatus,
      },
    ];
    return {
      ...thread,
      lastMessage: trimmed,
      messages: updatedMessages,
    };
  });

  checkPhoneOnline(targetThread?.sellerPhone || "").then((online) => {
    const finalStatus: MessageStatus = online ? "delivered" : "sent";
    chatThreads = chatThreads.map((t) =>
      t.id === chatId
        ? {
            ...t,
            isOtherOnline: online,
            messages: t.messages.map((m) =>
              m.id === newMsgId && m.status !== "read"
                ? { ...m, status: finalStatus }
                : m
            ),
          }
        : t
    );

    supabase
      .from("chat_messages")
      .insert([
        {
          id: newMsgId,
          chat_id: chatId,
          sender: "me",
          text: trimmed,
          time_label: currentDateTime,
          status: finalStatus,
        },
      ])
      .then(({ error }) => {
        if (error) {
          console.warn("Message Supabase par save nahi hua:", error.message);
          return;
        }
        supabase
          .from("chat_threads")
          .update({
            last_message: trimmed,
            updated_at: new Date().toISOString(),
          })
          .eq("id", chatId)
          .then(() => {});
      });
  });

  return getChatById(chatId);
}

export async function syncProfileFromServer(): Promise<UserProfile> {
  if (!currentUserId) return userProfile;
  try {
    const { data, error } = await supabase
      .from("users")
      .select("name, city, phone")
      .eq("id", currentUserId)
      .single();

    if (!error && data && data.name) {
      userProfile = {
        name: data.name,
        city: data.city || "Surat",
        phone: data.phone || "",
      };
    }
  } catch (err) {
    console.warn("Profile Supabase se load nahi ho saka:", err);
  }
  return userProfile;
}

export function getUserProfile(): UserProfile {
  return userProfile;
}

export function updateUserProfile(profile: UserProfile): UserProfile {
  userProfile = {
    name: profile.name.trim() || "User",
    city: profile.city.trim() || "Surat",
    phone: profile.phone.trim() || "",
  };

  if (currentUserId) {
    supabase
      .from("users")
      .update({
        name: userProfile.name,
        city: userProfile.city,
        phone: userProfile.phone,
      })
      .eq("id", currentUserId)
      .then(({ error }) => {
        if (error)
          console.warn("Profile Supabase par save nahi hua:", error.message);
      });
  }

  return userProfile;
}

export function getWishlistIds(): string[] {
  return [...wishlistIds];
}

export function isWishlisted(adId: string): boolean {
  return wishlistIds.includes(adId);
}

export function toggleWishlistId(adId: string): string[] {
  const alreadyLiked = wishlistIds.includes(adId);
  if (alreadyLiked) {
    wishlistIds = wishlistIds.filter((id) => id !== adId);
  } else {
    wishlistIds = [adId, ...wishlistIds];
  }

  // Ad ke local likesCount aur wishlistCount ko bhi turant update karein
  const delta = alreadyLiked ? -1 : 1;
  adsList = adsList.map((item) => {
    if (item.id !== adId) return item;
    const nextLikes = Math.max(
      0,
      Number(item.likesCount ?? item.likes_count ?? 0) + delta
    );
    return {
      ...item,
      likesCount: nextLikes,
      likes_count: nextLikes,
      wishlistCount: nextLikes,
    };
  });

  saveWishlistStorage(wishlistIds);
  return [...wishlistIds];
}