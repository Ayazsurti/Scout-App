import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import { AppLanguage, useLanguage } from "../../context/LanguageContext";
import { useTheme } from "../../context/ThemeContext";
import {
  AdItem,
  getAdById,
  isWishlisted,
  sendOfferForAd,
  startOrOpenChatForAd,
  syncAdsFromServer,
  toggleWishlistId,
} from "../../data/adsStore";
import { supabase } from "../../lib/supabase";

const BRAND_ORANGE = "#E64A00";

const REPORT_REASONS: { id: string; labelEn: string; labelHi: string }[] = [
  {
    id: "spam_fake",
    labelEn: "Spam or Fake Listing",
    labelHi: "स्पैम या नकली विज्ञापन",
  },
  {
    id: "already_sold",
    labelEn: "Item Already Sold",
    labelHi: "सामान पहले ही बिक चुका है",
  },
  {
    id: "wrong_price",
    labelEn: "Misleading Price or Details",
    labelHi: "गलत कीमत या भ्रामक जानकारी",
  },
  {
    id: "fraud_scam",
    labelEn: "Suspected Fraud / Scam",
    labelHi: "धोखाधड़ी या स्कैम का संदेह",
  },
  {
    id: "inappropriate",
    labelEn: "Inappropriate or Prohibited Item",
    labelHi: "अनुचित या प्रतिबंधित सामान",
  },
];

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatPublishDateTime(
  isoDate?: string | null,
  lang: AppLanguage = "en"
): string {
  const fallback = lang === "hi" ? "अभी-अभी" : "Just now";
  if (!isoDate) return fallback;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return fallback;

  const day = String(d.getDate()).padStart(2, "0");
  const month = MONTHS[d.getMonth()];
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
}

function isJustListed(isoDate?: string | null): boolean {
  if (!isoDate) return true;
  const createdMs = new Date(isoDate).getTime();
  if (Number.isNaN(createdMs)) return true;
  const diffHours = (Date.now() - createdMs) / (1000 * 60 * 60);
  return diffHours >= -1 && diffHours <= 24;
}

function parseNumericPrice(priceStr?: string): number {
  if (!priceStr) return 0;
  const digits = priceStr.replace(/[^0-9]/g, "");
  return parseInt(digits, 10) || 0;
}

function getTouchDistance(
  touches: readonly { pageX: number; pageY: number }[]
): number {
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.sqrt(dx * dx + dy * dy);
}

interface ZoomablePhotoProps {
  uri: string;
  width: number;
  height: number;
  isActive: boolean;
  externalZoom: { scale: number; nonce: number };
  onScaleChange: (scale: number) => void;
}

