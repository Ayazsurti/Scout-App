import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  checkAppUpdateManually,
  getInstalledAppVersion,
} from "../components/AppUpdateChecker";
import BottomNav from "../components/BottomNav";
import { useAuth } from "../context/AuthContext";
import { AppLanguage, useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import {
  AdItem,
  getAds,
  getChats,
  getMyAds,
  getWishlistIds,
  toggleWishlistId,
  updateUserProfile,
} from "../data/adsStore";
import { sendAdminBroadcastNotification } from "../lib/notificationService";
import { supabase } from "../lib/supabase";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

interface ReportedAdRow {
  id: number;
  ad_id: string;
  ad_title?: string | null;
  reported_by_user_id?: number | null;
  reason: string;
  details?: string | null;
  status?: string | null;
  created_at?: string | null;
}

interface CouponRow {
  id: number;
  code: string;
  discount_type: "flat" | "percent";
  discount_value: number;
  is_active: boolean;
  expires_at?: string | null;
}

const BRAND_ORANGE = "#E64A00";
const DEFAULT_UPDATE_URL = "https://sites.google.com/view/scout-app-ayaz";
const BASE_SUBSCRIPTION_PRICE = 99;

// Tab switch karne par bina flicker turant photo dikhane ke liye memory cache
const avatarMemoryCache: Record<string, string | null> = {};

const QUICK_ADMIN_TEMPLATES = [
  {
    label: "New Deals",
    title: "🔥 Fresh Local Deals on Scout!",
    body: "Aapke shehar mein naye ads post hue hain. Abhi check karein!",
  },
  {
    label: "Post Free Ad",
    title: "📢 Sell Fast on Scout",
    body: "Apna purana mobile, bike ya furniture bilkul free mein post karein.",
  },
  {
    label: "Safety Tip",
    title: "🛡️ Safe Deal Reminder",
    body: "Kisi bhi item ko kharidne se pehle public place par milkar check karein.",
  },
];

function suggestNextVersion(currentVer: string): string {
  const parts = currentVer
    .replace(/[^0-9.]/g, "")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);
  if (parts.length >= 3) {
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  }
  return "1.0.2";
}

function formatExpiryDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { isDark, colors, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const installedVersion = getInstalledAppVersion();

  // Language modal state
  const [languageModalVisible, setLanguageModalVisible] = useState(false);

  const userCacheKey = String(
    user?.id || user?.phone || (user as any)?.email || "guest"
  );

  // Admin verification state
  const [isAdmin, setIsAdmin] = useState<boolean>(
    Boolean((user as any)?.is_admin)
  );
  const [adminNotifModalVisible, setAdminNotifModalVisible] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [includeSelf, setIncludeSelf] = useState(true);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Admin Release App Update Modal States
  const [updateReleaseModalVisible, setUpdateReleaseModalVisible] =
    useState(false);
  const [liveServerVersion, setLiveServerVersion] =
    useState<string>(installedVersion);
  const [releaseVersionInput, setReleaseVersionInput] = useState<string>(() =>
    suggestNextVersion(installedVersion)
  );
  const [releaseTitleInput, setReleaseTitleInput] = useState<string>(
    `🚀 Scout v${suggestNextVersion(installedVersion)} Update Available!`
  );
  const [releaseNotesInput, setReleaseNotesInput] = useState<string>(
    "Make an Offer, Budget & Sort filter, Report Ad safety aur faster performance."
  );
  const [releaseUrlInput, setReleaseUrlInput] =
    useState<string>(DEFAULT_UPDATE_URL);
  const [forceUpdateFlag, setForceUpdateFlag] = useState<boolean>(false);
  const [notifyOnRelease, setNotifyOnRelease] = useState<boolean>(true);
  const [publishingUpdate, setPublishingUpdate] = useState<boolean>(false);

  // Admin Review Reported Ads States
  const [reportedAdsModalVisible, setReportedAdsModalVisible] = useState(false);
  const [reportedAdsList, setReportedAdsList] = useState<ReportedAdRow[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [moderatingReportId, setModeratingReportId] = useState<number | null>(
    null
  );

  // Admin Coupon Manager States
  const [couponManagerVisible, setCouponManagerVisible] = useState(false);
  const [couponsList, setCouponsList] = useState<CouponRow[]>([]);
  const [loadingCoupons, setLoadingCoupons] = useState(false);
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponType, setNewCouponType] = useState<"flat" | "percent">("flat");
  const [newCouponValue, setNewCouponValue] = useState("");
  const [savingCoupon, setSavingCoupon] = useState(false);

  // Verified Customer Subscription (₹99/mo + Coupon + Cashfree) States
  const [isVerifiedCustomer, setIsVerifiedCustomer] = useState<boolean>(
    Boolean((user as any)?.is_verified)
  );
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState<
    string | null
  >((user as any)?.subscription_expires_at || null);
  const [subModalVisible, setSubModalVisible] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponRow | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  // User profile state
  const [name, setName] = useState(user?.name || "User");
  const [email, setEmail] = useState((user as any)?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [city, setCity] = useState(user?.city || "Surat");
  const [bio, setBio] = useState("Trusted local buyer & seller");
  const [avatarUri, setAvatarUri] = useState<string | null>(
    () =>
      avatarMemoryCache[userCacheKey] ??
      (user as any)?.avatar_url ??
      null
  );
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [memberSince] = useState("Nov 2026");

  // Live Followers & Following counts from Supabase
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);

  // Edit profile modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const [draftEmail, setDraftEmail] = useState(email);
  const [draftPhone, setDraftPhone] = useState(phone);
  const [draftCity, setDraftCity] = useState(city);
  const [draftBio, setDraftBio] = useState(bio);

  // Settings modal state
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [showPhoneOnAds, setShowPhoneOnAds] = useState(true);

  // Shared Wishlist & Store state
  const [allAds, setAllAds] = useState<AdItem[]>(() => getAds());
  const [myAdsCount, setMyAdsCount] = useState<number>(() => getMyAds().length);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    getWishlistIds()
  );
  const [wishlistModalVisible, setWishlistModalVisible] = useState(false);
  const [chatsCount, setChatsCount] = useState(() => getChats().length);

  // Calculate discount & final price
  const discountAmount = appliedCoupon
    ? appliedCoupon.discount_type === "percent"
      ? Math.round(
          (BASE_SUBSCRIPTION_PRICE * Number(appliedCoupon.discount_value || 0)) /
            100
        )
      : Number(appliedCoupon.discount_value || 0)
    : 0;

  const finalPayableAmount = Math.max(
    1,
    BASE_SUBSCRIPTION_PRICE - discountAmount
  );

  const handleSelectLanguage = async (lang: AppLanguage) => {
    await setLanguage(lang);
    setLanguageModalVisible(false);
  };

  // Supabase se Admin status, Verified Subscription status, Profile Photo & Followers load karein
  const syncUserFromSupabase = useCallback(async () => {
    if (!user) {
      setIsAdmin(false);
      setIsVerifiedCustomer(false);
      setSubscriptionExpiresAt(null);
      setAvatarUri(null);
      setFollowersCount(0);
      setFollowingCount(0);
      return;
    }

    const matchColumn = user.id
      ? { col: "id", val: user.id }
      : user.phone
      ? { col: "phone", val: user.phone }
      : (user as any)?.email
      ? { col: "email", val: (user as any).email }
      : null;

    if (!matchColumn) return;

    try {
      const { data: userRow } = await supabase
        .from("users")
        .select(
          "is_admin, is_verified, subscription_expires_at, followers_count, following_count, phone"
        )
        .eq(matchColumn.col, matchColumn.val)
        .maybeSingle();

      if (userRow) {
        setIsAdmin(Boolean(userRow.is_admin));

        // Check subscription expiry automatically
        const expiryIso = userRow.subscription_expires_at as string | null;
        let verifiedActive = Boolean(userRow.is_verified);

        if (verifiedActive && expiryIso) {
          const expiryMs = new Date(expiryIso).getTime();
          if (!Number.isNaN(expiryMs) && expiryMs < Date.now()) {
            verifiedActive = false;
            await supabase
              .from("users")
              .update({ is_verified: false })
              .eq(matchColumn.col, matchColumn.val);
          }
        }

        setIsVerifiedCustomer(verifiedActive);
        setSubscriptionExpiresAt(expiryIso);

        let resolvedFollowers = Number(userRow.followers_count || 0);
        const cleanUserPhone = String(
          userRow.phone || user.phone || ""
        ).replace(/\D/g, "");

        if (cleanUserPhone) {
          const { count: liveFollowersCount } = await supabase
            .from("user_follows")
            .select("*", { count: "exact", head: true })
            .eq("following_phone", cleanUserPhone);

          if (typeof liveFollowersCount === "number") {
            resolvedFollowers = Math.max(resolvedFollowers, liveFollowersCount);
            if (liveFollowersCount !== Number(userRow.followers_count || 0)) {
              supabase
                .from("users")
                .update({ followers_count: liveFollowersCount })
                .eq(matchColumn.col, matchColumn.val)
                .then(() => {}, () => {});
            }
          }
        }

        setFollowersCount(resolvedFollowers);

        if (user.id) {
          const { count: liveFollowingCount } = await supabase
            .from("user_follows")
            .select("*", { count: "exact", head: true })
            .eq("follower_id", user.id);

          if (typeof liveFollowingCount === "number") {
            setFollowingCount(liveFollowingCount);
          } else {
            setFollowingCount(Number(userRow.following_count || 0));
          }
        } else {
          setFollowingCount(Number(userRow.following_count || 0));
        }
      }
    } catch {}

    try {
      const { data: avatarRow } = await supabase
        .from("users")
        .select("avatar_url")
        .eq(matchColumn.col, matchColumn.val)
        .maybeSingle();

      if (avatarRow && "avatar_url" in avatarRow) {
        const savedUrl = avatarRow.avatar_url || null;
        avatarMemoryCache[userCacheKey] = savedUrl;
        setAvatarUri(savedUrl);
      }
    } catch {}
  }, [user, userCacheKey]);

  // Apply Coupon Code from Supabase `coupons` table
  const handleApplyCoupon = async () => {
    const cleanCode = couponInput.trim().toUpperCase();
    if (!cleanCode) {
      Alert.alert(
        language === "hi" ? "कूपन कोड लिखें" : "Enter Coupon Code",
        language === "hi"
          ? "कृपया कूपन कोड दर्ज करें (जैसे SCOUT20)।"
          : "Kripya coupon code darj karein (e.g. SCOUT20)."
      );
      return;
    }

    setApplyingCoupon(true);
    try {
      const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .eq("code", cleanCode)
        .eq("is_active", true)
        .maybeSingle();

      if (error || !data) {
        setAppliedCoupon(null);
        Alert.alert(
          language === "hi" ? "अमान्य कूपन" : "Invalid Coupon",
          language === "hi"
            ? "यह कूपन कोड सही नहीं है या समाप्त हो चुका है।"
            : "Yeh coupon code valid nahi hai ya expire ho chuka hai."
        );
        return;
      }

      if (data.expires_at) {
        const expMs = new Date(data.expires_at).getTime();
        if (!Number.isNaN(expMs) && expMs < Date.now()) {
          setAppliedCoupon(null);
          Alert.alert(
            language === "hi" ? "कूपन समाप्त" : "Coupon Expired",
            language === "hi"
              ? "इस कूपन की समय सीमा समाप्त हो चुकी है।"
              : "Is coupon ki validity khatam ho chuki hai."
          );
          return;
        }
      }

      setAppliedCoupon(data as CouponRow);
      Alert.alert(
        language === "hi" ? "कूपन लागू हो गया! 🎉" : "Coupon Applied! 🎉",
        data.discount_type === "percent"
          ? `${data.code} se aapko ${data.discount_value}% discount mil gaya hai.`
          : `${data.code} se aapko ₹${data.discount_value} discount mil gaya hai.`
      );
    } catch {
      Alert.alert("Error", "Coupon check karne mein dikkat aayi.");
    } finally {
      setApplyingCoupon(false);
    }
  };

  // Activate Verified Badge after payment confirmation
  const activateVerifiedSubscription = async (orderIdToActivate: string) => {
    const now = new Date();
    const expiryDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const expiryIso = expiryDate.toISOString();

    await supabase
      .from("subscriptions")
      .update({
        status: "paid",
        starts_at: now.toISOString(),
        expires_at: expiryIso,
      })
      .eq("order_id", orderIdToActivate);

    const matchColumn = user?.id
      ? { col: "id", val: user.id }
      : phone
      ? { col: "phone", val: phone.replace(/\D/g, "") }
      : null;

    if (matchColumn) {
      await supabase
        .from("users")
        .update({
          is_verified: true,
          subscription_expires_at: expiryIso,
        })
        .eq(matchColumn.col, matchColumn.val);
    }

    setIsVerifiedCustomer(true);
    setSubscriptionExpiresAt(expiryIso);
    setActiveOrderId(null);
    setSubModalVisible(false);

    Alert.alert(
      language === "hi"
        ? "बधाई हो! आप अब Verified Customer हैं ✅"
        : "Congratulations! You are now a Verified Customer ✅",
      language === "hi"
        ? `आपका Verified बैज ${formatExpiryDate(expiryIso)} तक सक्रिय है।`
        : `Aapka Verified badge ${formatExpiryDate(expiryIso)} tak active hai.`
    );
  };

  // Start Cashfree Payment Gateway Order
  const handleStartCashfreePayment = async () => {
  if (processingPayment) return;
  setProcessingPayment(true);

  const orderId = `SCOUT_SUB_${Date.now()}_${Math.floor(
    100 + Math.random() * 900
  )}`;
  const cleanPhone = (phone || "9876543210").replace(/\D/g, "");

  try {
    await supabase.from("subscriptions").insert([
      {
        user_id: user?.id ? Number(user.id) : null,
        user_phone: cleanPhone,
        plan_amount_base: BASE_SUBSCRIPTION_PRICE,
        coupon_code: appliedCoupon?.code || null,
        discount_amount: discountAmount,
        final_amount: finalPayableAmount,
        order_id: orderId,
        status: "pending",
      },
    ]);

    setActiveOrderId(orderId);

    const { data: cfData, error: cfError } = await supabase.functions.invoke(
      "create-cashfree-order",
      {
        body: {
          order_id: orderId,
          order_amount: finalPayableAmount,
          customer_id: String(user?.id || cleanPhone),
          customer_name: name || "Scout Customer",
          customer_phone: cleanPhone,
          customer_email: email || "customer@scoutapp.in",
        },
      }
    );

    const sessionId = cfData?.payment_session_id;
    const realUrl =
      typeof cfData?.payment_link === "string" &&
      cfData.payment_link.startsWith("https://") &&
      !cfData.payment_link.includes("/forms/scout")
        ? cfData.payment_link
        : null;

    if (!cfError && sessionId) {
      await supabase
        .from("subscriptions")
        .update({ payment_session_id: sessionId })
        .eq("order_id", orderId);
    }

    if (realUrl) {
      await Linking.openURL(realUrl);
      Alert.alert(
        "Complete Cashfree Payment",
        "Payment poora karne ke baad neeche 'Verify Status' button dabayein."
      );
      return;
    }

    Alert.alert(
      sessionId ? "Sandbox Order Ready" : "Cashfree Order Created",
      sessionId
        ? `Order ID: ${orderId}\nSession ID: ${sessionId}\nAmount: ₹${finalPayableAmount}\n\nAbhi aap test mode mein payment verify karke Verified badge activate kar sakte hain.`
        : `Order ID: ${orderId}\nPayable: ₹${finalPayableAmount}\n\n${
            cfError?.message || cfData?.error || "Sandbox test confirmation:"
          }`,
      [
        { text: t.cancel, style: "cancel" },
        {
          text: "Confirm & Activate Verified ✅",
          onPress: () => activateVerifiedSubscription(orderId),
        },
      ]
    );
  } catch {
    Alert.alert(
      "Payment Error",
      "Cashfree order create karne mein dikkat aayi. Kripya dobara try karein."
    );
  } finally {
    setProcessingPayment(false);
  }
};

  // Verify existing Cashfree order status
  const handleVerifyCashfreeOrder = async () => {
    if (!activeOrderId || processingPayment) return;
    setProcessingPayment(true);
    try {
      const { data: verifyData } = await supabase.functions.invoke(
        "verify-cashfree-order",
        { body: { order_id: activeOrderId } }
      );

      if (verifyData?.order_status === "PAID") {
        await activateVerifiedSubscription(activeOrderId);
      } else {
        Alert.alert(
          "Payment Status",
          "Abhi payment PAID mark nahi hua hai. Agar aapne test payment kiya hai to 'Activate Test Subscription' dabayein."
        );
      }
    } catch {
      Alert.alert("Check Error", "Payment status verify nahi ho saka.");
    } finally {
      setProcessingPayment(false);
    }
  };

  // Admin: Load & Create Coupons
  const openCouponManagerModal = async () => {
    if (!isAdmin) return;
    setCouponManagerVisible(true);
    setLoadingCoupons(true);
    try {
      const { data } = await supabase
        .from("coupons")
        .select("*")
        .order("created_at", { ascending: false });
      setCouponsList((data as CouponRow[]) || []);
    } finally {
      setLoadingCoupons(false);
    }
  };

  const handleCreateCoupon = async () => {
    const cleanCode = newCouponCode.trim().toUpperCase();
    const numVal = Number(newCouponValue.replace(/[^0-9]/g, ""));
    if (!cleanCode || !numVal || numVal <= 0) {
      Alert.alert(
        "Invalid Input",
        "Coupon code aur discount amount/percentage darj karein."
      );
      return;
    }

    setSavingCoupon(true);
    try {
      const { error } = await supabase.from("coupons").upsert(
        [
          {
            code: cleanCode,
            discount_type: newCouponType,
            discount_value: numVal,
            is_active: true,
          },
        ],
        { onConflict: "code" }
      );

      if (error) {
        Alert.alert("Error", error.message);
        return;
      }

      setNewCouponCode("");
      setNewCouponValue("");
      await openCouponManagerModal();
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCouponActive = async (coupon: CouponRow) => {
    const nextState = !coupon.is_active;
    setCouponsList((prev) =>
      prev.map((c) => (c.id === coupon.id ? { ...c, is_active: nextState } : c))
    );
    await supabase
      .from("coupons")
      .update({ is_active: nextState })
      .eq("id", coupon.id);
  };

  const openReleaseUpdateModal = async () => {
    setUpdateReleaseModalVisible(true);
    try {
      const { data } = await supabase
        .from("app_updates")
        .select("*")
        .eq("id", 1)
        .maybeSingle();

      if (data) {
        const currentLive = data.latest_version || installedVersion;
        setLiveServerVersion(currentLive);
        const suggested = suggestNextVersion(currentLive);
        setReleaseVersionInput(suggested);
        setReleaseTitleInput(`🚀 Scout v${suggested} Update Available!`);
        if (data.release_notes) setReleaseNotesInput(data.release_notes);
        if (data.download_url) setReleaseUrlInput(data.download_url);
        setForceUpdateFlag(Boolean(data.force_update));
      }
    } catch {}
  };

  const openReportedAdsModal = async () => {
    if (!isAdmin) return;
    setReportedAdsModalVisible(true);
    setLoadingReports(true);
    try {
      const { data, error } = await supabase
        .from("ad_reports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(40);

      if (!error && Array.isArray(data)) {
        setReportedAdsList(data as ReportedAdRow[]);
      }
    } catch {
      Alert.alert("Error", "Reported ads load nahi ho sake.");
    } finally {
      setLoadingReports(false);
    }
  };

  const handleDeleteReportedAd = async (reportRow: ReportedAdRow) => {
    if (moderatingReportId !== null) return;
    setModeratingReportId(reportRow.id);
    try {
      await supabase.from("ads").delete().eq("id", String(reportRow.ad_id));
      await supabase.from("ad_reports").delete().eq("id", reportRow.id);
      setReportedAdsList((prev) => prev.filter((r) => r.id !== reportRow.id));
      Alert.alert(
        "Ad Deleted",
        "Reported ad aur report dono permanently remove kar diye gaye hain."
      );
    } catch {
      Alert.alert("Error", "Ad delete karne mein dikkat aayi.");
    } finally {
      setModeratingReportId(null);
    }
  };

  const handleDismissReport = async (reportId: number) => {
    if (moderatingReportId !== null) return;
    setModeratingReportId(reportId);
    try {
      await supabase.from("ad_reports").delete().eq("id", reportId);
      setReportedAdsList((prev) => prev.filter((r) => r.id !== reportId));
    } catch {
      Alert.alert("Error", "Report dismiss nahi ho saki.");
    } finally {
      setModeratingReportId(null);
    }
  };

  const handlePublishAppUpdate = async () => {
    if (!isAdmin || publishingUpdate) return;

    const cleanVersion = releaseVersionInput.trim().replace(/^v/i, "");
    const cleanTitle = releaseTitleInput.trim();
    const cleanNotes = releaseNotesInput.trim();
    const cleanUrl = releaseUrlInput.trim();

    if (!cleanVersion || !cleanTitle || !cleanNotes || !cleanUrl) {
      Alert.alert(
        "Missing Details",
        "Kripya Version Number, Title, Release Notes aur Download URL sabhi bharein."
      );
      return;
    }

    setPublishingUpdate(true);
    try {
      const { error } = await supabase.from("app_updates").upsert(
        {
          id: 1,
          latest_version: cleanVersion,
          update_title: cleanTitle,
          release_notes: cleanNotes,
          download_url: cleanUrl,
          force_update: forceUpdateFlag,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (error) {
        Alert.alert(
          "Database Error",
          `Update save nahi ho saka: ${error.message}`
        );
        return;
      }

      setLiveServerVersion(cleanVersion);

      if (notifyOnRelease) {
        await sendAdminBroadcastNotification({
          title: `${cleanTitle} (v${cleanVersion})`,
          body: cleanNotes,
          includeSelf: true,
          adminUserId: user?.id ? Number(user.id) : undefined,
        }).catch(() => {});
      }

      setUpdateReleaseModalVisible(false);
      Alert.alert(
        "App Update Released!",
        `Version v${cleanVersion} live ho gaya hai. Purane version wale sabhi users ko app kholte hi Update Popup aur Notification dikhega.`
      );
    } catch {
      Alert.alert(
        "Network Error",
        "Update release karne mein dikkat aayi. Internet check karein."
      );
    } finally {
      setPublishingUpdate(false);
    }
  };

  useEffect(() => {
    syncUserFromSupabase();
  }, [syncUserFromSupabase]);

  useFocusEffect(
    useCallback(() => {
      setAllAds([...getAds()]);
      setMyAdsCount(getMyAds().length);
      setChatsCount(getChats().length);
      setWishlistIds(getWishlistIds());

      if (avatarMemoryCache[userCacheKey] !== undefined) {
        setAvatarUri(avatarMemoryCache[userCacheKey]);
      }
      syncUserFromSupabase();
    }, [syncUserFromSupabase, userCacheKey])
  );

  useEffect(() => {
    if (user) {
      setName(user.name || "User");
      setPhone(user.phone || "");
      setCity(user.city || "Surat");
      if ((user as any)?.email) {
        setEmail((user as any).email);
      }
    }
  }, [user]);

  const persistAvatarToSupabase = async (newAvatarValue: string | null) => {
    if (!user) return;

    const matchColumn = user.id
      ? { col: "id", val: user.id }
      : user.phone
      ? { col: "phone", val: user.phone }
      : (user as any)?.email
      ? { col: "email", val: (user as any).email }
      : null;

    if (!matchColumn) return;

    setSavingAvatar(true);
    try {
      const { error } = await supabase
        .from("users")
        .update({ avatar_url: newAvatarValue })
        .eq(matchColumn.col, matchColumn.val);

      if (error) {
        Alert.alert(
          "Database Setup Needed",
          "Supabase SQL Editor mein 'ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;' run karein taaki photo permanently save rahe."
        );
      }
    } catch {
      Alert.alert(
        "Network Error",
        "Photo server par save nahi ho saki. Internet check karein."
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const wishlistAds = allAds.filter((ad) => wishlistIds.includes(ad.id));

  const removeFromWishlist = (adId: string) => {
    setWishlistIds(toggleWishlistId(adId));
  };

  const handleSendAdminNotification = async () => {
    if (!isAdmin) return;

    if (!broadcastTitle.trim() || !broadcastBody.trim()) {
      Alert.alert(
        "Missing Details",
        "Kripya Notification Title aur Message dono likhein."
      );
      return;
    }

    setSendingBroadcast(true);
    try {
      const sentCount = await sendAdminBroadcastNotification({
        title: broadcastTitle.trim(),
        body: broadcastBody.trim(),
        includeSelf,
        adminUserId: user?.id ? Number(user.id) : undefined,
      });

      setBroadcastTitle("");
      setBroadcastBody("");
      setAdminNotifModalVisible(false);

      Alert.alert(
        "Notification Sent!",
        `${sentCount} user(s) ke Bell icon aur phone screen par pop-up notification bhej diya gaya hai.`
      );
    } catch {
      Alert.alert(
        "Error",
        "Notification bhejne mein dikkat aayi. Internet connection check karein."
      );
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleShareProfile = async () => {
    const slug = name.trim().toLowerCase().replace(/\s+/g, "-") || "user";
    const profileLink = `https://scoutapp.in/profile/${slug}`;

    try {
      await Share.share({
        message: `${name} ki Scout profile dekhein (${city}):\n${profileLink}`,
        title: `${name} - Scout Profile`,
      });
    } catch {
      Alert.alert("Share Error", "Profile link share nahi ho saka.");
    }
  };

  const handlePickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission Required",
        "Profile photo change karne ke liye gallery ki permission dein."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.45,
      base64: true,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      const asset = result.assets[0];
      const permanentDataUri = asset.base64
        ? `data:image/jpeg;base64,${asset.base64}`
        : asset.uri;

      avatarMemoryCache[userCacheKey] = permanentDataUri;
      setAvatarUri(permanentDataUri);
      await persistAvatarToSupabase(permanentDataUri);
    }
  };

  const handleAvatarPress = () => {
    if (savingAvatar) return;

    if (!avatarUri) {
      handlePickAvatar();
      return;
    }

    Alert.alert("Profile Photo", "Aap kya karna chahte hain?", [
      { text: t.cancel, style: "cancel" },
      { text: "Change Photo", onPress: handlePickAvatar },
      {
        text: "Remove Photo",
        style: "destructive",
        onPress: async () => {
          avatarMemoryCache[userCacheKey] = null;
          setAvatarUri(null);
          await persistAvatarToSupabase(null);
        },
      },
    ]);
  };

  const openEditModal = () => {
    setDraftName(name);
    setDraftEmail(email);
    setDraftPhone(phone);
    setDraftCity(city);
    setDraftBio(bio);
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    if (!draftName.trim()) {
      Alert.alert("Name Required", "Kripya apna naam zaroor likhein.");
      return;
    }
    if (draftEmail.trim() && !draftEmail.includes("@")) {
      Alert.alert("Invalid Email", "Kripya sahi email address daalein.");
      return;
    }

    const updatedName = draftName.trim();
    const updatedPhone = draftPhone.trim() || phone;
    const updatedCity = draftCity.trim() || city;

    setName(updatedName);
    setEmail(draftEmail.trim());
    setPhone(updatedPhone);
    setCity(updatedCity);
    setBio(draftBio.trim());

    updateUserProfile({
      name: updatedName,
      city: updatedCity,
      phone: updatedPhone,
    });

    if (user?.id) {
      await supabase
        .from("users")
        .update({
          name: updatedName,
          phone: updatedPhone,
          city: updatedCity,
        })
        .eq("id", user.id);
    }

    setEditModalVisible(false);
  };

  const handleLogout = () => {
    Alert.alert(t.logout, t.logoutConfirm, [
      { text: t.cancel, style: "cancel" },
      {
        text: t.logout,
        style: "destructive",
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  const getInitials = (fullName: string) => {
    const parts = fullName.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return fullName.slice(0, 2).toUpperCase() || "U";
  };

  const menuItems: {
    title: string;
    subtitle: string;
    icon: IconName;
    iconColor: string;
    onPress: () => void;
  }[] = [
    {
      title: isVerifiedCustomer
        ? language === "hi"
          ? "वेरिफ़ाइड कस्टमर (सक्रिय) ✅"
          : "Verified Customer (Active) ✅"
        : language === "hi"
        ? "वेरिफ़ाइड कस्टमर बनें (₹99/माह)"
        : "Become Verified Customer (₹99/mo)",
      subtitle: isVerifiedCustomer
        ? `${
            language === "hi" ? "वैधता:" : "Valid till:"
          } ${formatExpiryDate(subscriptionExpiresAt)}`
        : language === "hi"
        ? "ब्लू वेरिफ़ाइड बैज और ज़्यादा ग्राहक भरोसा पाएं"
        : "Get Verified badge & higher buyer trust",
      icon: "check-decagram",
      iconColor: "#16A34A",
      onPress: () => setSubModalVisible(true),
    },
    {
      title: t.myWishlistTitle,
      subtitle:
        language === "hi"
          ? `${wishlistAds.length} सेव किए गए विज्ञापन देखें`
          : `${wishlistAds.length} ${t.wishlistSavedSub}`,
      icon: "heart-outline",
      iconColor: "#DC2626",
      onPress: () => setWishlistModalVisible(true),
    },
    {
      title: t.myAds,
      subtitle: t.myAdsSub,
      icon: "tag-multiple-outline",
      iconColor: BRAND_ORANGE,
      onPress: () => router.push("/my-ads"),
    },
    {
      title: t.myChatsTitle,
      subtitle: t.myChatsSub,
      icon: "chat-processing-outline",
      iconColor: "#2563EB",
      onPress: () => router.push("/chats"),
    },
    {
      title: t.sellSomething,
      subtitle: t.sellSomethingSub,
      icon: "plus-circle-outline",
      iconColor: "#16A34A",
      onPress: () => router.push("/post-ad"),
    },
    {
      title: t.languageTitle,
      subtitle: language === "hi" ? "हिंदी (Hindi)" : "English",
      icon: "translate",
      iconColor: "#0284C7",
      onPress: () => setLanguageModalVisible(true),
    },
    {
      title:
        language === "hi"
          ? "ऐप अपडेट जांचें (Check Updates)"
          : "Check for App Updates",
      subtitle:
        language === "hi"
          ? `वर्तमान वर्ज़न: v${installedVersion}`
          : `Installed version: v${installedVersion}`,
      icon: "cellphone-arrow-down",
      iconColor: "#0D9488",
      onPress: () => checkAppUpdateManually(),
    },
    {
      title: t.settingsTitle,
      subtitle: `Theme (${isDark ? t.dark : t.light}), notifications & privacy`,
      icon: "cog-outline",
      iconColor: isDark ? "#CBD5E1" : "#4B5563",
      onPress: () => setSettingsVisible(true),
    },
    {
      title: t.helpSupport,
      subtitle: t.helpSupportSub,
      icon: "help-circle-outline",
      iconColor: "#7C3AED",
      onPress: () =>
        Alert.alert(
          t.helpSupport,
          "Kisi bhi madad ke liye humein support@scoutapp.in par email karein ya safety tips follow karein."
        ),
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Top Vibrant Orange Curved Hero Header */}
        <View
          style={[
            styles.orangeHeader,
            { paddingTop: Math.max(insets.top + 10, 44) },
          ]}
        >
          <View style={styles.decorCircleLeft} />
          <View style={styles.decorCircleRight} />

          <View style={styles.headerTopBar}>
            <Text style={styles.headerTitle}>{t.myAccount}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TouchableOpacity
                style={styles.headerLangBadge}
                activeOpacity={0.8}
                onPress={() => setLanguageModalVisible(true)}
              >
                <MaterialCommunityIcons
                  name="translate"
                  size={15}
                  color="#FFFFFF"
                />
                <Text style={styles.headerLangBadgeText}>
                  {language === "hi" ? "हिंदी" : "EN"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerShareBtn}
                activeOpacity={0.8}
                onPress={handleShareProfile}
              >
                <MaterialCommunityIcons
                  name="share-variant-outline"
                  size={19}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroProfileRow}>
            <TouchableOpacity
              style={styles.avatarWrap}
              activeOpacity={0.85}
              onPress={handleAvatarPress}
            >
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>{getInitials(name)}</Text>
                </View>
              )}
              <View style={styles.cameraBadge}>
                {savingAvatar ? (
                  <ActivityIndicator size={11} color={BRAND_ORANGE} />
                ) : (
                  <MaterialCommunityIcons
                    name="camera"
                    size={13}
                    color={BRAND_ORANGE}
                  />
                )}
              </View>
            </TouchableOpacity>

            <View style={styles.heroInfo}>
              <View style={styles.heroNameRow}>
                <Text style={styles.heroName} numberOfLines={1}>
                  {name}
                </Text>
                {isVerifiedCustomer && (
                  <View style={styles.verifiedHeroPill}>
                    <MaterialCommunityIcons
                      name="check-decagram"
                      size={13}
                      color="#16A34A"
                    />
                    <Text style={styles.verifiedHeroPillText}>VERIFIED</Text>
                  </View>
                )}
                {isAdmin && (
                  <View style={styles.adminPill}>
                    <MaterialCommunityIcons
                      name="shield-check"
                      size={12}
                      color={BRAND_ORANGE}
                    />
                    <Text style={styles.adminPillText}>ADMIN</Text>
                  </View>
                )}
              </View>

              {email.length > 0 && (
                <Text style={styles.heroSubText} numberOfLines={1}>
                  {email}
                </Text>
              )}
              <Text style={styles.heroSubText} numberOfLines={1}>
                {phone || "No mobile added"}
              </Text>
              <View style={styles.locBadge}>
                <MaterialCommunityIcons
                  name="map-marker"
                  size={13}
                  color="#FFFFFF"
                />
                <Text style={styles.locBadgeText}>{city}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Rounded Overlapping Content Sheet */}
        <View style={[styles.curvedSheet, { backgroundColor: colors.bg }]}>
          {/* Verified Customer Promo / Status Banner */}
          <TouchableOpacity
            style={[
              styles.verifiedBannerCard,
              {
                backgroundColor: isVerifiedCustomer
                  ? isDark
                    ? "#0F291A"
                    : "#ECFDF5"
                  : isDark
                  ? "#281810"
                  : "#FFF7ED",
                borderColor: isVerifiedCustomer ? "#16A34A" : BRAND_ORANGE,
              },
            ]}
            activeOpacity={0.85}
            onPress={() => setSubModalVisible(true)}
          >
            <View
              style={[
                styles.verifiedBannerIcon,
                {
                  backgroundColor: isVerifiedCustomer
                    ? "#16A34A"
                    : BRAND_ORANGE,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="check-decagram"
                size={23}
                color="#FFFFFF"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.verifiedBannerTitle,
                  { color: colors.text },
                ]}
              >
                {isVerifiedCustomer
                  ? language === "hi"
                    ? "Verified Customer सक्रिय है ✅"
                    : "Verified Customer Active ✅"
                  : language === "hi"
                  ? "Verified Customer बनें — सिर्फ ₹99/माह"
                  : "Get Verified Customer Badge — ₹99/mo"}
              </Text>
              <Text
                style={[
                  styles.verifiedBannerSub,
                  { color: colors.bodyText },
                ]}
                numberOfLines={1}
              >
                {isVerifiedCustomer
                  ? `${
                      language === "hi" ? "अगली रिन्यूअल डेट:" : "Valid till:"
                    } ${formatExpiryDate(subscriptionExpiresAt)}`
                  : language === "hi"
                  ? "कूपन कोड लगाएं और Cashfree से तुरंत पेमेंट करें"
                  : "Apply coupon code & pay securely via Cashfree"}
              </Text>
            </View>
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={isVerifiedCustomer ? "#16A34A" : BRAND_ORANGE}
            />
          </TouchableOpacity>

          {/* Profile Meta & Edit Card */}
          <View
            style={[
              styles.profileMetaCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.metaTopRow}>
              <View style={styles.memberMetaRow}>
                <MaterialCommunityIcons
                  name="calendar-check-outline"
                  size={15}
                  color={BRAND_ORANGE}
                />
                <Text
                  style={[styles.memberSinceText, { color: colors.subText }]}
                >
                  {t.memberSince} {memberSince}
                </Text>
              </View>

              <View style={styles.followStatsRow}>
                <View style={styles.followStatItem}>
                  <Text style={[styles.followStatNum, { color: colors.text }]}>
                    {followersCount}
                  </Text>
                  <Text
                    style={[styles.followStatLabel, { color: colors.subText }]}
                  >
                    {t.followers}
                  </Text>
                </View>
                <View style={styles.followStatDot} />
                <View style={styles.followStatItem}>
                  <Text style={[styles.followStatNum, { color: colors.text }]}>
                    {followingCount}
                  </Text>
                  <Text
                    style={[styles.followStatLabel, { color: colors.subText }]}
                  >
                    {t.following}
                  </Text>
                </View>
              </View>
            </View>

            {bio.length > 0 && (
              <Text style={[styles.userBio, { color: colors.bodyText }]}>
                {bio}
              </Text>
            )}

            <TouchableOpacity
              style={[
                styles.editProfileBtn,
                {
                  backgroundColor: colors.softTealBg,
                  borderColor: colors.softTealBorder,
                },
              ]}
              activeOpacity={0.8}
              onPress={openEditModal}
            >
              <MaterialCommunityIcons
                name="account-edit-outline"
                size={18}
                color={colors.tealText}
              />
              <Text style={[styles.editProfileText, { color: colors.tealText }]}>
                {t.editProfile}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Quick Stats Row */}
          <View
            style={[
              styles.statsRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              style={styles.statBox}
              activeOpacity={0.75}
              onPress={() => router.push("/my-ads")}
            >
              <Text style={[styles.statNumber, { color: colors.tealText }]}>
                {myAdsCount}
              </Text>
              <Text style={[styles.statLabel, { color: colors.bodyText }]}>
                {t.myAds}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.statDivider, { backgroundColor: colors.border }]}
            />

            <TouchableOpacity
              style={styles.statBox}
              activeOpacity={0.75}
              onPress={() => setWishlistModalVisible(true)}
            >
              <Text style={[styles.statNumber, { color: "#DC2626" }]}>
                {wishlistAds.length}
              </Text>
              <Text style={[styles.statLabel, { color: colors.bodyText }]}>
                {t.wishlist}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.statDivider, { backgroundColor: colors.border }]}
            />

            <TouchableOpacity
              style={styles.statBox}
              activeOpacity={0.75}
              onPress={() => router.push("/chats")}
            >
              <Text style={[styles.statNumber, { color: colors.tealText }]}>
                {chatsCount}
              </Text>
              <Text style={[styles.statLabel, { color: colors.bodyText }]}>
                {t.activeChats}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ADMIN ONLY: Notification Sender, Release App Update, Coupons & Reported Ads */}
          {isAdmin && (
            <View
              style={[
                styles.adminCard,
                {
                  backgroundColor: isDark ? "#261710" : "#FFF7ED",
                  borderColor: BRAND_ORANGE,
                },
              ]}
            >
              <View style={styles.adminCardHeader}>
                <MaterialCommunityIcons
                  name="shield-crown-outline"
                  size={16}
                  color={BRAND_ORANGE}
                />
                <Text style={styles.adminCardTag}>ADMIN CONTROLS</Text>
              </View>

              <TouchableOpacity
                style={styles.adminActionRow}
                activeOpacity={0.75}
                onPress={() => setAdminNotifModalVisible(true)}
              >
                <View style={styles.adminIconCircle}>
                  <MaterialCommunityIcons
                    name="bullhorn-outline"
                    size={22}
                    color="#FFFFFF"
                  />
                </View>

                <View style={styles.menuTextWrap}>
                  <Text style={[styles.menuTitle, { color: colors.text }]}>
                    Send Push Notification
                  </Text>
                  <Text
                    style={[styles.menuSub, { color: colors.bodyText }]}
                    numberOfLines={1}
                  >
                    Sabhi users ke Bell icon & screen par pop-up bhejein
                  </Text>
                </View>

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={22}
                  color={BRAND_ORANGE}
                />
              </TouchableOpacity>

              <View
                style={[
                  styles.adminDivider,
                  {
                    backgroundColor: isDark
                      ? "rgba(230, 74, 0, 0.28)"
                      : "#FED7AA",
                  },
                ]}
              />

              {/* Admin Manage Coupons Action */}
              <TouchableOpacity
                style={styles.adminActionRow}
                activeOpacity={0.75}
                onPress={openCouponManagerModal}
              >
                <View
                  style={[
                    styles.adminIconCircle,
                    { backgroundColor: "#7C3AED" },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="ticket-percent-outline"
                    size={22}
                    color="#FFFFFF"
                  />
                </View>

                <View style={styles.menuTextWrap}>
                  <Text style={[styles.menuTitle, { color: colors.text }]}>
                    Manage Discount Coupons
                  </Text>
                  <Text
                    style={[styles.menuSub, { color: colors.bodyText }]}
                    numberOfLines={1}
                  >
                    ₹99 subscription ke liye coupon codes banayein ya band karein
                  </Text>
                </View>

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={22}
                  color="#7C3AED"
                />
              </TouchableOpacity>

              <View
                style={[
                  styles.adminDivider,
                  {
                    backgroundColor: isDark
                      ? "rgba(230, 74, 0, 0.28)"
                      : "#FED7AA",
                  },
                ]}
              />

              {/* Release App Update Action */}
              <TouchableOpacity
                style={styles.adminActionRow}
                activeOpacity={0.75}
                onPress={openReleaseUpdateModal}
              >
                <View
                  style={[
                    styles.adminIconCircle,
                    { backgroundColor: "#16A34A" },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="rocket-launch-outline"
                    size={22}
                    color="#FFFFFF"
                  />
                </View>

                <View style={styles.menuTextWrap}>
                  <Text style={[styles.menuTitle, { color: colors.text }]}>
                    Release App Update
                  </Text>
                  <Text
                    style={[styles.menuSub, { color: colors.bodyText }]}
                    numberOfLines={1}
                  >
                    Naya APK version & update popup sabhi users ko bhejein
                  </Text>
                </View>

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={22}
                  color="#16A34A"
                />
              </TouchableOpacity>

              <View
                style={[
                  styles.adminDivider,
                  {
                    backgroundColor: isDark
                      ? "rgba(230, 74, 0, 0.28)"
                      : "#FED7AA",
                  },
                ]}
              />

              {/* Review Reported Ads Action */}
              <TouchableOpacity
                style={styles.adminActionRow}
                activeOpacity={0.75}
                onPress={openReportedAdsModal}
              >
                <View
                  style={[
                    styles.adminIconCircle,
                    { backgroundColor: "#DC2626" },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="flag-variant-outline"
                    size={22}
                    color="#FFFFFF"
                  />
                </View>

                <View style={styles.menuTextWrap}>
                  <Text style={[styles.menuTitle, { color: colors.text }]}>
                    Review Reported Ads
                  </Text>
                  <Text
                    style={[styles.menuSub, { color: colors.bodyText }]}
                    numberOfLines={1}
                  >
                    Reported listings dekhein aur delete ya dismiss karein
                  </Text>
                </View>

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={22}
                  color="#DC2626"
                />
              </TouchableOpacity>
            </View>
          )}

          {/* Menu List */}
          <View
            style={[
              styles.menuCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {menuItems.map((item, idx) => (
              <TouchableOpacity
                key={item.title}
                style={[
                  styles.menuRow,
                  { borderBottomColor: colors.divider },
                  idx === menuItems.length - 1 && styles.menuRowLast,
                ]}
                activeOpacity={0.7}
                onPress={item.onPress}
              >
                <View
                  style={[
                    styles.menuIconWrap,
                    { backgroundColor: colors.iconBg },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={item.icon}
                    size={22}
                    color={item.iconColor}
                  />
                </View>

                <View style={styles.menuTextWrap}>
                  <Text style={[styles.menuTitle, { color: colors.text }]}>
                    {item.title}
                  </Text>
                  <Text
                    style={[styles.menuSub, { color: colors.subText }]}
                    numberOfLines={1}
                  >
                    {item.subtitle}
                  </Text>
                </View>

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={22}
                  color="#9CA3AF"
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Logout Button */}
          <TouchableOpacity
            style={[
              styles.logoutBtn,
              {
                backgroundColor: colors.logoutBg,
                borderColor: colors.logoutBorder,
              },
            ]}
            activeOpacity={0.8}
            onPress={handleLogout}
          >
            <MaterialCommunityIcons name="logout" size={20} color="#DC2626" />
            <Text style={styles.logoutText}>{t.logout}</Text>
          </TouchableOpacity>

          <Text style={styles.versionText}>
            Scout App • v{installedVersion}
          </Text>
        </View>
      </ScrollView>

      <BottomNav activeTab="account" />

      {/* ===================================================================== */}
      {/* VERIFIED CUSTOMER SUBSCRIPTION (₹99/MO + COUPON + CASHFREE) MODAL     */}
      {/* ===================================================================== */}
      <Modal
        visible={subModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSubModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <MaterialCommunityIcons
                  name="check-decagram"
                  size={22}
                  color="#16A34A"
                />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {language === "hi"
                    ? "Verified Customer प्लान"
                    : "Verified Customer Plan"}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSubModalVisible(false)}>
                <Text style={[styles.modalClose, { color: colors.subText }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Plan Benefits Box */}
              <View
                style={[
                  styles.subBenefitsCard,
                  {
                    backgroundColor: isDark ? "#13261B" : "#F0FDF4",
                    borderColor: "#86EFAC",
                  },
                ]}
              >
                <Text style={styles.subPriceHeadline}>
                  ₹{BASE_SUBSCRIPTION_PRICE}{" "}
                  <Text style={styles.subPricePeriod}>
                    / {language === "hi" ? "महीना (30 दिन)" : "month (30 days)"}
                  </Text>
                </Text>

                <View style={styles.benefitRow}>
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={16}
                    color="#16A34A"
                  />
                  <Text style={[styles.benefitText, { color: colors.text }]}>
                    {language === "hi"
                      ? "प्रोफ़ाइल और सभी विज्ञापनों पर Verified बैज"
                      : "Verified Customer badge on Profile & all Ads"}
                  </Text>
                </View>

                <View style={styles.benefitRow}>
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={16}
                    color="#16A34A"
                  />
                  <Text style={[styles.benefitText, { color: colors.text }]}>
                    {language === "hi"
                      ? "खरीदारों का ज़्यादा भरोसा और तेज़ डील"
                      : "Higher buyer trust & faster deal closures"}
                  </Text>
                </View>
              </View>

              {/* Coupon Code Input Box */}
              <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                {language === "hi"
                  ? "कूपन कोड लगाएं (वैकल्पिक)"
                  : "Have a Coupon Code?"}
              </Text>
              <View style={styles.couponInputRow}>
                <TextInput
                  style={[
                    styles.couponTextInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: appliedCoupon ? "#16A34A" : colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={couponInput}
                  onChangeText={setCouponInput}
                  autoCapitalize="characters"
                  placeholder="e.g. SCOUT20"
                  placeholderTextColor={colors.subText}
                />
                {appliedCoupon ? (
                  <TouchableOpacity
                    style={styles.removeCouponBtn}
                    onPress={() => {
                      setAppliedCoupon(null);
                      setCouponInput("");
                    }}
                  >
                    <Text style={styles.removeCouponText}>
                      {language === "hi" ? "हटाएं" : "Remove"}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.applyCouponBtn}
                    disabled={applyingCoupon}
                    onPress={handleApplyCoupon}
                  >
                    {applyingCoupon ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.applyCouponText}>
                        {language === "hi" ? "लागू करें" : "Apply"}
                      </Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>

              {/* Price Breakdown */}
              <View
                style={[
                  styles.priceBreakdownBox,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={styles.breakdownLine}>
                  <Text style={{ color: colors.bodyText, fontSize: 13 }}>
                    {language === "hi" ? "मासिक शुल्क" : "Monthly Plan"}
                  </Text>
                  <Text style={{ color: colors.text, fontWeight: "700" }}>
                    ₹{BASE_SUBSCRIPTION_PRICE}
                  </Text>
                </View>

                {appliedCoupon && (
                  <View style={styles.breakdownLine}>
                    <Text style={{ color: "#16A34A", fontSize: 13 }}>
                      Coupon ({appliedCoupon.code})
                    </Text>
                    <Text style={{ color: "#16A34A", fontWeight: "800" }}>
                      - ₹{discountAmount}
                    </Text>
                  </View>
                )}

                <View
                  style={[
                    styles.breakdownDivider,
                    { backgroundColor: colors.divider },
                  ]}
                />

                <View style={styles.breakdownLine}>
                  <Text
                    style={{
                      color: colors.text,
                      fontSize: 15,
                      fontWeight: "800",
                    }}
                  >
                    {language === "hi" ? "कुल भुगतान" : "Total Payable"}
                  </Text>
                  <Text
                    style={{
                      color: BRAND_ORANGE,
                      fontSize: 18,
                      fontWeight: "900",
                    }}
                  >
                    ₹{finalPayableAmount}
                  </Text>
                </View>
              </View>

              {/* Cashfree Pay Button */}
              <TouchableOpacity
                style={[
                  styles.cashfreePayBtn,
                  processingPayment && { opacity: 0.7 },
                ]}
                disabled={processingPayment}
                onPress={handleStartCashfreePayment}
              >
                {processingPayment ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <MaterialCommunityIcons
                      name="shield-lock-outline"
                      size={19}
                      color="#FFFFFF"
                    />
                    <Text style={styles.cashfreePayBtnText}>
                      {language === "hi"
                        ? `Cashfree से ₹${finalPayableAmount} पेमेंट करें`
                        : `Pay ₹${finalPayableAmount} via Cashfree`}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {activeOrderId && (
                <TouchableOpacity
                  style={[
                    styles.verifyOrderBtn,
                    { borderColor: "#16A34A" },
                  ]}
                  onPress={handleVerifyCashfreeOrder}
                >
                  <Text style={styles.verifyOrderBtnText}>
                    {language === "hi"
                      ? "पेमेंट पूरा हो गया? Verify करें"
                      : "Completed Payment? Verify Status"}
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ADMIN ONLY: MANAGE COUPONS MODAL */}
      {isAdmin && (
        <Modal
          visible={couponManagerVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setCouponManagerVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
              <View style={styles.modalHeader}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <MaterialCommunityIcons
                    name="ticket-percent"
                    size={21}
                    color="#7C3AED"
                  />
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Discount Coupons
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setCouponManagerVisible(false)}
                >
                  <Text style={[styles.modalClose, { color: colors.subText }]}>
                    ✕
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                  New Coupon Code *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={newCouponCode}
                  onChangeText={setNewCouponCode}
                  autoCapitalize="characters"
                  placeholder="e.g. WELCOME30"
                  placeholderTextColor={colors.subText}
                />

                <View style={styles.themeBtnRow}>
                  <TouchableOpacity
                    style={[
                      styles.themeOptionBtn,
                      {
                        backgroundColor:
                          newCouponType === "flat"
                            ? colors.softTealBg
                            : colors.iconBg,
                        borderColor:
                          newCouponType === "flat"
                            ? BRAND_ORANGE
                            : colors.border,
                      },
                    ]}
                    onPress={() => setNewCouponType("flat")}
                  >
                    <Text
                      style={[
                        styles.themeOptionText,
                        {
                          color:
                            newCouponType === "flat"
                              ? BRAND_ORANGE
                              : colors.subText,
                        },
                      ]}
                    >
                      Flat (₹ Off)
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.themeOptionBtn,
                      {
                        backgroundColor:
                          newCouponType === "percent"
                            ? colors.softTealBg
                            : colors.iconBg,
                        borderColor:
                          newCouponType === "percent"
                            ? BRAND_ORANGE
                            : colors.border,
                      },
                    ]}
                    onPress={() => setNewCouponType("percent")}
                  >
                    <Text
                      style={[
                        styles.themeOptionText,
                        {
                          color:
                            newCouponType === "percent"
                              ? BRAND_ORANGE
                              : colors.subText,
                        },
                      ]}
                    >
                      Percent (% Off)
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text
                  style={[
                    styles.inputLabel,
                    { color: colors.bodyText, marginTop: 10 },
                  ]}
                >
                  {newCouponType === "flat"
                    ? "Discount Amount (₹) *"
                    : "Discount Percentage (%) *"}
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={newCouponValue}
                  onChangeText={setNewCouponValue}
                  keyboardType="numeric"
                  placeholder={newCouponType === "flat" ? "e.g. 20" : "e.g. 25"}
                  placeholderTextColor={colors.subText}
                />

                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    {
                      backgroundColor: "#7C3AED",
                      shadowColor: "#7C3AED",
                      marginTop: 4,
                      marginBottom: 14,
                    },
                  ]}
                  disabled={savingCoupon}
                  onPress={handleCreateCoupon}
                >
                  {savingCoupon ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.saveBtnText}>Save Coupon</Text>
                  )}
                </TouchableOpacity>

                {loadingCoupons ? (
                  <ActivityIndicator color={BRAND_ORANGE} />
                ) : (
                  couponsList.map((cp) => (
                    <View
                      key={String(cp.id)}
                      style={[
                        styles.settingRow,
                        { borderBottomColor: colors.divider },
                      ]}
                    >
                      <View>
                        <Text
                          style={[styles.settingTitle, { color: colors.text }]}
                        >
                          {cp.code}
                        </Text>
                        <Text
                          style={[
                            styles.settingSub,
                            { color: colors.subText },
                          ]}
                        >
                          {cp.discount_type === "percent"
                            ? `${cp.discount_value}% OFF`
                            : `₹${cp.discount_value} OFF`}
                        </Text>
                      </View>
                      <Switch
                        value={Boolean(cp.is_active)}
                        onValueChange={() => handleToggleCouponActive(cp)}
                        trackColor={{ false: "#D1D5DB", true: "#DDD6FE" }}
                        thumbColor={cp.is_active ? "#7C3AED" : "#F3F4F6"}
                      />
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* ADMIN ONLY: REVIEW REPORTED ADS MODAL */}
      {isAdmin && (
        <Modal
          visible={reportedAdsModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setReportedAdsModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
              <View style={styles.modalHeader}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <MaterialCommunityIcons
                    name="flag-variant"
                    size={21}
                    color="#DC2626"
                  />
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Reported Ads ({reportedAdsList.length})
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setReportedAdsModalVisible(false)}
                >
                  <Text style={[styles.modalClose, { color: colors.subText }]}>
                    ✕
                  </Text>
                </TouchableOpacity>
              </View>

              {loadingReports ? (
                <ActivityIndicator
                  color={BRAND_ORANGE}
                  style={{ marginVertical: 24 }}
                />
              ) : (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  style={{ maxHeight: 420 }}
                >
                  {reportedAdsList.length === 0 ? (
                    <Text
                      style={[
                        styles.settingSub,
                        {
                          color: colors.subText,
                          textAlign: "center",
                          paddingVertical: 24,
                        },
                      ]}
                    >
                      Koi pending reported ad nahi mila.
                    </Text>
                  ) : (
                    reportedAdsList.map((rep) => {
                      const busy = moderatingReportId === rep.id;
                      return (
                        <View
                          key={String(rep.id)}
                          style={[
                            styles.reportCardItem,
                            {
                              backgroundColor: colors.inputBg,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.reportCardTitle,
                              { color: colors.text },
                            ]}
                            numberOfLines={1}
                          >
                            {rep.ad_title || `Ad #${rep.ad_id}`}
                          </Text>
                          <Text style={styles.reportCardReason}>
                            Reason: {rep.reason}
                          </Text>
                          {rep.details ? (
                            <Text
                              style={[
                                styles.reportCardDetails,
                                { color: colors.bodyText },
                              ]}
                            >
                              {rep.details}
                            </Text>
                          ) : null}

                          <View style={styles.reportCardBtnRow}>
                            <TouchableOpacity
                              style={[
                                styles.reportDeleteBtn,
                                busy && { opacity: 0.6 },
                              ]}
                              disabled={busy}
                              onPress={() => handleDeleteReportedAd(rep)}
                            >
                              <Text style={styles.reportDeleteBtnText}>
                                Delete Ad
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[
                                styles.reportDismissBtn,
                                {
                                  backgroundColor: colors.card,
                                  borderColor: colors.border,
                                },
                                busy && { opacity: 0.6 },
                              ]}
                              disabled={busy}
                              onPress={() => handleDismissReport(rep.id)}
                            >
                              <Text
                                style={[
                                  styles.reportDismissBtnText,
                                  { color: colors.text },
                                ]}
                              >
                                Dismiss
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
      )}

      {/* ADMIN RELEASE APP UPDATE MODAL */}
      {isAdmin && (
        <Modal
          visible={updateReleaseModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setUpdateReleaseModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
              <View style={styles.modalHeader}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <MaterialCommunityIcons
                    name="rocket-launch"
                    size={21}
                    color="#16A34A"
                  />
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Release App Update
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setUpdateReleaseModalVisible(false)}
                >
                  <Text style={[styles.modalClose, { color: colors.subText }]}>
                    ✕
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <View
                  style={[
                    styles.versionInfoStrip,
                    {
                      backgroundColor: colors.softTealBg,
                      borderColor: colors.softTealBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.versionInfoText,
                      { color: colors.tealText },
                    ]}
                  >
                    App Installed: v{installedVersion} • Server Live: v
                    {liveServerVersion}
                  </Text>
                </View>

                <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                  New Version Number *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={releaseVersionInput}
                  onChangeText={setReleaseVersionInput}
                  placeholder="e.g. 1.0.2"
                  placeholderTextColor={colors.subText}
                />

                <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                  Update Popup Title *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={releaseTitleInput}
                  onChangeText={setReleaseTitleInput}
                  placeholder="e.g. 🚀 Scout v1.0.2 Update Available!"
                  placeholderTextColor={colors.subText}
                />

                <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                  What's New (Release Notes) *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      height: 82,
                      textAlignVertical: "top",
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={releaseNotesInput}
                  onChangeText={setReleaseNotesInput}
                  multiline
                  placeholder="Naye features aur fixes likhein..."
                  placeholderTextColor={colors.subText}
                />

                <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                  APK / Store Download Link *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={releaseUrlInput}
                  onChangeText={setReleaseUrlInput}
                  autoCapitalize="none"
                  keyboardType="url"
                  placeholder="https://..."
                  placeholderTextColor={colors.subText}
                />

                <View
                  style={[
                    styles.settingRow,
                    { borderBottomColor: colors.divider, paddingVertical: 8 },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.settingTitle, { color: colors.text }]}>
                      Force Update (Mandatory)
                    </Text>
                    <Text
                      style={[styles.settingSub, { color: colors.subText }]}
                    >
                      ON karne par user "Later" nahi daba payega
                    </Text>
                  </View>
                  <Switch
                    value={forceUpdateFlag}
                    onValueChange={setForceUpdateFlag}
                    trackColor={{ false: "#D1D5DB", true: "#BBF7D0" }}
                    thumbColor={forceUpdateFlag ? "#16A34A" : "#F3F4F6"}
                  />
                </View>

                <View
                  style={[
                    styles.settingRow,
                    { borderBottomColor: colors.divider, paddingVertical: 8 },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.settingTitle, { color: colors.text }]}>
                      Send Push Notification Also
                    </Text>
                    <Text
                      style={[styles.settingSub, { color: colors.subText }]}
                    >
                      Sabhi users ke Bell icon par bhi alert jayega
                    </Text>
                  </View>
                  <Switch
                    value={notifyOnRelease}
                    onValueChange={setNotifyOnRelease}
                    trackColor={{ false: "#D1D5DB", true: "#FFD4BC" }}
                    thumbColor={notifyOnRelease ? BRAND_ORANGE : "#F3F4F6"}
                  />
                </View>

                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    {
                      backgroundColor: "#16A34A",
                      shadowColor: "#16A34A",
                      flexDirection: "row",
                      justifyContent: "center",
                      gap: 8,
                      opacity: publishingUpdate ? 0.7 : 1,
                    },
                  ]}
                  disabled={publishingUpdate}
                  onPress={handlePublishAppUpdate}
                >
                  {publishingUpdate ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <MaterialCommunityIcons
                        name="rocket-launch"
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.saveBtnText}>
                        Publish Update v{releaseVersionInput.trim() || "1.0.2"}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* Select Language Modal (English / Hindi) */}
      <Modal
        visible={languageModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLanguageModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <MaterialCommunityIcons
                  name="translate"
                  size={22}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {t.selectLanguage}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setLanguageModalVisible(false)}>
                <Text style={[styles.modalClose, { color: colors.subText }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <Text
              style={[
                styles.settingSub,
                { color: colors.subText, marginBottom: 14 },
              ]}
            >
              {t.chooseLanguageSub}
            </Text>

            <TouchableOpacity
              style={[
                styles.langOptionCard,
                {
                  backgroundColor:
                    language === "en" ? colors.softTealBg : colors.inputBg,
                  borderColor:
                    language === "en" ? BRAND_ORANGE : colors.border,
                },
              ]}
              activeOpacity={0.8}
              onPress={() => handleSelectLanguage("en")}
            >
              <View style={styles.langBadgeCircle}>
                <Text style={styles.langBadgeLetter}>EN</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.langTitle, { color: colors.text }]}>
                  English
                </Text>
                <Text style={[styles.langSub, { color: colors.subText }]}>
                  Default English interface
                </Text>
              </View>
              <MaterialCommunityIcons
                name={
                  language === "en"
                    ? "check-circle"
                    : "checkbox-blank-circle-outline"
                }
                size={24}
                color={language === "en" ? BRAND_ORANGE : colors.subText}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.langOptionCard,
                {
                  backgroundColor:
                    language === "hi" ? colors.softTealBg : colors.inputBg,
                  borderColor:
                    language === "hi" ? BRAND_ORANGE : colors.border,
                },
              ]}
              activeOpacity={0.8}
              onPress={() => handleSelectLanguage("hi")}
            >
              <View style={styles.langBadgeCircle}>
                <Text style={styles.langBadgeLetter}>हि</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.langTitle, { color: colors.text }]}>
                  हिंदी (Hindi)
                </Text>
                <Text style={[styles.langSub, { color: colors.subText }]}>
                  हिंदी भाषा में उपयोग करें
                </Text>
              </View>
              <MaterialCommunityIcons
                name={
                  language === "hi"
                    ? "check-circle"
                    : "checkbox-blank-circle-outline"
                }
                size={24}
                color={language === "hi" ? BRAND_ORANGE : colors.subText}
              />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ADMIN ONLY: Broadcast Notification Modal */}
      {isAdmin && (
        <Modal
          visible={adminNotifModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setAdminNotifModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
              <View style={styles.modalHeader}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <MaterialCommunityIcons
                    name="bullhorn"
                    size={21}
                    color={BRAND_ORANGE}
                  />
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Send Notification
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setAdminNotifModalVisible(false)}
                >
                  <Text style={[styles.modalClose, { color: colors.subText }]}>
                    ✕
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={[styles.templateLabel, { color: colors.subText }]}>
                  QUICK TEMPLATES (TAP TO FILL)
                </Text>
                <View style={styles.templateRow}>
                  {QUICK_ADMIN_TEMPLATES.map((tpl) => (
                    <TouchableOpacity
                      key={tpl.label}
                      style={[
                        styles.templateChip,
                        {
                          backgroundColor: colors.softTealBg,
                          borderColor: colors.softTealBorder,
                        },
                      ]}
                      onPress={() => {
                        setBroadcastTitle(tpl.title);
                        setBroadcastBody(tpl.body);
                      }}
                    >
                      <Text
                        style={[
                          styles.templateChipText,
                          { color: colors.tealText },
                        ]}
                      >
                        {tpl.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                  Notification Title *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={broadcastTitle}
                  onChangeText={setBroadcastTitle}
                  placeholder="e.g. 🔥 Mega Offer on Scout!"
                  placeholderTextColor={colors.subText}
                />

                <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                  Message *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      height: 88,
                      textAlignVertical: "top",
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={broadcastBody}
                  onChangeText={setBroadcastBody}
                  multiline
                  placeholder="Users ko dikhne wala message likhein..."
                  placeholderTextColor={colors.subText}
                />

                <View
                  style={[
                    styles.settingRow,
                    { borderBottomColor: colors.divider, paddingVertical: 8 },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.settingTitle, { color: colors.text }]}>
                      Send to My Phone Also
                    </Text>
                    <Text
                      style={[styles.settingSub, { color: colors.subText }]}
                    >
                      Test karne ke liye aapke phone par bhi pop-up aayega
                    </Text>
                  </View>
                  <Switch
                    value={includeSelf}
                    onValueChange={setIncludeSelf}
                    trackColor={{ false: "#D1D5DB", true: "#FFD4BC" }}
                    thumbColor={includeSelf ? BRAND_ORANGE : "#F3F4F6"}
                  />
                </View>

                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    {
                      flexDirection: "row",
                      justifyContent: "center",
                      gap: 8,
                      opacity: sendingBroadcast ? 0.7 : 1,
                    },
                  ]}
                  disabled={sendingBroadcast}
                  onPress={handleSendAdminNotification}
                >
                  {sendingBroadcast ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <MaterialCommunityIcons
                        name="send"
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.saveBtnText}>
                        Send to All Users Now
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* Wishlist Modal */}
      <Modal
        visible={wishlistModalVisible}
        animationType="slide"
        onRequestClose={() => setWishlistModalVisible(false)}
      >
        <View
          style={[
            styles.wishlistModalContainer,
            { backgroundColor: colors.bg },
          ]}
        >
          <View
            style={[
              styles.wishlistHeader,
              { paddingTop: Math.max(insets.top + 8, 20) },
            ]}
          >
            <TouchableOpacity
              style={styles.wishlistBackBtn}
              onPress={() => setWishlistModalVisible(false)}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color="#FFFFFF"
              />
            </TouchableOpacity>
            <Text style={styles.wishlistTitle}>
              {t.myWishlistTitle} ({wishlistAds.length})
            </Text>
          </View>

          <FlatList
            data={wishlistAds}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{
              padding: 14,
              paddingBottom: insets.bottom + 24,
              flexGrow: 1,
            }}
            ListEmptyComponent={
              <View style={styles.emptyWishlistBox}>
                <MaterialCommunityIcons
                  name="heart-off-outline"
                  size={48}
                  color={colors.subText}
                />
                <Text
                  style={[styles.emptyWishlistTitle, { color: colors.text }]}
                >
                  {t.wishlistEmptyTitle}
                </Text>
                <Text
                  style={[styles.emptyWishlistSub, { color: colors.subText }]}
                >
                  {t.wishlistEmptySub}
                </Text>
                <TouchableOpacity
                  style={styles.exploreBtn}
                  onPress={() => {
                    setWishlistModalVisible(false);
                    router.push("/");
                  }}
                >
                  <Text style={styles.exploreBtnText}>{t.exploreAds}</Text>
                </TouchableOpacity>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.wishCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
                activeOpacity={0.85}
                onPress={() => {
                  setWishlistModalVisible(false);
                  router.push({
                    pathname: "/listing/[id]",
                    params: { id: item.id },
                  });
                }}
              >
                <Image source={{ uri: item.image }} style={styles.wishImg} />
                <View style={styles.wishInfo}>
                  <Text style={[styles.wishPrice, { color: colors.text }]}>
                    {item.price}
                  </Text>
                  <Text
                    style={[styles.wishTitle, { color: colors.bodyText }]}
                    numberOfLines={2}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={[styles.wishMeta, { color: colors.subText }]}
                    numberOfLines={1}
                  >
                    📍 {item.city} • {item.category}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.wishRemoveBtn,
                    { backgroundColor: colors.logoutBg },
                  ]}
                  onPress={() => removeFromWishlist(item.id)}
                >
                  <MaterialCommunityIcons
                    name="heart"
                    size={22}
                    color="#DC2626"
                  />
                </TouchableOpacity>
              </TouchableOpacity>
            )}
          />
        </View>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {t.editProfile}
              </Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Text style={[styles.modalClose, { color: colors.subText }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                Full Name *
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Apna naam likhein"
                placeholderTextColor={colors.subText}
              />

              <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                Email Address
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={draftEmail}
                onChangeText={setDraftEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="e.g. ayaz@example.com"
                placeholderTextColor={colors.subText}
              />

              <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                Phone Number
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={draftPhone}
                onChangeText={setDraftPhone}
                keyboardType="phone-pad"
                placeholder="9876543210"
                placeholderTextColor={colors.subText}
              />

              <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                City
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={draftCity}
                onChangeText={setDraftCity}
                placeholder="e.g. Surat, Gujarat"
                placeholderTextColor={colors.subText}
              />

              <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
                Bio
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    height: 74,
                    textAlignVertical: "top",
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={draftBio}
                onChangeText={setDraftBio}
                multiline
                placeholder="Apne baare mein kuch likhein..."
                placeholderTextColor={colors.subText}
              />

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveProfile}
              >
                <Text style={styles.saveBtnText}>{t.saveChanges}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Settings Modal */}
      <Modal
        visible={settingsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {t.settingsTitle}
              </Text>
              <TouchableOpacity onPress={() => setSettingsVisible(false)}>
                <Text style={[styles.modalClose, { color: colors.subText }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            {/* Language Selector inside Settings */}
            <View
              style={[
                styles.themeSection,
                { borderBottomColor: colors.divider },
              ]}
            >
              <Text style={[styles.settingTitle, { color: colors.text }]}>
                {t.languageTitle}
              </Text>
              <Text style={[styles.settingSub, { color: colors.subText }]}>
                {t.chooseLanguageSub}
              </Text>

              <View style={styles.themeBtnRow}>
                <TouchableOpacity
                  style={[
                    styles.themeOptionBtn,
                    {
                      backgroundColor:
                        language === "en" ? colors.softTealBg : colors.iconBg,
                      borderColor:
                        language === "en" ? BRAND_ORANGE : colors.border,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectLanguage("en")}
                >
                  <Text
                    style={[
                      styles.themeOptionText,
                      {
                        color:
                          language === "en" ? BRAND_ORANGE : colors.subText,
                      },
                    ]}
                  >
                    English
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.themeOptionBtn,
                    {
                      backgroundColor:
                        language === "hi" ? colors.softTealBg : colors.iconBg,
                      borderColor:
                        language === "hi" ? BRAND_ORANGE : colors.border,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectLanguage("hi")}
                >
                  <Text
                    style={[
                      styles.themeOptionText,
                      {
                        color:
                          language === "hi" ? BRAND_ORANGE : colors.subText,
                      },
                    ]}
                  >
                    हिंदी (Hindi)
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Theme Selector */}
            <View
              style={[
                styles.themeSection,
                { borderBottomColor: colors.divider },
              ]}
            >
              <Text style={[styles.settingTitle, { color: colors.text }]}>
                {t.appTheme}
              </Text>
              <Text style={[styles.settingSub, { color: colors.subText }]}>
                {t.appThemeSub}
              </Text>

              <View style={styles.themeBtnRow}>
                <TouchableOpacity
                  style={[
                    styles.themeOptionBtn,
                    {
                      backgroundColor: !isDark
                        ? colors.softTealBg
                        : colors.iconBg,
                      borderColor: !isDark ? BRAND_ORANGE : colors.border,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setTheme("light")}
                >
                  <MaterialCommunityIcons
                    name="white-balance-sunny"
                    size={18}
                    color={!isDark ? BRAND_ORANGE : colors.subText}
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: !isDark ? BRAND_ORANGE : colors.subText },
                    ]}
                  >
                    {t.light}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.themeOptionBtn,
                    {
                      backgroundColor: isDark
                        ? colors.softTealBg
                        : colors.iconBg,
                      borderColor: isDark ? "#FF7A33" : colors.border,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setTheme("dark")}
                >
                  <MaterialCommunityIcons
                    name="weather-night"
                    size={18}
                    color={isDark ? "#FF7A33" : colors.subText}
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: isDark ? "#FF7A33" : colors.subText },
                    ]}
                  >
                    {t.dark}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View
              style={[styles.settingRow, { borderBottomColor: colors.divider }]}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.settingTitle, { color: colors.text }]}>
                  {t.pushNotif}
                </Text>
                <Text style={[styles.settingSub, { color: colors.subText }]}>
                  {t.pushNotifSub}
                </Text>
              </View>
              <Switch
                value={notifEnabled}
                onValueChange={setNotifEnabled}
                trackColor={{ false: "#D1D5DB", true: "#FFD4BC" }}
                thumbColor={notifEnabled ? BRAND_ORANGE : "#F3F4F6"}
              />
            </View>

            <View
              style={[styles.settingRow, { borderBottomColor: colors.divider }]}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.settingTitle, { color: colors.text }]}>
                  {t.showPhone}
                </Text>
                <Text style={[styles.settingSub, { color: colors.subText }]}>
                  {t.showPhoneSub}
                </Text>
              </View>
              <Switch
                value={showPhoneOnAds}
                onValueChange={setShowPhoneOnAds}
                trackColor={{ false: "#D1D5DB", true: "#FFD4BC" }}
                thumbColor={showPhoneOnAds ? BRAND_ORANGE : "#F3F4F6"}
              />
            </View>

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => setSettingsVisible(false)}
            >
              <Text style={styles.saveBtnText}>{t.done}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingBottom: 28,
  },
  orangeHeader: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 18,
    paddingBottom: 46,
    overflow: "hidden",
    position: "relative",
  },
  decorCircleLeft: {
    position: "absolute",
    top: -30,
    left: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  decorCircleRight: {
    position: "absolute",
    top: 10,
    right: -45,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
  },
  headerTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  headerTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  headerLangBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  headerLangBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  headerShareBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroProfileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatarWrap: {
    position: "relative",
    width: 72,
    height: 72,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 4,
  },
  avatarImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2.5,
    borderColor: "#FFFFFF",
  },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  avatarText: {
    fontSize: 25,
    fontWeight: "800",
    color: BRAND_ORANGE,
  },
  heroInfo: {
    flex: 1,
  },
  heroNameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  heroName: {
    fontSize: 21,
    fontWeight: "800",
    color: "#FFFFFF",
    flexShrink: 1,
  },
  verifiedHeroPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  verifiedHeroPillText: {
    color: "#15803D",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  adminPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  adminPillText: {
    color: BRAND_ORANGE,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  heroSubText: {
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.9)",
    marginTop: 2,
  },
  locBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    marginTop: 6,
  },
  locBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  curvedSheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -26,
    paddingHorizontal: 14,
    paddingTop: 18,
  },

  // Verified Customer Banner
  verifiedBannerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 13,
    borderRadius: 18,
    borderWidth: 1.5,
    marginBottom: 12,
    elevation: 2,
  },
  verifiedBannerIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  verifiedBannerTitle: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  verifiedBannerSub: {
    fontSize: 12,
    marginTop: 2,
  },

  // Subscription Modal Styles
  subBenefitsCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  subPriceHeadline: {
    fontSize: 26,
    fontWeight: "900",
    color: "#16A34A",
    marginBottom: 4,
  },
  subPricePeriod: {
    fontSize: 13,
    fontWeight: "700",
    color: "#15803D",
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  benefitText: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  couponInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  couponTextInput: {
    flex: 1,
    borderWidth: 1.3,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 14,
    fontWeight: "800",
  },
  applyCouponBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 16,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  applyCouponText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "800",
  },
  removeCouponBtn: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  removeCouponText: {
    color: "#DC2626",
    fontSize: 13,
    fontWeight: "800",
  },
  priceBreakdownBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
    gap: 6,
  },
  breakdownLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  breakdownDivider: {
    height: 1,
    marginVertical: 4,
  },
  cashfreePayBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#16A34A",
    paddingVertical: 14,
    borderRadius: 26,
    elevation: 3,
  },
  cashfreePayBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  verifyOrderBtn: {
    marginTop: 10,
    borderWidth: 1.5,
    paddingVertical: 11,
    borderRadius: 24,
    alignItems: "center",
  },
  verifyOrderBtnText: {
    color: "#16A34A",
    fontSize: 13.5,
    fontWeight: "800",
  },

  profileMetaCard: {
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  metaTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  memberMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  memberSinceText: {
    fontSize: 12,
    fontWeight: "600",
  },
  followStatsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  followStatItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  followStatNum: {
    fontSize: 14,
    fontWeight: "800",
  },
  followStatLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  followStatDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#9CA3AF",
  },
  userBio: {
    fontSize: 13,
    marginTop: 10,
    lineHeight: 18,
  },
  editProfileBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: 24,
    borderWidth: 1,
  },
  editProfileText: {
    fontSize: 14,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    paddingVertical: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
  },
  statDivider: {
    width: 1,
  },
  statNumber: {
    fontSize: 19,
    fontWeight: "800",
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },

  // Language Option Cards
  langOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  langBadgeCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BRAND_ORANGE,
    alignItems: "center",
    justifyContent: "center",
  },
  langBadgeLetter: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  langTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  langSub: {
    fontSize: 12,
    marginTop: 2,
  },

  // Admin Card Styles
  adminCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 13,
    marginBottom: 12,
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  adminCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 9,
  },
  adminCardTag: {
    fontSize: 11,
    fontWeight: "900",
    color: BRAND_ORANGE,
    letterSpacing: 0.6,
  },
  adminActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  adminDivider: {
    height: 1,
    marginVertical: 10,
  },
  adminIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: BRAND_ORANGE,
    alignItems: "center",
    justifyContent: "center",
  },
  reportCardItem: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  reportCardTitle: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  reportCardReason: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#DC2626",
    marginTop: 3,
  },
  reportCardDetails: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  reportCardBtnRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  reportDeleteBtn: {
    flex: 1,
    backgroundColor: "#DC2626",
    paddingVertical: 8,
    borderRadius: 16,
    alignItems: "center",
  },
  reportDeleteBtnText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "800",
  },
  reportDismissBtn: {
    flex: 1,
    borderWidth: 1,
    paddingVertical: 8,
    borderRadius: 16,
    alignItems: "center",
  },
  reportDismissBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  versionInfoStrip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    alignItems: "center",
  },
  versionInfoText: {
    fontSize: 12,
    fontWeight: "800",
  },
  templateLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginBottom: 7,
  },
  templateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  templateChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  templateChipText: {
    fontSize: 12,
    fontWeight: "700",
  },

  menuCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  menuRowLast: {
    borderBottomWidth: 0,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  menuTextWrap: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  menuSub: {
    fontSize: 12,
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 26,
    paddingVertical: 13,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#DC2626",
  },
  versionText: {
    textAlign: "center",
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 14,
  },

  // Wishlist Modal Styles
  wishlistModalContainer: {
    flex: 1,
  },
  wishlistHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
  },
  wishlistBackBtn: { padding: 4 },
  wishlistTitle: { fontSize: 19, fontWeight: "800", color: "#FFFFFF" },
  wishCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    gap: 12,
    elevation: 2,
  },
  wishImg: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: "#E5E7EB",
  },
  wishInfo: {
    flex: 1,
  },
  wishPrice: {
    fontSize: 16,
    fontWeight: "800",
  },
  wishTitle: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  wishMeta: {
    fontSize: 11,
    marginTop: 4,
  },
  wishRemoveBtn: {
    padding: 8,
    borderRadius: 20,
  },
  emptyWishlistBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    marginTop: 40,
  },
  emptyWishlistTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginTop: 12,
  },
  emptyWishlistSub: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  exploreBtn: {
    marginTop: 16,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 24,
  },
  exploreBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  // Theme & Language Selector Styles
  themeSection: {
    paddingBottom: 14,
    marginBottom: 4,
    borderBottomWidth: 1,
  },
  themeBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  themeOptionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1.3,
  },
  themeOptionText: {
    fontSize: 14,
    fontWeight: "700",
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    padding: 18,
    maxHeight: "88%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  modalClose: {
    fontSize: 20,
    fontWeight: "600",
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
    fontSize: 14,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  settingSub: {
    fontSize: 12,
    marginTop: 2,
  },
  saveBtn: {
    marginTop: 14,
    backgroundColor: BRAND_ORANGE,
    paddingVertical: 13,
    borderRadius: 26,
    alignItems: "center",
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  saveBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});