function ZoomablePhoto({
  uri,
  width,
  height,
  isActive,
  externalZoom,
  onScaleChange,
}: ZoomablePhotoProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const panXAnim = useRef(new Animated.Value(0)).current;
  const panYAnim = useRef(new Animated.Value(0)).current;

  const currentScaleRef = useRef(1);
  const baseScaleRef = useRef(1);
  const offsetXRef = useRef(0);
  const offsetYRef = useRef(0);
  const initialPinchDistRef = useRef<number | null>(null);
  const isPinchingRef = useRef(false);
  const lastTapRef = useRef(0);

  const onScaleChangeRef = useRef(onScaleChange);
  onScaleChangeRef.current = onScaleChange;

  const sizeRef = useRef({ width, height });
  sizeRef.current = { width, height };

  const applyAnimatedZoom = useCallback(
    (targetScale: number) => {
      const clamped = Math.min(4, Math.max(1, targetScale));
      currentScaleRef.current = clamped;
      onScaleChangeRef.current(clamped);

      if (clamped <= 1.02) {
        offsetXRef.current = 0;
        offsetYRef.current = 0;
        Animated.parallel([
          Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: true,
            friction: 7,
          }),
          Animated.spring(panXAnim, {
            toValue: 0,
            useNativeDriver: true,
            friction: 7,
          }),
          Animated.spring(panYAnim, {
            toValue: 0,
            useNativeDriver: true,
            friction: 7,
          }),
        ]).start();
      } else {
        const maxX = ((clamped - 1) * sizeRef.current.width) / 2;
        const maxY = ((clamped - 1) * sizeRef.current.height) / 2;
        offsetXRef.current = Math.min(
          maxX,
          Math.max(-maxX, offsetXRef.current)
        );
        offsetYRef.current = Math.min(
          maxY,
          Math.max(-maxY, offsetYRef.current)
        );
        Animated.parallel([
          Animated.spring(scaleAnim, {
            toValue: clamped,
            useNativeDriver: true,
            friction: 7,
          }),
          Animated.spring(panXAnim, {
            toValue: offsetXRef.current,
            useNativeDriver: true,
            friction: 7,
          }),
          Animated.spring(panYAnim, {
            toValue: offsetYRef.current,
            useNativeDriver: true,
            friction: 7,
          }),
        ]).start();
      }
    },
    [panXAnim, panYAnim, scaleAnim]
  );

  useEffect(() => {
    if (!isActive) {
      currentScaleRef.current = 1;
      offsetXRef.current = 0;
      offsetYRef.current = 0;
      scaleAnim.setValue(1);
      panXAnim.setValue(0);
      panYAnim.setValue(0);
    }
  }, [isActive, panXAnim, panYAnim, scaleAnim]);

  useEffect(() => {
    if (isActive && externalZoom.nonce > 0) {
      applyAnimatedZoom(externalZoom.scale);
    }
  }, [isActive, externalZoom, applyAnimatedZoom]);

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      if (currentScaleRef.current > 1.05) {
        applyAnimatedZoom(1);
      } else {
        applyAnimatedZoom(2.5);
      }
    } else {
      lastTapRef.current = now;
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) =>
        evt.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        if (evt.nativeEvent.touches.length >= 2) return true;
        if (
          currentScaleRef.current > 1.02 &&
          (Math.abs(gestureState.dx) > 4 || Math.abs(gestureState.dy) > 4)
        ) {
          return true;
        }
        return false;
      },
      onPanResponderGrant: (evt) => {
        baseScaleRef.current = currentScaleRef.current;
        if (evt.nativeEvent.touches.length >= 2) {
          isPinchingRef.current = true;
          initialPinchDistRef.current = getTouchDistance(
            evt.nativeEvent.touches
          );
        } else {
          isPinchingRef.current = false;
          initialPinchDistRef.current = null;
        }
      },
      onPanResponderMove: (evt, gestureState) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const dist = getTouchDistance(touches);
          if (!initialPinchDistRef.current) {
            initialPinchDistRef.current = dist;
            baseScaleRef.current = currentScaleRef.current;
            isPinchingRef.current = true;
            return;
          }
          const rawScale =
            baseScaleRef.current * (dist / initialPinchDistRef.current);
          const clamped = Math.min(4, Math.max(1, rawScale));
          currentScaleRef.current = clamped;
          scaleAnim.setValue(clamped);

          if (clamped <= 1.02) {
            offsetXRef.current = 0;
            offsetYRef.current = 0;
            panXAnim.setValue(0);
            panYAnim.setValue(0);
          }
          onScaleChangeRef.current(clamped);
        } else if (!isPinchingRef.current && currentScaleRef.current > 1.02) {
          const maxX =
            ((currentScaleRef.current - 1) * sizeRef.current.width) / 2;
          const maxY =
            ((currentScaleRef.current - 1) * sizeRef.current.height) / 2;
          const nextX = Math.min(
            maxX,
            Math.max(-maxX, offsetXRef.current + gestureState.dx)
          );
          const nextY = Math.min(
            maxY,
            Math.max(-maxY, offsetYRef.current + gestureState.dy)
          );
          panXAnim.setValue(nextX);
          panYAnim.setValue(nextY);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (!isPinchingRef.current && currentScaleRef.current > 1.02) {
          const maxX =
            ((currentScaleRef.current - 1) * sizeRef.current.width) / 2;
          const maxY =
            ((currentScaleRef.current - 1) * sizeRef.current.height) / 2;
          offsetXRef.current = Math.min(
            maxX,
            Math.max(-maxX, offsetXRef.current + gestureState.dx)
          );
          offsetYRef.current = Math.min(
            maxY,
            Math.max(-maxY, offsetYRef.current + gestureState.dy)
          );
        }

        if (currentScaleRef.current <= 1.05) {
          applyAnimatedZoom(1);
        }
        isPinchingRef.current = false;
        initialPinchDistRef.current = null;
      },
      onPanResponderTerminate: () => {
        isPinchingRef.current = false;
        initialPinchDistRef.current = null;
      },
    })
  ).current;

  return (
    <View
      style={{
        width,
        height,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      }}
      {...panResponder.panHandlers}
    >
      <Pressable
        onPress={handleDoubleTap}
        style={{
          width,
          height,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View
          style={{
            width,
            height,
            transform: [
              { translateX: panXAnim },
              { translateY: panYAnim },
              { scale: scaleAnim },
            ],
          }}
        >
          <Image
            source={{ uri }}
            style={{ width, height }}
            resizeMode="contain"
          />
        </Animated.View>
      </Pressable>
    </View>
  );
}

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { t, getCategoryLabel, language } = useLanguage();

  const galleryScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const fullScreenScrollRef =
    useRef<React.ComponentRef<typeof ScrollView>>(null);
  const hasCountedViewRef = useRef<string | null>(null);

  const [ad, setAd] = useState<AdItem | undefined>(() =>
    id ? getAdById(id) : undefined
  );
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [liked, setLiked] = useState<boolean>(() =>
    id ? isWishlisted(id) : false
  );
  const [isFollowing, setIsFollowing] = useState(false);
  const [sellerFollowers, setSellerFollowers] = useState(0);
  const [sellerFullName, setSellerFullName] = useState<string>("");

  // Make an Offer Modal States
  const [offerModalVisible, setOfferModalVisible] = useState(false);
  const [offerPriceInput, setOfferPriceInput] = useState("");
  const [offerNoteInput, setOfferNoteInput] = useState("");

  // Step 4: Report Ad Modal States
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [selectedReportReason, setSelectedReportReason] = useState<string>(
    REPORT_REASONS[0].id
  );
  const [reportDetailsInput, setReportDetailsInput] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [hasReported, setHasReported] = useState(false);

  // Seller Rating & Verified Badge States
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [selectedRating, setSelectedRating] = useState(5);
  const [ratingReviewInput, setRatingReviewInput] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);
  const [sellerAvgRating, setSellerAvgRating] = useState<string>("4.8");
  const [isVerifiedSeller, setIsVerifiedSeller] = useState<boolean>(false);

  // Real-time Publish Date/Time, Live Views & Live Likes States
  const [publishedAt, setPublishedAt] = useState<string | null>(
    () => (ad as any)?.created_at || (ad as any)?.createdAt || null
  );
  const [viewsCount, setViewsCount] = useState<number>(() =>
    Number((ad as any)?.views_count ?? (ad as any)?.viewsCount ?? 0)
  );
  const [likesCount, setLikesCount] = useState<number>(() =>
    Math.max(
      isWishlisted(String(id || "")) ? 1 : 0,
      Number((ad as any)?.likes_count ?? (ad as any)?.likesCount ?? 0)
    )
  );
  const [liveSellerPhone, setLiveSellerPhone] = useState<string>(
    () => ad?.sellerPhone || ""
  );

  // Full-Screen Photo Viewer States
  const [isFullScreenOpen, setIsFullScreenOpen] = useState(false);
  const [fullScreenIndex, setFullScreenIndex] = useState(0);
  const [currentZoom, setCurrentZoom] = useState(1);
  const [externalZoom, setExternalZoom] = useState({ scale: 1, nonce: 0 });

  // Seller full name, followers count, rating & verified status load karein
  useEffect(() => {
    const cleanPhone = (liveSellerPhone || ad?.sellerPhone || "").replace(
      /\D/g,
      ""
    );
    const adUserId = (ad as any)?.userId ?? (ad as any)?.user_id;

    if (!cleanPhone && !adUserId) {
      setIsVerifiedSeller(false);
      return;
    }

    setIsVerifiedSeller(Boolean(cleanPhone));

    const loadSellerInfo = async () => {
      try {
        let query = supabase
          .from("users")
          .select("id, name, followers_count, is_verified");

        if (cleanPhone) {
          query = query.eq("phone", cleanPhone);
        } else {
          query = query.eq("id", adUserId);
        }

        const { data: sellerRow } = await query.maybeSingle();
        if (sellerRow) {
          if (sellerRow.name && String(sellerRow.name).trim().length > 0) {
            setSellerFullName(String(sellerRow.name).trim());
          }
          setSellerFollowers(Number(sellerRow.followers_count || 0));
          if (typeof sellerRow.is_verified === "boolean") {
            setIsVerifiedSeller(sellerRow.is_verified || Boolean(cleanPhone));
          }
        }

        if (user?.id && cleanPhone) {
          const { data: followRow } = await supabase
            .from("user_follows")
            .select("id")
            .eq("follower_id", user.id)
            .eq("following_phone", cleanPhone)
            .maybeSingle();
          setIsFollowing(Boolean(followRow));
        }

        if (cleanPhone) {
          const { data: ratingsData } = await supabase
            .from("seller_ratings")
            .select("rating")
            .eq("seller_phone", cleanPhone);

          if (Array.isArray(ratingsData) && ratingsData.length > 0) {
            const sum = ratingsData.reduce(
              (acc: number, row: any) => acc + Number(row.rating || 0),
              0
            );
            setSellerAvgRating((sum / ratingsData.length).toFixed(1));
          }
        }
      } catch {
        // Ignore offline errors
      }
    };

    loadSellerInfo();
  }, [liveSellerPhone, ad?.sellerPhone, ad, user?.id]);

  // Supabase se live stats load karein, View count +1 karein, aur Real-Time listener lagayein
  useEffect(() => {
    if (!id) return;
    const adIdStr = String(id);
    let active = true;

    const loadAndTrackEngagement = async () => {
      try {
        const { data: row } = await supabase
          .from("ads")
          .select("created_at, views_count, likes_count, seller_phone")
          .eq("id", adIdStr)
          .maybeSingle();

        if (!active) return;

        const currentViews = Number(row?.views_count ?? 0);
        const currentLikes = Number(row?.likes_count ?? 0);

        if (row?.created_at) setPublishedAt(row.created_at);
        if (row?.seller_phone) setLiveSellerPhone(row.seller_phone);
        setLikesCount(
          Math.max(isWishlisted(adIdStr) ? 1 : 0, currentLikes)
        );

        if (hasCountedViewRef.current !== adIdStr) {
          hasCountedViewRef.current = adIdStr;

          const { data: rpcViews, error: rpcError } = await supabase.rpc(
            "increment_ad_views",
            { p_ad_id: adIdStr }
          );

          if (!rpcError && typeof rpcViews === "number") {
            if (active) setViewsCount(rpcViews);
          } else {
            const nextViews = currentViews + 1;
            if (active) setViewsCount(nextViews);
            await supabase
              .from("ads")
              .update({ views_count: nextViews })
              .eq("id", adIdStr);
          }
        } else {
          setViewsCount(currentViews);
        }
      } catch {
        // Offline fallback
      }
    };

    loadAndTrackEngagement();

    const channel = supabase
      .channel(`ad-realtime-${adIdStr}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "ads",
          filter: `id=eq.${adIdStr}`,
        },
        (payload) => {
          const updated = payload.new as any;
          if (!active) return;
          if (typeof updated.views_count === "number") {
            setViewsCount(updated.views_count);
          }
          if (typeof updated.likes_count === "number") {
            setLikesCount(updated.likes_count);
          }
          if (updated.created_at) {
            setPublishedAt(updated.created_at);
          }
          if (updated.seller_phone) {
            setLiveSellerPhone(updated.seller_phone);
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      setActiveImageIndex(0);
      setLiked(isWishlisted(id));

      const existing = getAdById(id);
      if (existing) {
        setAd({ ...existing });
        if ((existing as any).created_at || (existing as any).createdAt) {
          setPublishedAt(
            (existing as any).created_at || (existing as any).createdAt
          );
        }
        if (existing.sellerPhone) {
          setLiveSellerPhone(existing.sellerPhone);
        }
        if (existing.sellerName) {
          setSellerFullName(existing.sellerName);
        }
      }

      syncAdsFromServer().then(() => {
        const refreshed = getAdById(id);
        if (refreshed) {
          setAd({ ...refreshed });
          if ((refreshed as any).created_at || (refreshed as any).createdAt) {
            setPublishedAt(
              (refreshed as any).created_at || (refreshed as any).createdAt
            );
          }
          if (refreshed.sellerPhone) {
            setLiveSellerPhone(refreshed.sellerPhone);
          }
          if (refreshed.sellerName) {
            setSellerFullName(refreshed.sellerName);
          }
        }
      });
    }, [id])
  );

  if (!ad) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <StatusBar barStyle="light-content" />
        <MaterialCommunityIcons
          name="package-variant-closed-remove"
          size={48}
          color={colors.subText}
        />
        <Text style={[styles.notFound, { color: colors.subText }]}>
          {t.productNotFound}
        </Text>
        <TouchableOpacity
          style={styles.backFallbackBtn}
          onPress={() => router.back()}
        >
          <Text style={styles.backFallbackText}>{t.goBack}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const adImages =
    ad.images && ad.images.length > 0 ? ad.images : ad.image ? [ad.image] : [];

  const isMyAd = Boolean(ad.isMine);
  const isSold = Boolean(ad.isSold);
  const resolvedSellerName =
    sellerFullName || ad.sellerName || user?.name || `Seller (${ad.city})`;
  const sellerDisplayName = isMyAd
    ? `${resolvedSellerName} (${language === "hi" ? "आप" : "You"})`
    : resolvedSellerName;
  const activeSellerPhone = liveSellerPhone || ad.sellerPhone || "";
  const freshListing = isJustListed(publishedAt);

  // Quick Offer Chips (95%, 90%, 85% of Asking Price)
  const numericAskingPrice = parseNumericPrice(ad.price);
  const quickOfferPrices =
    numericAskingPrice >= 500
      ? [
          Math.round((numericAskingPrice * 0.95) / 50) * 50,
          Math.round((numericAskingPrice * 0.9) / 50) * 50,
          Math.round((numericAskingPrice * 0.85) / 50) * 50,
        ].filter(
          (val, idx, arr) =>
            val > 0 && val < numericAskingPrice && arr.indexOf(val) === idx
        )
      : [];

  const openMakeOfferModal = () => {
    if (isSold) return;
    const defaultSuggested =
      quickOfferPrices[1] ||
      (numericAskingPrice > 0 ? Math.round(numericAskingPrice * 0.9) : 0);
    setOfferPriceInput(defaultSuggested > 0 ? String(defaultSuggested) : "");
    setOfferNoteInput("");
    setOfferModalVisible(true);
  };

  const handleSubmitOffer = () => {
    const cleanNum = Number(offerPriceInput.replace(/[^0-9]/g, ""));
    if (!cleanNum || cleanNum <= 0) {
      Alert.alert(
        language === "hi" ? "सही कीमत लिखें" : "Enter Valid Offer",
        language === "hi"
          ? "कृपया अपना ऑफर प्राइस (₹) दर्ज करें।"
          : "Kripya apni offer price (₹) darj karein."
      );
      return;
    }

    const thread = sendOfferForAd(ad, cleanNum, offerNoteInput);
    setOfferModalVisible(false);
    router.push({
      pathname: "/chat/[id]",
      params: { id: thread.id },
    });
  };

  const handleSubmitReport = async () => {
    if (submittingReport) return;
    const chosen =
      REPORT_REASONS.find((r) => r.id === selectedReportReason) ||
      REPORT_REASONS[0];

    setSubmittingReport(true);
    try {
      await supabase.from("ad_reports").insert([
        {
          ad_id: String(ad.id),
          ad_title: ad.title,
          reported_by_user_id: user?.id ? Number(user.id) : null,
          reason: chosen.labelEn,
          details: reportDetailsInput.trim() || null,
          status: "pending",
        },
      ]);

      setHasReported(true);
      setReportDetailsInput("");
      setReportModalVisible(false);

      Alert.alert(
        language === "hi" ? "रिपोर्ट दर्ज हो गई" : "Report Submitted",
        language === "hi"
          ? "धन्यवाद! हमारी टीम इस विज्ञापन की जांच करेगी।"
          : "Shukriya! Hamari team is ad ki janch karegi."
      );
    } catch {
      Alert.alert(
        language === "hi" ? "त्रुटि" : "Error",
        language === "hi"
          ? "रिपोर्ट भेजने में दिक्कत आई, कृपया पुनः प्रयास करें।"
          : "Report bhejne mein dikkat aayi, kripya dobara try karein."
      );
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleSubmitSellerRating = async () => {
    if (submittingRating) return;
    setSubmittingRating(true);
    try {
      const cleanPhone = (activeSellerPhone || "unknown").replace(/\D/g, "");
      await supabase.from("seller_ratings").insert([
        {
          seller_phone: cleanPhone || "unknown",
          ad_id: String(ad.id),
          ad_title: ad.title,
          rated_by_user_id: user?.id ? Number(user.id) : null,
          rating: selectedRating,
          review: ratingReviewInput.trim() || null,
        },
      ]);

      setSellerAvgRating(selectedRating.toFixed(1));
      setRatingReviewInput("");
      setRatingModalVisible(false);

      Alert.alert(
        language === "hi" ? "रेटिंग सेव हो गई" : "Rating Submitted",
        language === "hi"
          ? `आपने विक्रेता को ${selectedRating} स्टार रेटिंग दी है।`
          : `Aapne seller ko ${selectedRating} star rating di hai.`
      );
    } catch {
      Alert.alert("Error", "Rating save nahi ho saki.");
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleShareOnWhatsApp = async () => {
    const shareMsg =
      language === "hi"
        ? `🔥 *${ad.title}*\n💰 कीमत: *${ad.price}*\n📍 शहर: ${ad.city}\n\nScout ऐप पर देखें!`
        : `🔥 *${ad.title}*\n💰 Price: *${ad.price}*\n📍 City: ${ad.city}\n\nCheck it out on Scout App!`;

    const waUrl = `whatsapp://send?text=${encodeURIComponent(shareMsg)}`;
    const canOpen = await Linking.canOpenURL(waUrl).catch(() => false);
    if (canOpen) {
      Linking.openURL(waUrl);
    } else {
      Share.share({ message: shareMsg, title: ad.title }).catch(() => {});
    }
  };

  const goToImage = (index: number) => {
    if (index < 0 || index >= adImages.length) return;
    setActiveImageIndex(index);
    galleryScrollRef.current?.scrollTo({
      x: index * screenWidth,
      animated: true,
    });
  };

  const handleImageScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / screenWidth);
    if (index >= 0 && index < adImages.length) {
      setActiveImageIndex(index);
    }
  };

  const openFullScreenAt = (index: number) => {
    const safeIdx = Math.max(0, Math.min(adImages.length - 1, index));
    setFullScreenIndex(safeIdx);
    setCurrentZoom(1);
    setExternalZoom({ scale: 1, nonce: 0 });
    setIsFullScreenOpen(true);

    setTimeout(() => {
      fullScreenScrollRef.current?.scrollTo({
        x: safeIdx * screenWidth,
        animated: false,
      });
    }, 30);
  };

  const closeFullScreen = () => {
    setIsFullScreenOpen(false);
    setCurrentZoom(1);
    goToImage(fullScreenIndex);
  };

  const goToFullScreenImage = (index: number) => {
    if (index < 0 || index >= adImages.length) return;
    setFullScreenIndex(index);
    setCurrentZoom(1);
    fullScreenScrollRef.current?.scrollTo({
      x: index * screenWidth,
      animated: true,
    });
  };

  const handleFullScreenScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / screenWidth);
    if (index >= 0 && index < adImages.length && index !== fullScreenIndex) {
      setFullScreenIndex(index);
      setCurrentZoom(1);
    }
  };

  const handleZoomIn = () => {
    const next = Math.min(4, Number((currentZoom + 0.75).toFixed(2)));
    setExternalZoom((prev) => ({ scale: next, nonce: prev.nonce + 1 }));
  };

  const handleZoomOut = () => {
    const next = Math.max(1, Number((currentZoom - 0.75).toFixed(2)));
    setExternalZoom((prev) => ({ scale: next, nonce: prev.nonce + 1 }));
  };

  const handleZoomReset = () => {
    setExternalZoom((prev) => ({ scale: 1, nonce: prev.nonce + 1 }));
  };

  const handleToggleWishlist = async () => {
    toggleWishlistId(ad.id);
    const nextLiked = isWishlisted(ad.id);
    setLiked(nextLiked);

    const optimisticLikes = Math.max(
      0,
      likesCount + (nextLiked ? 1 : -1)
    );
    setLikesCount(optimisticLikes);

    try {
      const { data: rpcLikes, error: rpcError } = await supabase.rpc(
        "toggle_ad_like",
        {
          p_ad_id: String(ad.id),
          p_delta: nextLiked ? 1 : -1,
        }
      );

      if (!rpcError && typeof rpcLikes === "number") {
        setLikesCount(rpcLikes);
      } else {
        await supabase
          .from("ads")
          .update({ likes_count: optimisticLikes })
          .eq("id", String(ad.id));
      }
    } catch {
      // Keep optimistic UI count
    }
  };

  const handleShareAd = async () => {
    try {
      await Share.share({
        message: `${ad.title} - ${ad.price} (${ad.city})\nScout App par dekhein!`,
        title: ad.title,
      });
    } catch {
      // Share dismissed
    }
  };

  const handleToggleFollow = async () => {
    const nextFollow = !isFollowing;
    const delta = nextFollow ? 1 : -1;
    const nextCount = Math.max(0, sellerFollowers + delta);

    setIsFollowing(nextFollow);
    setSellerFollowers(nextCount);

    const cleanPhone = (activeSellerPhone || "").replace(/\D/g, "");
    if (!cleanPhone) return;

    try {
      if (user?.id) {
        if (nextFollow) {
          await supabase.from("user_follows").upsert(
            [{ follower_id: user.id, following_phone: cleanPhone }],
            { onConflict: "follower_id,following_phone" }
          );
        } else {
          await supabase
            .from("user_follows")
            .delete()
            .eq("follower_id", user.id)
            .eq("following_phone", cleanPhone);
        }
      }

      const { data: sellerRow } = await supabase
        .from("users")
        .select("followers_count")
        .eq("phone", cleanPhone)
        .maybeSingle();

      if (sellerRow) {
        const dbNext = Math.max(
          0,
          Number(sellerRow.followers_count || 0) + delta
        );
        setSellerFollowers(dbNext);
        await supabase
          .from("users")
          .update({ followers_count: dbNext })
          .eq("phone", cleanPhone);
      }
    } catch {
      // Keep optimistic UI count
    }
  };

  const handleChatSeller = () => {
    if (isSold) return;
    const thread = startOrOpenChatForAd({
      ...ad,
      sellerName: resolvedSellerName,
    });
    router.push({
      pathname: "/chat/[id]",
      params: { id: thread.id },
    });
  };

  const handleContactSeller = () => {
    if (isSold) return;
    if (!activeSellerPhone) {
      Alert.alert(
        language === "hi" ? "नंबर उपलब्ध नहीं है" : "Number Unavailable",
        language === "hi"
          ? "विक्रेता ने फ़ोन नंबर नहीं जोड़ा है। आप चैट बटन से मैसेज कर सकते हैं।"
          : "Seller ne phone number add nahi kiya hai. Aap Chat button se message kar sakte hain."
      );
      return;
    }

    const phoneUrl = `tel:${activeSellerPhone}`;
    Linking.canOpenURL(phoneUrl)
      .then((supported) => {
        if (supported) {
          Linking.openURL(phoneUrl);
        } else {
          Alert.alert("Seller Contact", `Phone Number: ${activeSellerPhone}`);
        }
      })
      .catch(() => {
        Alert.alert("Seller Contact", `Phone Number: ${activeSellerPhone}`);
      });
  };

  const fullScreenViewerHeight = Math.max(
    300,
    screenHeight - insets.top - insets.bottom - 165
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        contentContainerStyle={{
          paddingBottom: insets.bottom + 96,
        }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Swipeable Hero Product Images */}
        <View style={styles.heroWrapper}>
          <ScrollView
            ref={galleryScrollRef}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            bounces={false}
            onMomentumScrollEnd={handleImageScroll}
            onScrollEndDrag={handleImageScroll}
          >
            {adImages.map((imgUri, idx) => (
              <TouchableOpacity
                key={`hero-${idx}`}
                activeOpacity={0.95}
                onPress={() => openFullScreenAt(idx)}
              >
                <Image
                  source={{ uri: imgUri }}
                  style={[
                    styles.heroImage,
                    { width: screenWidth, backgroundColor: colors.iconBg },
                  ]}
                  resizeMode="cover"
                />
              </TouchableOpacity>
            ))}
          </ScrollView>

          {isSold ? (
            <View style={styles.heroSoldBanner}>
              <MaterialCommunityIcons
                name="check-decagram"
                size={15}
                color="#FFFFFF"
              />
              <Text style={styles.heroSoldBannerText}>{t.soldBadge}</Text>
            </View>
          ) : (
            freshListing && (
              <View style={styles.heroJustListedBanner}>
                <Text style={styles.heroJustListedText}>
                  {t.justListedBadge}
                </Text>
              </View>
            )
          )}

          {adImages.length > 1 && activeImageIndex > 0 && (
            <TouchableOpacity
              style={[styles.navArrowBtn, { left: 12 }]}
              activeOpacity={0.8}
              onPress={() => goToImage(activeImageIndex - 1)}
            >
              <MaterialCommunityIcons
                name="chevron-left"
                size={24}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          )}

          {adImages.length > 1 && activeImageIndex < adImages.length - 1 && (
            <TouchableOpacity
              style={[styles.navArrowBtn, { right: 12 }]}
              activeOpacity={0.8}
              onPress={() => goToImage(activeImageIndex + 1)}
            >
              <MaterialCommunityIcons
                name="chevron-right"
                size={24}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          )}

          <View style={styles.categoryPill}>
            <MaterialCommunityIcons
              name="tag-outline"
              size={13}
              color="#FFFFFF"
            />
            <Text style={styles.categoryPillText}>
              {getCategoryLabel(ad.category)}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.photoCountPill}
            activeOpacity={0.85}
            onPress={() => openFullScreenAt(activeImageIndex)}
          >
            <MaterialCommunityIcons
              name="magnify-plus-outline"
              size={15}
              color="#FFFFFF"
            />
            <Text style={styles.photoCountText}>
              {adImages.length > 1
                ? `${activeImageIndex + 1} / ${adImages.length}`
                : language === "hi"
                ? "फुल व्यू"
                : "Full View"}
            </Text>
          </TouchableOpacity>

          {adImages.length > 1 && (
            <View style={styles.dotsRow}>
              {adImages.map((_, idx) => {
                const isActive = idx === activeImageIndex;
                return (
                  <View
                    key={`dot-${idx}`}
                    style={[
                      styles.dot,
                      isActive ? styles.dotActive : styles.dotInactive,
                    ]}
                  />
                );
              })}
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.shareFab,
              {
                backgroundColor: isDark
                  ? "rgba(24, 27, 32, 0.9)"
                  : "rgba(255, 255, 255, 0.95)",
              },
            ]}
            activeOpacity={0.85}
            onPress={handleShareAd}
          >
            <MaterialCommunityIcons
              name="share-variant-outline"
              size={20}
              color={colors.text}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.wishlistFab,
              {
                backgroundColor: isDark
                  ? "rgba(24, 27, 32, 0.9)"
                  : "rgba(255, 255, 255, 0.95)",
              },
            ]}
            activeOpacity={0.85}
            onPress={handleToggleWishlist}
          >
            <MaterialCommunityIcons
              name={liked ? "heart" : "heart-outline"}
              size={22}
              color={liked ? "#DC2626" : colors.text}
            />
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.curvedSheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Clickable Thumbnails for All Uploaded Photos */}
          {adImages.length > 1 && (
            <View style={styles.thumbStripContainer}>
              <Text style={[styles.thumbStripLabel, { color: colors.subText }]}>
                {language === "hi" ? "फ़ोटो" : "Photos"} ({adImages.length}) —{" "}
                {t.photosZoomHint}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.thumbStripRow}
              >
                {adImages.map((thumbUri, idx) => {
                  const selected = idx === activeImageIndex;
                  return (
                    <TouchableOpacity
                      key={`thumb-${idx}`}
                      activeOpacity={0.85}
                      onPress={() => {
                        goToImage(idx);
                        openFullScreenAt(idx);
                      }}
                      style={[
                        styles.thumbItem,
                        {
                          borderColor: selected ? BRAND_ORANGE : colors.border,
                          borderWidth: selected ? 2.5 : 1,
                        },
                      ]}
                    >
                      <Image
                        source={{ uri: thumbUri }}
                        style={styles.thumbItemImg}
                      />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          <View style={styles.priceRow}>
            <Text
              style={[
                styles.price,
                { color: isSold ? colors.subText : colors.tealText },
              ]}
            >
              {ad.price}
            </Text>

            {isSold ? (
              <View style={styles.soldStatusPill}>
                <MaterialCommunityIcons
                  name="check-circle"
                  size={14}
                  color="#B91C1C"
                />
                <Text style={styles.soldStatusText}>{t.itemSoldPill}</Text>
              </View>
            ) : isMyAd ? (
              <View
                style={[
                  styles.myAdBadge,
                  {
                    backgroundColor: colors.softTealBg,
                    borderColor: colors.softTealBorder,
                  },
                ]}
              >
                <Text
                  style={[styles.myAdBadgeText, { color: colors.tealText }]}
                >
                  {t.yourAdPill}
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.verifiedBadge,
                  {
                    backgroundColor: colors.softTealBg,
                    borderColor: colors.softTealBorder,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="shield-check-outline"
                  size={14}
                  color={colors.tealText}
                />
                <Text
                  style={[styles.verifiedText, { color: colors.tealText }]}
                >
                  {t.localDealPill}
                </Text>
              </View>
            )}
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{ad.title}</Text>

          <View style={styles.metaRow}>
            <MaterialCommunityIcons
              name="map-marker"
              size={15}
              color={BRAND_ORANGE}
            />
            <Text style={[styles.meta, { color: colors.subText }]}>
              {ad.city} • {getCategoryLabel(ad.category)}
            </Text>
          </View>

          {/* Publish Date & Time + Just Listed Row */}
          <View style={styles.dateTimeRow}>
            {freshListing && !isSold && (
              <View style={styles.justListedChip}>
                <Text style={styles.justListedChipText}>
                  {t.justListedBadge}
                </Text>
              </View>
            )}
            <View style={styles.clockRow}>
              <MaterialCommunityIcons
                name="clock-outline"
                size={14}
                color={colors.subText}
              />
              <Text style={[styles.dateTimeText, { color: colors.subText }]}>
                {t.postedLabel} {formatPublishDateTime(publishedAt, language)}
              </Text>
            </View>
          </View>

          {/* Real-Time Live Views & Likes Engagement Bar */}
          <View
            style={[
              styles.engagementBar,
              {
                backgroundColor: isDark ? colors.inputBg : "#FFF8F4",
                borderColor: isDark ? colors.border : colors.softTealBorder,
              },
            ]}
          >
            <View style={styles.engagementItem}>
              <View style={styles.livePulseDot} />
              <MaterialCommunityIcons
                name="eye-outline"
                size={18}
                color={BRAND_ORANGE}
              />
              <Text style={[styles.engagementCount, { color: colors.text }]}>
                {viewsCount}
              </Text>
              <Text style={[styles.engagementLabel, { color: colors.subText }]}>
                {viewsCount === 1 ? t.viewWord : t.viewsWord}
              </Text>
            </View>

            <View
              style={[
                styles.engagementDivider,
                { backgroundColor: colors.border },
              ]}
            />

            <TouchableOpacity
              style={styles.engagementItem}
              activeOpacity={0.75}
              onPress={handleToggleWishlist}
            >
              <MaterialCommunityIcons
                name={liked ? "heart" : "heart-outline"}
                size={18}
                color={liked ? "#DC2626" : BRAND_ORANGE}
              />
              <Text
                style={[
                  styles.engagementCount,
                  { color: liked ? "#DC2626" : colors.text },
                ]}
              >
                {likesCount}
              </Text>
              <Text
                style={[
                  styles.engagementLabel,
                  { color: liked ? "#DC2626" : colors.subText },
                ]}
              >
                {likesCount === 1 ? t.likeWord : t.likesWord}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Direct WhatsApp Share Button */}
          <TouchableOpacity
            style={styles.whatsappShareBtn}
            activeOpacity={0.85}
            onPress={handleShareOnWhatsApp}
          >
            <MaterialCommunityIcons
              name="whatsapp"
              size={20}
              color="#FFFFFF"
            />
            <Text style={styles.whatsappShareText}>{t.whatsappShare}</Text>
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          <View style={styles.sectionHeaderRow}>
            <MaterialCommunityIcons
              name="text-box-outline"
              size={18}
              color={BRAND_ORANGE}
            />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t.descriptionHeading}
            </Text>
          </View>
          <Text style={[styles.description, { color: colors.bodyText }]}>
            {ad.description}
          </Text>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          <View style={styles.sectionHeaderRow}>
            <MaterialCommunityIcons
              name="storefront-outline"
              size={18}
              color={BRAND_ORANGE}
            />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t.sellerInfoHeading}
            </Text>
          </View>

          <View
            style={[
              styles.sellerCard,
              {
                backgroundColor: isDark ? colors.inputBg : "#FFF9F5",
                borderColor: isDark ? colors.border : colors.softTealBorder,
              },
            ]}
          >
            <View style={styles.sellerLeft}>
              <View style={styles.sellerAvatar}>
                <MaterialCommunityIcons
                  name="account"
                  size={26}
                  color="#FFFFFF"
                />
              </View>

              <View style={{ flex: 1 }}>
                <View style={styles.sellerTitleLine}>
                  <Text
                    style={[styles.sellerName, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {sellerDisplayName}
                  </Text>
                  <View style={styles.ratingBadgePill}>
                    <MaterialCommunityIcons
                      name="star"
                      size={12}
                      color="#F59E0B"
                    />
                    <Text style={styles.ratingBadgeText}>
                      {sellerAvgRating}
                    </Text>
                  </View>
                </View>

                {isVerifiedSeller && (
                  <View style={styles.verifiedSellerRow}>
                    <MaterialCommunityIcons
                      name="check-decagram"
                      size={14}
                      color="#16A34A"
                    />
                    <Text style={styles.verifiedSellerText}>
                      {t.verifiedSellerBadge}
                    </Text>
                  </View>
                )}

                <Text style={[styles.sellerSub, { color: colors.subText }]}>
                  {t.memberSince} Nov 2026 • {sellerFollowers} {t.followers}
                </Text>

                {!isSold && (
                  <View style={styles.phoneContactRow}>
                    {activeSellerPhone.length > 0 && (
                      <TouchableOpacity
                        style={styles.phonePill}
                        activeOpacity={0.8}
                        onPress={handleContactSeller}
                      >
                        <MaterialCommunityIcons
                          name="phone"
                          size={14}
                          color={BRAND_ORANGE}
                        />
                        <Text
                          style={[styles.phoneText, { color: colors.bodyText }]}
                        >
                          {activeSellerPhone}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {!isMyAd && (
                      <TouchableOpacity
                        style={[
                          styles.inlineChatPill,
                          {
                            backgroundColor: colors.softTealBg,
                            borderColor: BRAND_ORANGE,
                          },
                        ]}
                        activeOpacity={0.85}
                        onPress={openMakeOfferModal}
                      >
                        <MaterialCommunityIcons
                          name="tag-heart-outline"
                          size={14}
                          color={colors.tealText}
                        />
                        <Text
                          style={[
                            styles.inlineChatPillText,
                            { color: colors.tealText },
                          ]}
                        >
                          {language === "hi" ? "ऑफ़र दें" : "Make Offer"}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            </View>

            {isSold ? (
              <View style={styles.soldSellerNote}>
                <Text style={styles.soldSellerNoteText}>
                  {t.soldSellerNote}
                </Text>
              </View>
            ) : (
              <View style={styles.sellerActionsRow}>
                {!isMyAd ? (
                  <>
                    <TouchableOpacity
                      style={styles.sellerChatBtn}
                      activeOpacity={0.85}
                      onPress={handleChatSeller}
                    >
                      <MaterialCommunityIcons
                        name="chat-outline"
                        size={17}
                        color="#FFFFFF"
                      />
                      <Text style={styles.sellerChatBtnText}>
                        {t.chatWithSeller}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.followBtn,
                        {
                          backgroundColor: isFollowing
                            ? colors.card
                            : colors.softTealBg,
                          borderColor: BRAND_ORANGE,
                        },
                      ]}
                      activeOpacity={0.85}
                      onPress={handleToggleFollow}
                    >
                      <MaterialCommunityIcons
                        name={
                          isFollowing
                            ? "account-check-outline"
                            : "account-plus-outline"
                        }
                        size={17}
                        color={colors.tealText}
                      />
                      <Text
                        style={[
                          styles.followBtnText,
                          { color: colors.tealText },
                        ]}
                      >
                        {isFollowing ? t.followingBtn : t.followBtn}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity
                    style={styles.sellerChatBtn}
                    activeOpacity={0.85}
                    onPress={() => router.push("/my-ads")}
                  >
                    <MaterialCommunityIcons
                      name="tag-edit-outline"
                      size={17}
                      color="#FFFFFF"
                    />
                    <Text style={styles.sellerChatBtnText}>
                      {t.editInMyAds}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {!isMyAd && (
              <TouchableOpacity
                style={[
                  styles.rateSellerBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => setRatingModalVisible(true)}
              >
                <MaterialCommunityIcons
                  name="star-outline"
                  size={16}
                  color="#F59E0B"
                />
                <Text style={[styles.rateSellerBtnText, { color: colors.text }]}>
                  {t.rateSellerTitle}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Step 4: Report Ad Safety Strip */}
          {!isMyAd && (
            <TouchableOpacity
              style={[
                styles.reportAdStrip,
                {
                  backgroundColor: isDark ? colors.inputBg : "#FEF2F2",
                  borderColor: hasReported ? colors.border : "#FECACA",
                },
              ]}
              activeOpacity={0.8}
              disabled={hasReported}
              onPress={() => setReportModalVisible(true)}
            >
              <MaterialCommunityIcons
                name={hasReported ? "check-circle-outline" : "flag-outline"}
                size={16}
                color={hasReported ? colors.subText : "#DC2626"}
              />
              <Text
                style={[
                  styles.reportAdText,
                  { color: hasReported ? colors.subText : "#DC2626" },
                ]}
              >
                {hasReported
                  ? language === "hi"
                    ? "इस विज्ञापन की रिपोर्ट दर्ज की जा चुकी है"
                    : "Ad Reported — Under Review"
                  : language === "hi"
                  ? "इस विज्ञापन की रिपोर्ट करें (Report Ad)"
                  : "Report this Ad"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      {/* ===================================================================== */}
      {/* SELLER RATING MODAL                                                   */}
      {/* ===================================================================== */}
      <Modal
        visible={ratingModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRatingModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.offerBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={[
              styles.offerCard,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom + 14, 22),
              },
            ]}
          >
            <View style={styles.offerHeaderRow}>
              <Text style={[styles.offerTitle, { color: colors.text }]}>
                {t.rateSellerTitle}
              </Text>
              <TouchableOpacity onPress={() => setRatingModalVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={22}
                  color={colors.subText}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.starsPickerRow}>
              {[1, 2, 3, 4, 5].map((starNum) => (
                <TouchableOpacity
                  key={starNum}
                  onPress={() => setSelectedRating(starNum)}
                  style={styles.starTouchBtn}
                >
                  <MaterialCommunityIcons
                    name={starNum <= selectedRating ? "star" : "star-outline"}
                    size={36}
                    color="#F59E0B"
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[
                styles.offerNoteInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={ratingReviewInput}
              onChangeText={setRatingReviewInput}
              placeholder={
                language === "hi"
                  ? "विक्रेता के साथ अनुभव लिखें (वैकल्पिक)..."
                  : "Write a short review (optional)..."
              }
              placeholderTextColor={colors.subText}
            />

            <TouchableOpacity
              style={[
                styles.sendOfferBtn,
                submittingRating && { opacity: 0.7 },
              ]}
              disabled={submittingRating}
              onPress={handleSubmitSellerRating}
            >
              {submittingRating ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.sendOfferBtnText}>{t.submitRating}</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ===================================================================== */}
      {/* STEP 4: REPORT AD MODAL                                               */}
      {/* ===================================================================== */}
      <Modal
        visible={reportModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.offerBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={[
              styles.offerCard,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom + 14, 22),
              },
            ]}
          >
            <View style={styles.offerHeaderRow}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <View style={styles.reportIconCircle}>
                  <MaterialCommunityIcons
                    name="flag"
                    size={19}
                    color="#FFFFFF"
                  />
                </View>
                <Text style={[styles.offerTitle, { color: colors.text }]}>
                  {language === "hi" ? "विज्ञापन की रिपोर्ट करें" : "Report Ad"}
                </Text>
              </View>

              <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={22}
                  color={colors.subText}
                />
              </TouchableOpacity>
            </View>

            <Text
              style={[styles.offerSectionLabel, { color: colors.subText }]}
            >
              {language === "hi"
                ? "रिपोर्ट करने का कारण चुनें:"
                : "SELECT A REASON:"}
            </Text>

            <View style={{ gap: 8, marginBottom: 14 }}>
              {REPORT_REASONS.map((item) => {
                const active = selectedReportReason === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.reportReasonRow,
                      {
                        backgroundColor: active
                          ? isDark
                            ? "#2A1215"
                            : "#FEF2F2"
                          : colors.inputBg,
                        borderColor: active ? "#DC2626" : colors.border,
                      },
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setSelectedReportReason(item.id)}
                  >
                    <MaterialCommunityIcons
                      name={active ? "radiobox-marked" : "radiobox-blank"}
                      size={19}
                      color={active ? "#DC2626" : colors.subText}
                    />
                    <Text
                      style={[
                        styles.reportReasonText,
                        { color: active ? "#DC2626" : colors.text },
                      ]}
                    >
                      {language === "hi" ? item.labelHi : item.labelEn}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.offerInputLabel, { color: colors.bodyText }]}>
              {language === "hi"
                ? "अतिरिक्त जानकारी (वैकल्पिक)"
                : "Additional Details (Optional)"}
            </Text>
            <TextInput
              style={[
                styles.offerNoteInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={reportDetailsInput}
              onChangeText={setReportDetailsInput}
              placeholder={
                language === "hi"
                  ? "समस्या के बारे में संक्षेप में लिखें..."
                  : "Briefly describe the issue..."
              }
              placeholderTextColor={colors.subText}
            />

            <TouchableOpacity
              style={[
                styles.reportSubmitBtn,
                submittingReport && { opacity: 0.7 },
              ]}
              activeOpacity={0.85}
              disabled={submittingReport}
              onPress={handleSubmitReport}
            >
              {submittingReport ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <MaterialCommunityIcons
                    name="shield-alert-outline"
                    size={19}
                    color="#FFFFFF"
                  />
                  <Text style={styles.sendOfferBtnText}>
                    {language === "hi" ? "रिपोर्ट सबमिट करें" : "Submit Report"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ===================================================================== */}
      {/* MAKE AN OFFER MODAL                                                   */}
      {/* ===================================================================== */}
      <Modal
        visible={offerModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setOfferModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.offerBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={[
              styles.offerCard,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom + 14, 22),
              },
            ]}
          >
            <View style={styles.offerHeaderRow}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={styles.offerIconCircle}>
                  <MaterialCommunityIcons
                    name="handshake-outline"
                    size={20}
                    color="#FFFFFF"
                  />
                </View>
                <Text style={[styles.offerTitle, { color: colors.text }]}>
                  {language === "hi" ? "अपना ऑफ़र भेजें" : "Make an Offer"}
                </Text>
              </View>

              <TouchableOpacity onPress={() => setOfferModalVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={22}
                  color={colors.subText}
                />
              </TouchableOpacity>
            </View>

            {/* Ad Summary Strip */}
            <View
              style={[
                styles.offerAdBox,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                },
              ]}
            >
              {adImages[0] && (
                <Image
                  source={{ uri: adImages[0] }}
                  style={styles.offerAdThumb}
                />
              )}
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.offerAdTitle, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {ad.title}
                </Text>
                <Text style={styles.offerAskingText}>
                  {language === "hi" ? "विक्रेता की कीमत:" : "Asking Price:"}{" "}
                  {ad.price}
                </Text>
              </View>
            </View>

            {/* Quick Discount Offer Chips */}
            {quickOfferPrices.length > 0 && (
              <>
                <Text
                  style={[styles.offerSectionLabel, { color: colors.subText }]}
                >
                  {language === "hi"
                    ? "तेज़ ऑफ़र चुनें (एक टैप में):"
                    : "QUICK OFFER SUGGESTIONS:"}
                </Text>
                <View style={styles.quickOfferRow}>
                  {quickOfferPrices.map((val) => {
                    const isSelected =
                      offerPriceInput.replace(/[^0-9]/g, "") === String(val);
                    return (
                      <TouchableOpacity
                        key={val}
                        style={[
                          styles.quickOfferChip,
                          {
                            backgroundColor: isSelected
                              ? BRAND_ORANGE
                              : colors.softTealBg,
                            borderColor: isSelected
                              ? BRAND_ORANGE
                              : colors.softTealBorder,
                          },
                        ]}
                        onPress={() => setOfferPriceInput(String(val))}
                      >
                        <Text
                          style={[
                            styles.quickOfferText,
                            {
                              color: isSelected
                                ? "#FFFFFF"
                                : colors.tealText,
                            },
                          ]}
                        >
                          ₹{val.toLocaleString("en-IN")}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {/* Custom Offer Amount Input */}
            <Text style={[styles.offerInputLabel, { color: colors.bodyText }]}>
              {language === "hi" ? "आपकी ऑफ़र कीमत (₹) *" : "Your Offer Price (₹) *"}
            </Text>
            <View
              style={[
                styles.offerPriceInputWrap,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: BRAND_ORANGE,
                },
              ]}
            >
              <Text style={styles.rupeePrefix}>₹</Text>
              <TextInput
                style={[styles.offerPriceInput, { color: colors.text }]}
                value={offerPriceInput}
                onChangeText={setOfferPriceInput}
                keyboardType="numeric"
                placeholder="e.g. 16500"
                placeholderTextColor={colors.subText}
              />
            </View>

            {/* Optional Note */}
            <Text style={[styles.offerInputLabel, { color: colors.bodyText }]}>
              {language === "hi"
                ? "छोटा संदेश (वैकल्पिक)"
                : "Short Note (Optional)"}
            </Text>
            <TextInput
              style={[
                styles.offerNoteInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={offerNoteInput}
              onChangeText={setOfferNoteInput}
              placeholder={
                language === "hi"
                  ? "जैसे: आज ही कैश पेमेंट कर सकता हूँ"
                  : "e.g. Ready to buy today with cash"
              }
              placeholderTextColor={colors.subText}
            />

            <TouchableOpacity
              style={styles.sendOfferBtn}
              activeOpacity={0.85}
              onPress={handleSubmitOffer}
            >
              <MaterialCommunityIcons name="send" size={18} color="#FFFFFF" />
              <Text style={styles.sendOfferBtnText}>
                {language === "hi"
                  ? "चैट में ऑफ़र भेजें"
                  : "Send Offer in Chat"}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ===================================================================== */}
      {/* FULL-SCREEN SWIPEABLE + ZOOM IN / ZOOM OUT PHOTO VIEWER MODAL         */}
      {/* ===================================================================== */}
      <Modal
        visible={isFullScreenOpen}
        transparent={false}
        animationType="fade"
        onRequestClose={closeFullScreen}
      >
        <View style={styles.fsRoot}>
          <StatusBar barStyle="light-content" />

          <View
            style={[
              styles.fsTopBar,
              { paddingTop: Math.max(insets.top + 8, 18) },
            ]}
          >
            <TouchableOpacity
              style={styles.fsIconBtn}
              activeOpacity={0.8}
              onPress={closeFullScreen}
            >
              <MaterialCommunityIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.fsCounterBadge}>
              <Text style={styles.fsCounterText}>
                {fullScreenIndex + 1} / {adImages.length}
              </Text>
            </View>

            {currentZoom > 1.05 ? (
              <TouchableOpacity
                style={styles.fsResetPill}
                activeOpacity={0.8}
                onPress={handleZoomReset}
              >
                <MaterialCommunityIcons
                  name="fit-to-screen-outline"
                  size={16}
                  color="#FFFFFF"
                />
                <Text style={styles.fsResetText}>
                  {language === "hi" ? "रीसेट" : "Reset"}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 42 }} />
            )}
          </View>

          <View style={styles.fsGalleryArea}>
            <ScrollView
              ref={fullScreenScrollRef}
              horizontal
              pagingEnabled
              scrollEnabled={currentZoom <= 1.02}
              showsHorizontalScrollIndicator={false}
              bounces={false}
              onMomentumScrollEnd={handleFullScreenScroll}
              onScrollEndDrag={handleFullScreenScroll}
            >
              {adImages.map((imgUri, idx) => (
                <ZoomablePhoto
                  key={`fs-photo-${idx}`}
                  uri={imgUri}
                  width={screenWidth}
                  height={fullScreenViewerHeight}
                  isActive={idx === fullScreenIndex}
                  externalZoom={externalZoom}
                  onScaleChange={(s) => {
                    if (idx === fullScreenIndex) {
                      setCurrentZoom(s);
                    }
                  }}
                />
              ))}
            </ScrollView>

            {currentZoom <= 1.02 &&
              adImages.length > 1 &&
              fullScreenIndex > 0 && (
                <TouchableOpacity
                  style={[styles.fsArrowBtn, { left: 12 }]}
                  activeOpacity={0.8}
                  onPress={() => goToFullScreenImage(fullScreenIndex - 1)}
                >
                  <MaterialCommunityIcons
                    name="chevron-left"
                    size={28}
                    color="#FFFFFF"
                  />
                </TouchableOpacity>
              )}

            {currentZoom <= 1.02 &&
              adImages.length > 1 &&
              fullScreenIndex < adImages.length - 1 && (
                <TouchableOpacity
                  style={[styles.fsArrowBtn, { right: 12 }]}
                  activeOpacity={0.8}
                  onPress={() => goToFullScreenImage(fullScreenIndex + 1)}
                >
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={28}
                    color="#FFFFFF"
                  />
                </TouchableOpacity>
              )}
          </View>

          <View
            style={[
              styles.fsBottomBar,
              { paddingBottom: Math.max(insets.bottom + 10, 18) },
            ]}
          >
            <View style={styles.fsZoomBar}>
              <TouchableOpacity
                style={[
                  styles.fsZoomBtn,
                  currentZoom <= 1 && { opacity: 0.45 },
                ]}
                disabled={currentZoom <= 1}
                onPress={handleZoomOut}
              >
                <MaterialCommunityIcons
                  name="magnify-minus-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.fsZoomBtnText}>
                  {language === "hi" ? "ज़ूम आउट" : "Zoom Out"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.fsZoomLevelPill}
                onPress={handleZoomReset}
              >
                <Text style={styles.fsZoomLevelText}>
                  {currentZoom.toFixed(1)}x
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.fsZoomBtn,
                  currentZoom >= 4 && { opacity: 0.45 },
                ]}
                disabled={currentZoom >= 4}
                onPress={handleZoomIn}
              >
                <MaterialCommunityIcons
                  name="magnify-plus-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.fsZoomBtnText}>
                  {language === "hi" ? "ज़ूम इन" : "Zoom In"}
                </Text>
              </TouchableOpacity>
            </View>

            {adImages.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.fsThumbRow}
              >
                {adImages.map((thumbUri, idx) => {
                  const selected = idx === fullScreenIndex;
                  return (
                    <TouchableOpacity
                      key={`fs-thumb-${idx}`}
                      activeOpacity={0.85}
                      onPress={() => goToFullScreenImage(idx)}
                      style={[
                        styles.fsThumbItem,
                        {
                          borderColor: selected
                            ? BRAND_ORANGE
                            : "rgba(255,255,255,0.28)",
                          borderWidth: selected ? 2.5 : 1,
                        },
                      ]}
                    >
                      <Image
                        source={{ uri: thumbUri }}
                        style={styles.fsThumbImg}
                      />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Bottom Sticky Action Bar: Chat + Make Offer + Call */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {isSold ? (
          <View
            style={[
              styles.soldBottomBanner,
              {
                backgroundColor: colors.logoutBg,
                borderColor: colors.logoutBorder,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="lock-outline"
              size={18}
              color="#DC2626"
            />
            <Text style={styles.soldBottomText}>{t.soldBottomBanner}</Text>
          </View>
        ) : isMyAd ? (
          <TouchableOpacity
            style={styles.callActionBtn}
            activeOpacity={0.85}
            onPress={() => router.push("/my-ads")}
          >
            <MaterialCommunityIcons
              name="tag-multiple-outline"
              size={19}
              color="#FFFFFF"
            />
            <Text style={styles.callActionText}>{t.manageMyAd}</Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity
              style={[
                styles.chatActionBtn,
                {
                  backgroundColor: colors.softTealBg,
                  borderColor: BRAND_ORANGE,
                },
              ]}
              activeOpacity={0.85}
              onPress={handleChatSeller}
            >
              <MaterialCommunityIcons
                name="chat-processing-outline"
                size={19}
                color={colors.tealText}
              />
              <Text
                style={[styles.chatActionText, { color: colors.tealText }]}
                numberOfLines={1}
              >
                {t.chatBtn}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.offerActionBtn,
                {
                  backgroundColor: isDark ? "#2A1810" : "#FFF4ED",
                  borderColor: BRAND_ORANGE,
                },
              ]}
              activeOpacity={0.85}
              onPress={openMakeOfferModal}
            >
              <MaterialCommunityIcons
                name="handshake-outline"
                size={19}
                color={BRAND_ORANGE}
              />
              <Text
                style={[styles.chatActionText, { color: BRAND_ORANGE }]}
                numberOfLines={1}
              >
                {language === "hi" ? "ऑफ़र" : "Offer"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.callActionBtn}
              activeOpacity={0.85}
              onPress={handleContactSeller}
            >
              <MaterialCommunityIcons name="phone" size={18} color="#FFFFFF" />
              <Text style={styles.callActionText} numberOfLines={1}>
                {language === "hi" ? "कॉल" : "Call"}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  notFound: { fontSize: 16, fontWeight: "600" },
  backFallbackBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
  },
  backFallbackText: { color: "#FFFFFF", fontWeight: "700" },
  heroWrapper: {
    position: "relative",
    width: "100%",
    height: 300,
  },
  heroImage: {
    height: 300,
  },
  heroSoldBanner: {
    position: "absolute",
    top: 14,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#DC2626",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    elevation: 4,
  },
  heroSoldBannerText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  heroJustListedBanner: {
    position: "absolute",
    top: 14,
    left: 16,
    backgroundColor: "#16A34A",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 16,
    elevation: 4,
  },
  heroJustListedText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  navArrowBtn: {
    position: "absolute",
    top: "42%",
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(17, 24, 39, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  categoryPill: {
    position: "absolute",
    bottom: 38,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(17, 24, 39, 0.72)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  categoryPillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  photoCountPill: {
    position: "absolute",
    bottom: 38,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(17, 24, 39, 0.78)",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
  },
  photoCountText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  dotsRow: {
    position: "absolute",
    bottom: 34,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  dotActive: {
    width: 18,
    backgroundColor: BRAND_ORANGE,
  },
  dotInactive: {
    width: 7,
    backgroundColor: "rgba(255, 255, 255, 0.75)",
  },
  shareFab: {
    position: "absolute",
    top: 14,
    right: 66,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  wishlistFab: {
    position: "absolute",
    top: 14,
    right: 16,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  curvedSheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -26,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
    borderTopWidth: 1,
  },
  thumbStripContainer: {
    marginBottom: 14,
  },
  thumbStripLabel: {
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 7,
  },
  thumbStripRow: {
    gap: 8,
  },
  thumbItem: {
    width: 58,
    height: 58,
    borderRadius: 12,
    overflow: "hidden",
  },
  thumbItemImg: {
    width: "100%",
    height: "100%",
  },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  price: {
    fontSize: 26,
    fontWeight: "800",
  },
  soldStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
  },
  soldStatusText: {
    color: "#B91C1C",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  myAdBadge: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
  },
  myAdBadgeText: {
    fontSize: 12,
    fontWeight: "800",
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: "700",
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    marginTop: 8,
    lineHeight: 26,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  meta: {
    fontSize: 13,
    fontWeight: "600",
  },
  dateTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  justListedChip: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
  },
  justListedChipText: {
    color: "#15803D",
    fontSize: 11,
    fontWeight: "800",
  },
  clockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  dateTimeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  engagementBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  engagementItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  livePulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#16A34A",
  },
  engagementCount: {
    fontSize: 15,
    fontWeight: "800",
  },
  engagementLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  engagementDivider: {
    width: 1,
    height: 20,
  },
  whatsappShareBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#16A34A",
    paddingVertical: 11,
    borderRadius: 22,
    marginTop: 10,
    elevation: 2,
  },
  whatsappShareText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "800",
  },
  divider: {
    height: 1,
    marginVertical: 16,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
  },
  sellerCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
  },
  sellerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sellerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_ORANGE,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  sellerTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sellerName: {
    fontSize: 16,
    fontWeight: "800",
    flexShrink: 1,
  },
  ratingBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  ratingBadgeText: {
    color: "#92400E",
    fontSize: 11.5,
    fontWeight: "900",
  },
  verifiedSellerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  verifiedSellerText: {
    color: "#15803D",
    fontSize: 12,
    fontWeight: "800",
  },
  sellerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  phoneContactRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  phonePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  phoneText: {
    fontSize: 13,
    fontWeight: "700",
  },
  inlineChatPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 14,
  },
  inlineChatPillText: {
    fontSize: 12,
    fontWeight: "800",
  },
  soldSellerNote: {
    marginTop: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#FEE2E2",
  },
  soldSellerNoteText: {
    color: "#B91C1C",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  sellerActionsRow: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
  },
  sellerChatBtn: {
    flex: 1.4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: BRAND_ORANGE,
    borderWidth: 1.3,
    borderColor: BRAND_ORANGE,
    paddingVertical: 10,
    borderRadius: 24,
  },
  sellerChatBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  followBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1.3,
    paddingVertical: 10,
    borderRadius: 24,
  },
  followBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  rateSellerBtn: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
  },
  rateSellerBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  starsPickerRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginVertical: 12,
  },
  starTouchBtn: {
    padding: 4,
  },

  // Step 4: Report Ad Strip & Modal Styles
  reportAdStrip: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  reportAdText: {
    fontSize: 13,
    fontWeight: "700",
  },
  reportIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  reportReasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  reportReasonText: {
    fontSize: 14,
    fontWeight: "700",
    flex: 1,
  },
  reportSubmitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#DC2626",
    paddingVertical: 14,
    borderRadius: 26,
    elevation: 4,
  },

  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 10,
  },
  soldBottomBanner: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    paddingVertical: 13,
    borderRadius: 26,
  },
  soldBottomText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "800",
  },
  chatActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 1.5,
    paddingVertical: 13,
    borderRadius: 26,
  },
  offerActionBtn: {
    flex: 1.15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 1.5,
    paddingVertical: 13,
    borderRadius: 26,
  },
  chatActionText: {
    fontSize: 14,
    fontWeight: "800",
  },
  callActionBtn: {
    flex: 1.2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: BRAND_ORANGE,
    paddingVertical: 13,
    borderRadius: 26,
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 4,
  },
  callActionText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  // Make an Offer Modal Styles
  offerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.52)",
    justifyContent: "flex-end",
  },
  offerCard: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 18,
    elevation: 12,
  },
  offerHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  offerIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: BRAND_ORANGE,
    alignItems: "center",
    justifyContent: "center",
  },
  offerTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  offerAdBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  offerAdThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#E5E7EB",
  },
  offerAdTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  offerAskingText: {
    fontSize: 12,
    fontWeight: "800",
    color: BRAND_ORANGE,
    marginTop: 2,
  },
  offerSectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  quickOfferRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  quickOfferChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.2,
  },
  quickOfferText: {
    fontSize: 13,
    fontWeight: "800",
  },
  offerInputLabel: {
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
  },
  offerPriceInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 12,
  },
  rupeePrefix: {
    fontSize: 20,
    fontWeight: "800",
    color: BRAND_ORANGE,
    marginRight: 6,
  },
  offerPriceInput: {
    flex: 1,
    fontSize: 19,
    fontWeight: "800",
  },
  offerNoteInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 16,
  },
  sendOfferBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND_ORANGE,
    paddingVertical: 14,
    borderRadius: 26,
    elevation: 4,
  },
  sendOfferBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },

  // Full-Screen Photo Viewer Styles
  fsRoot: {
    flex: 1,
    backgroundColor: "#000000",
    justifyContent: "space-between",
  },
  fsTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 10,
    zIndex: 10,
  },
  fsIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  fsCounterBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
  },
  fsCounterText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  fsResetPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
  },
  fsResetText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  fsGalleryArea: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  fsArrowBtn: {
    position: "absolute",
    top: "45%",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  fsBottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    alignItems: "center",
    gap: 12,
  },
  fsZoomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 26,
  },
  fsZoomBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  fsZoomBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  fsZoomLevelPill: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
  },
  fsZoomLevelText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  fsThumbRow: {
    gap: 8,
    paddingHorizontal: 4,
  },
  fsThumbItem: {
    width: 52,
    height: 52,
    borderRadius: 10,
    overflow: "hidden",
  },
  fsThumbImg: {
    width: "100%",
    height: "100%",
  },
});