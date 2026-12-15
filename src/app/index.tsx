import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomNav from "../components/BottomNav";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import {
  AdItem,
  Category,
  getAds,
  getWishlistIds,
  isWishlisted,
  syncAdsFromServer,
  toggleWishlistId,
} from "../data/adsStore";
import { AppNotification } from "../lib/notificationService";
import { supabase } from "../lib/supabase";

const BRAND_ORANGE = "#E64A00";

type SortOption = "newest" | "price_low" | "price_high";

const BUDGET_FILTERS: { labelEn: string; labelHi: string; max: number | null }[] = [
  { labelEn: "Any Budget", labelHi: "सभी बजट", max: null },
  { labelEn: "Under ₹5,000", labelHi: "₹5,000 तक", max: 5000 },
  { labelEn: "Under ₹25,000", labelHi: "₹25,000 तक", max: 25000 },
  { labelEn: "Under ₹1,00,000", labelHi: "₹1,00,000 तक", max: 100000 },
];

const UI_SIZES = {
  brandLogoSize: 44,
  brandTitleSize: 22,
  locationTextSize: 13,
  searchBoxHeight: 36,
  searchInputSize: 14,
  actionBtnWidth: 44,
  catCardWidth: 66,
  catCircleSize: 44,
  catCircleRadius: 14,
  catIconSize: 48,
  catLabelSize: 11,
  adImageHeight: 130,
  adPriceSize: 16,
  adTitleSize: 13,
  adCitySize: 11,
  heartBadgeSize: 32,
  explorerSidebarWidth: 102,
};

const CATEGORY_ITEMS: { name: Category; image: any }[] = [
  { name: "Cars", image: require("../../assets/icons/3D/cars.png") },
  {
    name: "Properties",
    image: require("../../assets/icons/3D/properties.png"),
  },
  { name: "Mobiles", image: require("../../assets/icons/3D/mobiles.png") },
  { name: "Jobs", image: require("../../assets/icons/3D/jobs.png") },
  { name: "Fashion", image: require("../../assets/icons/3D/fashion.png") },
  { name: "Books", image: require("../../assets/icons/3D/books.png") },
  {
    name: "Sports & Hobbies",
    image: require("../../assets/icons/3D/sports.png"),
  },
  { name: "Bikes", image: require("../../assets/icons/3D/bikes.png") },
  {
    name: "Electronics & Appliances",
    image: require("../../assets/icons/3D/electronics.png"),
  },
  { name: "Furniture", image: require("../../assets/icons/3D/furniture.png") },
  { name: "Service", image: require("../../assets/icons/3D/service.png") },
];

const CATEGORY_SUB_SECTIONS: Record<
  Category,
  {
    sectionTitle: string;
    items: { code: string; label: string; filterTerm: string }[];
  }[]
> = {
  Cars: [
    {
      sectionTitle: "Cars By Budget",
      items: [
        { code: "<3L", label: "Below 3 Lac", filterTerm: "Car" },
        { code: "3L-6L", label: "3 Lac - 6 Lac", filterTerm: "Car" },
        { code: "6L-10L", label: "6 Lac - 10 Lac", filterTerm: "Car" },
        { code: "10L-15L", label: "10 Lac - 15 Lac", filterTerm: "Car" },
        { code: ">15L", label: "15 Lac and Above", filterTerm: "Car" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
    {
      sectionTitle: "Popular Brands",
      items: [
        { code: "MS", label: "Maruti Suzuki", filterTerm: "Maruti" },
        { code: "HY", label: "Hyundai", filterTerm: "Hyundai" },
        { code: "MH", label: "Mahindra", filterTerm: "Mahindra" },
        { code: "TY", label: "Toyota", filterTerm: "Toyota" },
        { code: "TT", label: "Tata", filterTerm: "Tata" },
        { code: "HN", label: "Honda", filterTerm: "Honda" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Bikes: [
    {
      sectionTitle: "Bikes & Cycles",
      items: [
        { code: "SC", label: "Scooters", filterTerm: "Scooter" },
        { code: "BK", label: "Motorcycles", filterTerm: "Bike" },
        { code: "CY", label: "Bicycles", filterTerm: "Bicycle" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Properties: [
    {
      sectionTitle: "Property Type",
      items: [
        { code: "FL", label: "Flats / Apartments", filterTerm: "Flat" },
        { code: "HS", label: "Houses & Villas", filterTerm: "House" },
        { code: "PL", label: "Plots & Land", filterTerm: "Plot" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Mobiles: [
    {
      sectionTitle: "Popular Brands",
      items: [
        { code: "AP", label: "iPhone / Apple", filterTerm: "iPhone" },
        { code: "SM", label: "Samsung", filterTerm: "Samsung" },
        { code: "RM", label: "Redmi / Xiaomi", filterTerm: "Redmi" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Jobs: [
    {
      sectionTitle: "Job Roles",
      items: [
        { code: "SL", label: "Sales & Marketing", filterTerm: "Sales" },
        { code: "DL", label: "Delivery & Field", filterTerm: "Delivery" },
        { code: "OF", label: "Office & Back Office", filterTerm: "Office" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Fashion: [
    {
      sectionTitle: "Fashion & Apparels",
      items: [
        { code: "MN", label: "Men", filterTerm: "Men" },
        { code: "WM", label: "Women", filterTerm: "Women" },
        { code: "FW", label: "Footwear", filterTerm: "Shoes" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Books: [
    {
      sectionTitle: "Books & Study",
      items: [
        { code: "EX", label: "Exam Prep", filterTerm: "Book" },
        { code: "NV", label: "Novels & Fiction", filterTerm: "Book" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  "Sports & Hobbies": [
    {
      sectionTitle: "Sports & Fitness",
      items: [
        { code: "GY", label: "Gym & Fitness", filterTerm: "Gym" },
        { code: "SP", label: "Cricket & Sports", filterTerm: "Sports" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  "Electronics & Appliances": [
    {
      sectionTitle: "Home Appliances",
      items: [
        { code: "TV", label: "TV & LED", filterTerm: "TV" },
        { code: "FR", label: "Fridge & AC", filterTerm: "AC" },
        { code: "LP", label: "Laptops & PC", filterTerm: "Laptop" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Furniture: [
    {
      sectionTitle: "Home Furniture",
      items: [
        { code: "SF", label: "Sofa & Dining", filterTerm: "Sofa" },
        { code: "TB", label: "Tables & Chairs", filterTerm: "Table" },
        { code: "BD", label: "Beds & Wardrobes", filterTerm: "Bed" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
  Service: [
    {
      sectionTitle: "Services",
      items: [
        { code: "RP", label: "Repair & Technician", filterTerm: "Repair" },
        { code: "CL", label: "Home Cleaning", filterTerm: "Cleaning" },
        { code: "›", label: "View All", filterTerm: "" },
      ],
    },
  ],
};

const SPOKEN_SAMPLES = [
  "iPhone 13",
  "Wooden Study Table",
  "Mountain Bicycle",
  "Mobiles",
  "Bikes",
];

const INDIAN_STATES = [
  "Andaman & Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra & Nagar Haveli",
  "Daman & Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu & Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

const POPULAR_CITIES = [
  { label: "Rander, Surat", matchCity: "Surat", state: "Gujarat" },
  { label: "Ahmedabad", matchCity: "Ahmedabad", state: "Gujarat" },
  { label: "Vadodara", matchCity: "Vadodara", state: "Gujarat" },
  { label: "Mumbai", matchCity: "Mumbai", state: "Maharashtra" },
  { label: "Delhi", matchCity: "Delhi", state: "Delhi" },
];

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function parseNumericPrice(priceStr?: string): number {
  if (!priceStr) return 0;
  const digits = priceStr.replace(/[^0-9]/g, "");
  return parseInt(digits, 10) || 0;
}

function isJustListed(isoDate?: string | null): boolean {
  if (!isoDate) return false;
  const createdMs = new Date(isoDate).getTime();
  if (Number.isNaN(createdMs)) return false;
  const diffHours = (Date.now() - createdMs) / (1000 * 60 * 60);
  return diffHours >= -1 && diffHours <= 24;
}

function formatCompactDate(isoDate?: string | null): string {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

function formatNotifTime(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  } catch {
    return "";
  }
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { t, getCategoryLabel, language } = useLanguage();

  const [ads, setAds] = useState<AdItem[]>(() => getAds());
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<"All" | Category>("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Step 3: Sort, Budget & Hide Sold Filter States
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [maxBudget, setMaxBudget] = useState<number | null>(null);
  const [hideSold, setHideSold] = useState<boolean>(false);

  // Categories explorer modal states
  const [categoryExplorerVisible, setCategoryExplorerVisible] = useState(false);
  const [explorerCategory, setExplorerCategory] = useState<Category>("Cars");

  // Shared Wishlist, Notification & Voice Typing states
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => getWishlistIds());
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [voiceModalVisible, setVoiceModalVisible] = useState(false);
  const [micPermissionGranted, setMicPermissionGranted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [spokenDraft, setSpokenDraft] = useState("");
  const typingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Location & GPS states
  const [selectedLocation, setSelectedLocation] = useState("Rander, Surat");
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [locationSearch, setLocationSearch] = useState("");
  const [detectingLocation, setDetectingLocation] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const cycleSortOption = () => {
    setSortBy((prev) =>
      prev === "newest"
        ? "price_low"
        : prev === "price_low"
        ? "price_high"
        : "newest"
    );
  };

  const getSortChipLabel = () => {
    if (sortBy === "price_low") {
      return language === "hi" ? "कम कीमत" : "Low to High";
    }
    if (sortBy === "price_high") {
      return language === "hi" ? "ज़्यादा कीमत" : "High to Low";
    }
    return language === "hi" ? "नया पहले" : "Newest";
  };

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40);

    if (!error && data) {
      setNotifications(data as AppNotification[]);
    }
  }, [user?.id]);

  // Swipe-down pull-to-refresh handler
  const handleHomeRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([syncAdsFromServer(), loadNotifications()]);
      setAds([...getAds()]);
      setWishlistIds(getWishlistIds());
    } finally {
      setRefreshing(false);
    }
  }, [loadNotifications]);

  useEffect(() => {
    if (!user?.id) return;
    loadNotifications();

    const uniqueChannel = `home-bell-notifications-${user.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    const channel = supabase
      .channel(uniqueChannel)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          loadNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, loadNotifications]);

  useEffect(() => {
    const adsLiveChannel = supabase
      .channel(`home-ads-live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "ads",
        },
        async (payload) => {
          if (payload.eventType === "UPDATE") {
            const updated = payload.new as any;
            if (!updated?.id) return;
            const updatedId = String(updated.id);

            setAds((prev) =>
              prev.map((adItem) => {
                if (adItem.id !== updatedId) return adItem;
                const nextViews =
                  typeof updated.views_count === "number"
                    ? updated.views_count
                    : adItem.viewsCount ?? 0;
                const nextLikes =
                  typeof updated.likes_count === "number"
                    ? updated.likes_count
                    : adItem.likesCount ?? 0;

                return {
                  ...adItem,
                  viewsCount: nextViews,
                  views_count: nextViews,
                  likesCount: nextLikes,
                  likes_count: nextLikes,
                  isSold:
                    typeof updated.is_sold === "boolean"
                      ? updated.is_sold
                      : adItem.isSold,
                };
              })
            );
          } else {
            await syncAdsFromServer();
            setAds([...getAds()]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(adsLiveChannel);
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const loadAds = async () => {
        await syncAdsFromServer();
        if (isActive) {
          setAds([...getAds()]);
          setWishlistIds(getWishlistIds());
        }
      };

      loadAds();
      loadNotifications();

      return () => {
        isActive = false;
      };
    }, [loadNotifications])
  );

  const handleNotificationPress = async (item: AppNotification) => {
    if (!item.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", item.id);
    }

    setNotifModalVisible(false);

    if (item.type === "ad" && item.reference_id) {
      router.push({
        pathname: "/listing/[id]",
        params: { id: item.reference_id },
      });
    } else if (item.type === "message") {
      router.push("/chats");
    }
  };

  const handleMarkAllRead = async () => {
    if (!user?.id || unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
  };

  const openCategoryExplorer = (cat: Category) => {
    setExplorerCategory(cat);
    setCategoryExplorerVisible(true);
  };

  const applyCategoryFromExplorer = (cat: Category, filterTerm: string = "") => {
    setSelectedCategory(cat);
    setSearchQuery(filterTerm);
    setCategoryExplorerVisible(false);
  };

  const requestMicAccessAndStart = async () => {
    let granted = micPermissionGranted;

    if (!granted) {
      granted = await new Promise<boolean>((resolve) => {
        Alert.alert(
          "Microphone Access",
          "Voice se search karne ke liye microphone ki permission dein.",
          [
            {
              text: "Deny",
              style: "cancel",
              onPress: () => resolve(false),
            },
            {
              text: "Allow",
              onPress: () => resolve(true),
            },
          ]
        );
      });

      if (!granted) {
        Alert.alert(
          "Permission Required",
          "Voice typing ke liye microphone access allow karna zaroori hai."
        );
        return;
      }

      setMicPermissionGranted(true);
    }

    setSpokenDraft("");
    setVoiceModalVisible(true);
    setIsListening(true);
  };

  const simulateVoiceTyping = (phrase: string) => {
    if (typingIntervalRef.current) {
      clearInterval(typingIntervalRef.current);
    }
    setIsListening(true);
    setSpokenDraft("");
    setSearchQuery("");

    let index = 0;
    typingIntervalRef.current = setInterval(() => {
      index += 1;
      const currentText = phrase.slice(0, index);
      setSpokenDraft(currentText);
      setSearchQuery(currentText);

      if (index >= phrase.length) {
        if (typingIntervalRef.current) {
          clearInterval(typingIntervalRef.current);
        }
        setIsListening(false);
        setTimeout(() => {
          setVoiceModalVisible(false);
        }, 450);
      }
    }, 65);
  };

  const stopVoiceModal = () => {
    if (typingIntervalRef.current) {
      clearInterval(typingIntervalRef.current);
    }
    setIsListening(false);
    setVoiceModalVisible(false);
  };

  const toggleWishlist = async (adId: string) => {
    const updatedIds = toggleWishlistId(adId);
    setWishlistIds(updatedIds);

    const nextLiked = isWishlisted(adId);
    const delta = nextLiked ? 1 : -1;

    let optimisticLikes = 0;
    setAds((prev) =>
      prev.map((item) => {
        if (item.id !== adId) return item;
        optimisticLikes = Math.max(
          0,
          Number(item.likesCount ?? item.likes_count ?? 0) + delta
        );
        return {
          ...item,
          likesCount: optimisticLikes,
          likes_count: optimisticLikes,
        };
      })
    );

    try {
      const { data: rpcLikes, error: rpcError } = await supabase.rpc(
        "toggle_ad_like",
        {
          p_ad_id: String(adId),
          p_delta: delta,
        }
      );

      if (!rpcError && typeof rpcLikes === "number") {
        setAds((prev) =>
          prev.map((item) =>
            item.id === adId
              ? { ...item, likesCount: rpcLikes, likes_count: rpcLikes }
              : item
          )
        );
      } else {
        await supabase
          .from("ads")
          .update({ likes_count: optimisticLikes })
          .eq("id", String(adId));
      }
    } catch {
      // Keep optimistic count
    }
  };

  const handleSelectLocation = (locName: string) => {
    setSelectedLocation(locName);
    setLocationSearch("");
    setLocationModalVisible(false);
  };

  const handleUseCurrentGpsLocation = async () => {
    if (detectingLocation) return;
    setDetectingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          language === "hi"
            ? "लोकेशन अनुमति ज़रूरी है"
            : "Location Permission Required",
          language === "hi"
            ? "वर्तमान लोकेशन पाने के लिए कृपया लोकेशन अनुमति दें।"
            : "Current location detect karne ke liye kripya location permission dein."
        );
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const places = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });

      const first = places?.[0];
      const areaPart = first?.subregion || first?.district || first?.name || "";
      const cityPart = first?.city || first?.region || "";

      const formattedLoc =
        areaPart &&
        cityPart &&
        areaPart.toLowerCase() !== cityPart.toLowerCase()
          ? `${areaPart}, ${cityPart}`
          : cityPart || areaPart || "Surat";

      handleSelectLocation(formattedLoc);
    } catch {
      Alert.alert(
        language === "hi" ? "GPS त्रुटि" : "GPS Error",
        language === "hi"
          ? "वर्तमान लोकेशन नहीं मिल सकी। कृपया GPS चालू करें या शहर चुनें।"
          : "Current location detect nahi ho saki. Kripya GPS ON karein ya city select karein."
      );
    } finally {
      setDetectingLocation(false);
    }
  };

  const filteredStates = INDIAN_STATES.filter((st) =>
    st.toLowerCase().includes(locationSearch.trim().toLowerCase())
  );

  const filteredCities = POPULAR_CITIES.filter((c) =>
    c.label.toLowerCase().includes(locationSearch.trim().toLowerCase())
  );

  const filteredAds = ads.filter((item) => {
    if (showWishlistOnly && !wishlistIds.includes(item.id)) {
      return false;
    }

    if (hideSold && item.isSold) {
      return false;
    }

    if (maxBudget !== null) {
      const itemPrice = parseNumericPrice(item.price);
      if (itemPrice > maxBudget) {
        return false;
      }
    }

    const matchCategory =
      selectedCategory === "All" || item.category === selectedCategory;

    const query = searchQuery.trim().toLowerCase();
    const matchSearch =
      query.length === 0 ||
      item.title.toLowerCase().includes(query) ||
      item.city.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);

    let matchLocation = true;
    if (selectedLocation !== "All in India") {
      const locLower = selectedLocation.toLowerCase();
      const cityLower = item.city.toLowerCase();

      if (locLower.includes("surat")) {
        matchLocation = cityLower.includes("surat");
      } else if (locLower === "gujarat") {
        matchLocation =
          cityLower.includes("surat") ||
          cityLower.includes("ahmedabad") ||
          cityLower.includes("vadodara") ||
          cityLower.includes("rajkot");
      } else {
        matchLocation =
          locLower.includes(cityLower) || cityLower.includes(locLower);
      }
    }

    return matchCategory && matchSearch && matchLocation;
  });

  const displayedAds = [...filteredAds].sort((a, b) => {
    if (sortBy === "price_low") {
      return parseNumericPrice(a.price) - parseNumericPrice(b.price);
    }
    if (sortBy === "price_high") {
      return parseNumericPrice(b.price) - parseNumericPrice(a.price);
    }
    return 0;
  });

  const hasActiveFilters =
    showWishlistOnly ||
    selectedCategory !== "All" ||
    selectedLocation !== "All in India" ||
    maxBudget !== null ||
    hideSold ||
    sortBy !== "newest";

  const activeExplorerSections = CATEGORY_SUB_SECTIONS[explorerCategory] || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle="light-content" />

      {/* Top Vibrant Orange Hero Header */}
      <View
        style={[
          styles.orangeHeroHeader,
          { paddingTop: Math.max(insets.top + 8, 42) },
        ]}
      >
        <View style={styles.decorCircleLeft} />
        <View style={styles.decorCircleRight} />

        {/* Brand & Location Row */}
        <View style={styles.topHeader}>
          <View style={styles.brandRow}>
            <View style={styles.logoBadge}>
              <Image
                source={require("../../assets/images/logo.png")}
                style={{
                  width: UI_SIZES.brandLogoSize - 8,
                  height: UI_SIZES.brandLogoSize - 8,
                  borderRadius: 6,
                }}
                resizeMode="contain"
              />
            </View>
            <Text
              style={[
                styles.brandTitle,
                { fontSize: UI_SIZES.brandTitleSize },
              ]}
            >
              Scout
            </Text>
          </View>

          <TouchableOpacity
            style={styles.locationPill}
            activeOpacity={0.8}
            onPress={() => setLocationModalVisible(true)}
          >
            <MaterialCommunityIcons
              name="map-marker"
              size={15}
              color="#FFFFFF"
            />
            <Text
              style={[
                styles.locationBtnText,
                { fontSize: UI_SIZES.locationTextSize },
              ]}
              numberOfLines={1}
            >
              {selectedLocation === "All in India"
                ? t.allInIndia
                : selectedLocation}
            </Text>
            <MaterialCommunityIcons
              name="chevron-down"
              size={16}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>

        {/* Search Bar + Mic + Wishlist Heart + Notification Bell */}
        <View style={styles.searchActionRow}>
          <View
            style={[
              styles.searchBox,
              {
                height: UI_SIZES.searchBoxHeight,
                backgroundColor: isDark ? colors.card : "#FFFFFF",
              },
            ]}
          >
            <MaterialCommunityIcons
              name="magnify"
              size={20}
              color={BRAND_ORANGE}
            />
            <TextInput
              style={[
                styles.searchInput,
                {
                  color: isDark ? colors.text : "#111827",
                  fontSize: UI_SIZES.searchInputSize,
                },
              ]}
              placeholder={t.searchPlaceholder}
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery("")}
                style={{ paddingHorizontal: 4 }}
              >
                <MaterialCommunityIcons
                  name="close-circle"
                  size={18}
                  color="#9CA3AF"
                />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[
                styles.micBtn,
                { backgroundColor: isDark ? colors.iconBg : "#FFF4ED" },
              ]}
              onPress={requestMicAccessAndStart}
            >
              <MaterialCommunityIcons
                name="microphone"
                size={18}
                color={BRAND_ORANGE}
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[
              styles.iconActionBtn,
              {
                width: UI_SIZES.actionBtnWidth,
                height: UI_SIZES.searchBoxHeight,
                backgroundColor: showWishlistOnly
                  ? "#FFFFFF"
                  : "rgba(255, 255, 255, 0.2)",
              },
            ]}
            activeOpacity={0.8}
            onPress={() => setShowWishlistOnly((prev) => !prev)}
          >
            <MaterialCommunityIcons
              name={wishlistIds.length > 0 ? "heart" : "heart-outline"}
              size={21}
              color={
                showWishlistOnly
                  ? "#DC2626"
                  : wishlistIds.length > 0
                  ? "#FFE4E6"
                  : "#FFFFFF"
              }
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.iconActionBtn,
              {
                width: UI_SIZES.actionBtnWidth,
                height: UI_SIZES.searchBoxHeight,
              },
            ]}
            activeOpacity={0.8}
            onPress={() => {
              setNotifModalVisible(true);
              loadNotifications();
            }}
          >
            <MaterialCommunityIcons
              name={unreadCount > 0 ? "bell-ring" : "bell-outline"}
              size={21}
              color="#FFFFFF"
            />
            {unreadCount > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Curved Overlapping Content Sheet */}
      <View style={[styles.curvedSheet, { backgroundColor: colors.bg }]}>
        {showWishlistOnly && (
          <View
            style={[
              styles.wishlistBanner,
              {
                backgroundColor: colors.softTealBg,
                borderColor: colors.softTealBorder,
              },
            ]}
          >
            <Text
              style={[styles.wishlistBannerText, { color: colors.tealText }]}
            >
              {t.showingWishlist} ({wishlistIds.length})
            </Text>
            <TouchableOpacity onPress={() => setShowWishlistOnly(false)}>
              <Text style={[styles.wishlistResetLink, { color: colors.text }]}>
                {t.showAll}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Categories Strip with 3D Icons */}
        <View
          style={[
            styles.categoryStripWrap,
            {
              backgroundColor: colors.card,
              borderBottomColor: colors.border,
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
          >
            <TouchableOpacity
              style={[
                styles.catIconCard,
                { width: UI_SIZES.catCardWidth },
                selectedCategory === "All" && {
                  backgroundColor: colors.softTealBg,
                },
              ]}
              onPress={() => {
                setSelectedCategory("All");
                setSearchQuery("");
              }}
            >
              <View
                style={[
                  styles.catIconCircle,
                  {
                    width: UI_SIZES.catCircleSize,
                    height: UI_SIZES.catCircleSize,
                    borderRadius: UI_SIZES.catCircleRadius,
                    backgroundColor:
                      selectedCategory === "All"
                        ? BRAND_ORANGE
                        : colors.iconBg,
                  },
                ]}
              >
                <Text style={styles.allCatEmoji}>🗂️</Text>
              </View>
              <Text
                style={[
                  styles.catCardLabel,
                  { color: colors.bodyText, fontSize: UI_SIZES.catLabelSize },
                  selectedCategory === "All" && {
                    color: colors.tealText,
                    fontWeight: "800",
                  },
                ]}
                numberOfLines={1}
              >
                {getCategoryLabel("All")}
              </Text>
            </TouchableOpacity>

            {CATEGORY_ITEMS.map((catObj) => {
              const active = selectedCategory === catObj.name;
              return (
                <TouchableOpacity
                  key={catObj.name}
                  style={[
                    styles.catIconCard,
                    { width: UI_SIZES.catCardWidth },
                    active && { backgroundColor: colors.softTealBg },
                  ]}
                  onPress={() => openCategoryExplorer(catObj.name)}
                >
                  <View
                    style={[
                      styles.catIconCircle,
                      {
                        width: UI_SIZES.catCircleSize,
                        height: UI_SIZES.catCircleSize,
                        borderRadius: UI_SIZES.catCircleRadius,
                        backgroundColor: active
                          ? isDark
                            ? "#3B1D0E"
                            : "#FFEDD5"
                          : isDark
                          ? colors.iconBg
                          : "#FFF4ED",
                        borderWidth: active ? 1.5 : 0,
                        borderColor: active ? BRAND_ORANGE : "transparent",
                      },
                    ]}
                  >
                    <Image
                      source={catObj.image}
                      style={{
                        width: UI_SIZES.catIconSize,
                        height: UI_SIZES.catIconSize,
                      }}
                      resizeMode="contain"
                    />
                  </View>
                  <Text
                    style={[
                      styles.catCardLabel,
                      {
                        color: colors.bodyText,
                        fontSize: UI_SIZES.catLabelSize,
                      },
                      active && { color: colors.tealText, fontWeight: "800" },
                    ]}
                    numberOfLines={2}
                  >
                    {getCategoryLabel(catObj.name)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Step 3: Sort, Hide Sold & Budget Filter Bar */}
        <View
          style={[
            styles.filterBarWrap,
            {
              backgroundColor: colors.card,
              borderBottomColor: colors.border,
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterBarRow}
          >
            {/* Sort Cycle Chip */}
            <TouchableOpacity
              style={[
                styles.filterChip,
                {
                  backgroundColor:
                    sortBy !== "newest" ? BRAND_ORANGE : colors.softTealBg,
                  borderColor:
                    sortBy !== "newest" ? BRAND_ORANGE : colors.softTealBorder,
                },
              ]}
              activeOpacity={0.8}
              onPress={cycleSortOption}
            >
              <MaterialCommunityIcons
                name="sort"
                size={14}
                color={sortBy !== "newest" ? "#FFFFFF" : colors.tealText}
              />
              <Text
                style={[
                  styles.filterChipText,
                  { color: sortBy !== "newest" ? "#FFFFFF" : colors.tealText },
                ]}
              >
                {getSortChipLabel()}
              </Text>
            </TouchableOpacity>

            {/* Hide Sold Toggle Chip */}
            <TouchableOpacity
              style={[
                styles.filterChip,
                {
                  backgroundColor: hideSold ? BRAND_ORANGE : colors.inputBg,
                  borderColor: hideSold ? BRAND_ORANGE : colors.border,
                },
              ]}
              activeOpacity={0.8}
              onPress={() => setHideSold((prev) => !prev)}
            >
              <MaterialCommunityIcons
                name={hideSold ? "eye-off-outline" : "check-circle-outline"}
                size={14}
                color={hideSold ? "#FFFFFF" : colors.bodyText}
              />
              <Text
                style={[
                  styles.filterChipText,
                  { color: hideSold ? "#FFFFFF" : colors.bodyText },
                ]}
              >
                {language === "hi" ? "बिके हुए छिपाएं" : "Hide Sold"}
              </Text>
            </TouchableOpacity>

            {/* Budget Chips */}
            {BUDGET_FILTERS.map((b) => {
              const active = maxBudget === b.max;
              return (
                <TouchableOpacity
                  key={b.labelEn}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? BRAND_ORANGE : colors.inputBg,
                      borderColor: active ? BRAND_ORANGE : colors.border,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setMaxBudget(b.max)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? "#FFFFFF" : colors.bodyText },
                    ]}
                  >
                    {language === "hi" ? b.labelHi : b.labelEn}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Ads Grid with Pull-to-Refresh */}
        <FlatList
          data={displayedAds}
          keyExtractor={(item) => item.id}
          numColumns={2}
          style={{ flex: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleHomeRefresh}
              colors={[BRAND_ORANGE]}
              tintColor={BRAND_ORANGE}
            />
          }
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={{ padding: 12, paddingBottom: 28 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="store-search-outline"
                size={46}
                color={colors.subText}
              />
              <Text style={[styles.emptyText, { color: colors.subText }]}>
                {showWishlistOnly ? t.noAdsWishlist : t.noAdsLocation}
              </Text>
              {hasActiveFilters && (
                <TouchableOpacity
                  style={styles.resetLocBtn}
                  onPress={() => {
                    setShowWishlistOnly(false);
                    setSelectedCategory("All");
                    setSearchQuery("");
                    setSelectedLocation("All in India");
                    setMaxBudget(null);
                    setHideSold(false);
                    setSortBy("newest");
                  }}
                >
                  <Text style={styles.resetLocText}>{t.seeAllAds}</Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const isLiked = wishlistIds.includes(item.id);
            const publishedIso = item.created_at || item.createdAt;
            const freshBadge = !item.isSold && isJustListed(publishedIso);
            const compactDate = formatCompactDate(publishedIso);
            const cardViews = Number(item.viewsCount ?? item.views_count ?? 0);
            const cardLikes = Math.max(
              isLiked ? 1 : 0,
              Number(item.likesCount ?? item.likes_count ?? 0)
            );

            return (
              <TouchableOpacity
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
                activeOpacity={0.88}
                onPress={() =>
                  router.push({
                    pathname: "/listing/[id]",
                    params: { id: item.id },
                  })
                }
              >
                <View style={styles.imgWrapper}>
                  <Image
                    source={{ uri: item.image }}
                    style={[styles.cardImg, { height: UI_SIZES.adImageHeight }]}
                  />

                  {item.isSold ? (
                    <View style={styles.cardSoldBadge}>
                      <Text style={styles.cardSoldBadgeText}>
                        {t.soldBadge}
                      </Text>
                    </View>
                  ) : (
                    freshBadge && (
                      <View style={styles.cardJustListedBadge}>
                        <Text style={styles.cardJustListedText}>
                          {t.justListedBadge}
                        </Text>
                      </View>
                    )
                  )}

                  <TouchableOpacity
                    style={[
                      styles.heartBadge,
                      {
                        width: UI_SIZES.heartBadgeSize,
                        height: UI_SIZES.heartBadgeSize,
                        borderRadius: UI_SIZES.heartBadgeSize / 2,
                        backgroundColor: isDark
                          ? "rgba(24, 27, 32, 0.9)"
                          : "rgba(255, 255, 255, 0.95)",
                      },
                    ]}
                    onPress={() => toggleWishlist(item.id)}
                  >
                    <MaterialCommunityIcons
                      name={isLiked ? "heart" : "heart-outline"}
                      size={17}
                      color={isLiked ? "#DC2626" : colors.text}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.cardPriceRow}>
                    <Text
                      style={[
                        styles.price,
                        { color: colors.text, fontSize: UI_SIZES.adPriceSize },
                      ]}
                      numberOfLines={1}
                    >
                      {item.price}
                    </Text>
                    {compactDate.length > 0 && (
                      <Text
                        style={[styles.cardDateText, { color: colors.subText }]}
                      >
                        {compactDate}
                      </Text>
                    )}
                  </View>

                  <Text
                    style={[
                      styles.title,
                      {
                        color: colors.bodyText,
                        fontSize: UI_SIZES.adTitleSize,
                      },
                    ]}
                    numberOfLines={2}
                  >
                    {item.title}
                  </Text>

                  <View style={styles.cardMetaRow}>
                    <MaterialCommunityIcons
                      name="map-marker-outline"
                      size={12}
                      color={BRAND_ORANGE}
                    />
                    <Text
                      style={[
                        styles.city,
                        { color: colors.subText, fontSize: UI_SIZES.adCitySize },
                      ]}
                      numberOfLines={1}
                    >
                      {item.city} • {getCategoryLabel(item.category)}
                    </Text>
                  </View>

                  {/* Real-Time Views & Likes Strip */}
                  <View
                    style={[
                      styles.cardStatsRow,
                      { borderTopColor: colors.divider },
                    ]}
                  >
                    <View style={styles.cardStatChip}>
                      <MaterialCommunityIcons
                        name="eye-outline"
                        size={13}
                        color={BRAND_ORANGE}
                      />
                      <Text
                        style={[
                          styles.cardStatText,
                          { color: colors.subText },
                        ]}
                      >
                        {cardViews}{" "}
                        {cardViews === 1 ? t.viewWord : t.viewsWord}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={styles.cardStatChip}
                      activeOpacity={0.75}
                      onPress={() => toggleWishlist(item.id)}
                    >
                      <MaterialCommunityIcons
                        name={isLiked ? "heart" : "heart-outline"}
                        size={13}
                        color={isLiked ? "#DC2626" : colors.subText}
                      />
                      <Text
                        style={[
                          styles.cardStatText,
                          { color: isLiked ? "#DC2626" : colors.subText },
                        ]}
                      >
                        {cardLikes}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      <BottomNav activeTab="home" />

      {/* Full-Screen Categories Explorer Modal */}
      <Modal
        visible={categoryExplorerVisible}
        animationType="slide"
        onRequestClose={() => setCategoryExplorerVisible(false)}
      >
        <View
          style={[
            styles.explorerContainer,
            { backgroundColor: colors.card },
          ]}
        >
          <View
            style={[
              styles.explorerHeader,
              { paddingTop: Math.max(insets.top + 8, 24) },
            ]}
          >
            <TouchableOpacity
              style={styles.explorerBackBtn}
              onPress={() => setCategoryExplorerVisible(false)}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color="#FFFFFF"
              />
            </TouchableOpacity>
            <Text style={styles.explorerTitle}>{t.categoriesTitle}</Text>
          </View>

          <View style={styles.explorerBody}>
            <ScrollView
              style={[
                styles.explorerSidebar,
                {
                  width: UI_SIZES.explorerSidebarWidth,
                  backgroundColor: isDark ? colors.bg : "#FFF8F4",
                  borderRightColor: colors.border,
                },
              ]}
              contentContainerStyle={{ paddingBottom: 24 }}
              showsVerticalScrollIndicator={false}
            >
              {CATEGORY_ITEMS.map((catObj) => {
                const isSelected = explorerCategory === catObj.name;
                return (
                  <TouchableOpacity
                    key={catObj.name}
                    style={[
                      styles.sidebarItem,
                      { borderBottomColor: colors.border },
                      isSelected && { backgroundColor: colors.card },
                    ]}
                    activeOpacity={0.75}
                    onPress={() => setExplorerCategory(catObj.name)}
                  >
                    {isSelected && <View style={styles.sidebarActiveBar} />}
                    <Image
                      source={catObj.image}
                      style={styles.sidebar3dIcon}
                      resizeMode="contain"
                    />
                    <Text
                      style={[
                        styles.sidebarLabel,
                        {
                          color: isSelected ? colors.tealText : colors.bodyText,
                          fontWeight: isSelected ? "800" : "600",
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {getCategoryLabel(catObj.name)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <ScrollView
              style={[
                styles.explorerRightPane,
                { backgroundColor: colors.card },
              ]}
              contentContainerStyle={{
                paddingHorizontal: 14,
                paddingTop: 14,
                paddingBottom: 90,
              }}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.rightTopRow}>
                <Text
                  style={[styles.rightActiveHeading, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {getCategoryLabel(explorerCategory)}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.showAllCatBtn,
                    {
                      backgroundColor: colors.softTealBg,
                      borderColor: colors.softTealBorder,
                    },
                  ]}
                  onPress={() => applyCategoryFromExplorer(explorerCategory, "")}
                >
                  <Text
                    style={[styles.showAllCatText, { color: colors.tealText }]}
                  >
                    {t.showAdsBtn}
                  </Text>
                </TouchableOpacity>
              </View>

              {activeExplorerSections.map((sec) => (
                <View key={sec.sectionTitle} style={styles.subSectionBlock}>
                  <Text
                    style={[styles.subSectionTitle, { color: colors.text }]}
                  >
                    {sec.sectionTitle}
                  </Text>
                  <View style={styles.subGrid}>
                    {sec.items.map((subItem) => (
                      <TouchableOpacity
                        key={`${sec.sectionTitle}-${subItem.label}`}
                        style={styles.subTile}
                        activeOpacity={0.75}
                        onPress={() =>
                          applyCategoryFromExplorer(
                            explorerCategory,
                            subItem.filterTerm
                          )
                        }
                      >
                        <View
                          style={[
                            styles.subCircle,
                            {
                              backgroundColor: isDark
                                ? colors.iconBg
                                : "#FFF4ED",
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.subCircleCode,
                              { color: colors.tealText },
                            ]}
                          >
                            {subItem.code}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.subTileLabel,
                            { color: colors.bodyText },
                          ]}
                          numberOfLines={2}
                        >
                          {subItem.label === "View All" && language === "hi"
                            ? "सभी देखें"
                            : subItem.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>

          <View
            style={[
              styles.sellStripWrap,
              {
                backgroundColor: colors.card,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 10),
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.sellStripCard,
                {
                  backgroundColor: colors.softTealBg,
                  borderColor: colors.softTealBorder,
                },
              ]}
              activeOpacity={0.85}
              onPress={() => {
                setCategoryExplorerVisible(false);
                router.push("/post-ad");
              }}
            >
              <View style={styles.sellStripLeft}>
                <MaterialCommunityIcons
                  name="plus-circle"
                  size={20}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.sellStripText, { color: colors.text }]}>
                  {t.haveSimilarItem}
                </Text>
              </View>
              <Text style={[styles.sellStripLink, { color: BRAND_ORANGE }]}>
                {t.sellNow}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Voice Typing Modal */}
      <Modal
        visible={voiceModalVisible}
        transparent
        animationType="fade"
        onRequestClose={stopVoiceModal}
      >
        <View style={styles.centerBackdrop}>
          <View style={[styles.popupCard, { backgroundColor: colors.card }]}>
            <View style={styles.voiceTopRow}>
              <Text style={[styles.popupTitle, { color: colors.text }]}>
                {isListening ? t.voiceListening : t.voiceSearchTitle}
              </Text>
              <Text style={styles.permBadge}>{t.micAllowed}</Text>
            </View>

            <View
              style={[
                styles.liveTranscriptBox,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={[styles.liveTranscriptText, { color: colors.tealText }]}
              >
                {spokenDraft || t.voicePromptPlaceholder}
              </Text>
            </View>

            <Text style={[styles.popupSub, { color: colors.subText }]}>
              {t.voiceSubHint}
            </Text>

            <View style={styles.voiceChipWrap}>
              {SPOKEN_SAMPLES.map((sample) => (
                <TouchableOpacity
                  key={sample}
                  style={[
                    styles.voiceTag,
                    {
                      backgroundColor: colors.softTealBg,
                      borderColor: colors.softTealBorder,
                    },
                  ]}
                  onPress={() => simulateVoiceTyping(sample)}
                >
                  <Text
                    style={[styles.voiceTagText, { color: colors.tealText }]}
                  >
                    "{sample}"
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.popupCloseBtn}
              onPress={stopVoiceModal}
            >
              <Text style={styles.popupCloseText}>{t.voiceCloseBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Notifications Modal (Bell Icon) */}
      <Modal
        visible={notifModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifModalVisible(false)}
      >
        <View style={styles.centerBackdrop}>
          <View
            style={[
              styles.popupCard,
              { backgroundColor: colors.card, maxHeight: "78%" },
            ]}
          >
            <View style={styles.notifHeaderRow}>
              <View style={styles.notifTitleWrap}>
                <Text style={[styles.popupTitle, { color: colors.text }]}>
                  {t.notificationsTitle}
                </Text>
                {unreadCount > 0 && (
                  <View style={styles.unreadPill}>
                    <Text style={styles.unreadPillText}>
                      {unreadCount} {t.newBadge}
                    </Text>
                  </View>
                )}
              </View>

              {unreadCount > 0 && (
                <TouchableOpacity onPress={handleMarkAllRead}>
                  <Text style={styles.markAllText}>{t.markAllRead}</Text>
                </TouchableOpacity>
              )}
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ marginTop: 8 }}
            >
              {notifications.length === 0 ? (
                <View
                  style={[
                    styles.notifItem,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.notifItemTitle, { color: colors.text }]}>
                    {t.welcomeScoutTitle}
                  </Text>
                  <Text
                    style={[styles.notifItemDesc, { color: colors.bodyText }]}
                  >
                    {t.welcomeScoutDesc}
                  </Text>
                </View>
              ) : (
                notifications.map((item) => {
                  const iconName =
                    item.type === "message"
                      ? "message-text-outline"
                      : item.type === "ad"
                      ? "tag-outline"
                      : "bell-ring-outline";

                  return (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.8}
                      onPress={() => handleNotificationPress(item)}
                      style={[
                        styles.notifItem,
                        {
                          backgroundColor: item.is_read
                            ? colors.inputBg
                            : isDark
                            ? "#2A1810"
                            : "#FFF7ED",
                          borderColor: item.is_read
                            ? colors.border
                            : BRAND_ORANGE,
                        },
                      ]}
                    >
                      <View style={styles.notifRowTop}>
                        <View style={styles.notifIconCircle}>
                          <MaterialCommunityIcons
                            name={iconName}
                            size={16}
                            color={BRAND_ORANGE}
                          />
                        </View>
                        <Text
                          style={[
                            styles.notifItemTitle,
                            { color: colors.text, flex: 1 },
                          ]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text
                          style={[styles.notifTime, { color: colors.subText }]}
                        >
                          {formatNotifTime(item.created_at)}
                        </Text>
                        {!item.is_read && <View style={styles.unreadDot} />}
                      </View>
                      <Text
                        style={[
                          styles.notifItemDesc,
                          { color: colors.bodyText, marginLeft: 34 },
                        ]}
                      >
                        {item.body}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              style={styles.popupCloseBtn}
              onPress={() => setNotifModalVisible(false)}
            >
              <Text style={styles.popupCloseText}>{t.closeBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Full-Screen Location Selector Modal */}
      <Modal
        visible={locationModalVisible}
        animationType="slide"
        onRequestClose={() => setLocationModalVisible(false)}
      >
        <View
          style={[
            styles.modalContainer,
            { backgroundColor: colors.card },
          ]}
        >
          <View
            style={[
              styles.locModalHeader,
              { paddingTop: Math.max(insets.top + 8, 24) },
            ]}
          >
            <TouchableOpacity
              onPress={() => setLocationModalVisible(false)}
              style={styles.closeBtn}
            >
              <MaterialCommunityIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.locModalTitle}>{t.selectLocationTitle}</Text>
          </View>

          <View
            style={[
              styles.modalSearchBox,
              { backgroundColor: colors.inputBg, borderColor: colors.border },
            ]}
          >
            <MaterialCommunityIcons
              name="magnify"
              size={20}
              color={BRAND_ORANGE}
            />
            <TextInput
              style={[styles.modalSearchInput, { color: colors.text }]}
              placeholder={t.searchLocationPlaceholder}
              placeholderTextColor={colors.subText}
              value={locationSearch}
              onChangeText={setLocationSearch}
            />
            {locationSearch.length > 0 && (
              <TouchableOpacity onPress={() => setLocationSearch("")}>
                <MaterialCommunityIcons
                  name="close-circle"
                  size={18}
                  color={colors.subText}
                />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          >
            <TouchableOpacity
              style={styles.currentLocRow}
              activeOpacity={0.75}
              disabled={detectingLocation}
              onPress={handleUseCurrentGpsLocation}
            >
              {detectingLocation ? (
                <ActivityIndicator size="small" color={BRAND_ORANGE} />
              ) : (
                <MaterialCommunityIcons
                  name="crosshairs-gps"
                  size={22}
                  color={BRAND_ORANGE}
                />
              )}
              <View style={{ marginLeft: 12 }}>
                <Text style={styles.currentLocTitle}>
                  {t.useCurrentLocation}
                </Text>
                <Text
                  style={[styles.currentLocSub, { color: colors.bodyText }]}
                >
                  {detectingLocation ? t.detectingGps : selectedLocation}
                </Text>
              </View>
            </TouchableOpacity>

            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />

            {locationSearch.trim().length > 0 && filteredCities.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: colors.subText }]}>
                  {t.matchingCities}
                </Text>
                {filteredCities.map((cityObj) => (
                  <TouchableOpacity
                    key={cityObj.label}
                    style={[
                      styles.stateRow,
                      { borderBottomColor: colors.divider },
                    ]}
                    onPress={() => handleSelectLocation(cityObj.label)}
                  >
                    <Text style={[styles.stateText, { color: colors.text }]}>
                      {cityObj.label}
                    </Text>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={20}
                      color={colors.subText}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: colors.subText }]}>
                {t.chooseState}
              </Text>

              <TouchableOpacity
                style={styles.allIndiaRow}
                activeOpacity={0.75}
                onPress={() => handleSelectLocation("All in India")}
              >
                <Text style={styles.allIndiaText}>{t.allInIndia}</Text>
              </TouchableOpacity>

              {filteredStates.map((stateName) => (
                <TouchableOpacity
                  key={stateName}
                  style={[
                    styles.stateRow,
                    { borderBottomColor: colors.divider },
                  ]}
                  activeOpacity={0.7}
                  onPress={() => handleSelectLocation(stateName)}
                >
                  <Text style={[styles.stateText, { color: colors.text }]}>
                    {stateName}
                  </Text>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={20}
                    color={colors.subText}
                  />
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  orangeHeroHeader: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 14,
    paddingBottom: 34,
    overflow: "hidden",
    position: "relative",
  },
  decorCircleLeft: {
    position: "absolute",
    top: -35,
    left: -45,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  decorCircleRight: {
    position: "absolute",
    top: 5,
    right: -40,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
  },
  topHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  brandTitle: {
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.4,
  },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: "60%",
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 20,
  },
  locationBtnText: {
    fontWeight: "700",
    color: "#FFFFFF",
  },
  searchActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: 15,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  micBtn: {
    padding: 6,
    borderRadius: 10,
  },
  searchInput: {
    flex: 1,
    height: "100%",
  },
  iconActionBtn: {
    borderRadius: 15,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  notifBadge: {
    position: "absolute",
    top: 5,
    right: 5,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#FEF08A",
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  notifBadgeText: {
    color: "#7C2D12",
    fontSize: 10,
    fontWeight: "900",
  },
  curvedSheet: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -22,
    overflow: "hidden",
  },
  wishlistBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 12,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  wishlistBannerText: {
    fontSize: 12,
    fontWeight: "700",
  },
  wishlistResetLink: {
    fontSize: 12,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  categoryStripWrap: {
    borderBottomWidth: 1,
    paddingTop: 8,
    paddingBottom: 6,
  },
  categoryRow: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    alignItems: "flex-start",
  },
  catIconCard: {
    alignItems: "center",
    paddingVertical: 5,
    paddingHorizontal: 2,
    borderRadius: 12,
  },
  catIconCircle: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  allCatEmoji: {
    fontSize: 20,
  },
  catCardLabel: {
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 14,
  },
  filterBarWrap: {
    borderBottomWidth: 1,
    paddingVertical: 7,
  },
  filterBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  gridRow: {
    justifyContent: "space-between",
    marginBottom: 11,
  },
  card: {
    width: "48.5%",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  imgWrapper: {
    position: "relative",
  },
  cardImg: {
    width: "100%",
    backgroundColor: "#E5E7EB",
  },
  cardJustListedBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "#16A34A",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    elevation: 2,
  },
  cardJustListedText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  cardSoldBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "#DC2626",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    elevation: 2,
  },
  cardSoldBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  heartBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  cardBody: {
    padding: 10,
  },
  cardPriceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  price: {
    fontWeight: "800",
    flexShrink: 1,
  },
  cardDateText: {
    fontSize: 10,
    fontWeight: "600",
  },
  title: {
    marginTop: 2,
    minHeight: 34,
    fontWeight: "500",
  },
  cardMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 6,
  },
  city: {
    flex: 1,
  },
  cardStatsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 7,
    paddingTop: 6,
    borderTopWidth: 1,
  },
  cardStatChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  cardStatText: {
    fontSize: 11,
    fontWeight: "700",
  },
  emptyBox: {
    alignItems: "center",
    marginTop: 48,
    paddingHorizontal: 24,
  },
  emptyText: {
    textAlign: "center",
    fontSize: 14,
    marginTop: 10,
  },
  resetLocBtn: {
    marginTop: 14,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
  },
  resetLocText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },

  // Categories Explorer Modal
  explorerContainer: {
    flex: 1,
  },
  explorerHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
  },
  explorerBackBtn: {
    padding: 4,
  },
  explorerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  explorerBody: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
  },
  explorerSidebar: {
    flexGrow: 0,
    flexShrink: 0,
    borderRightWidth: 1,
  },
  sidebarItem: {
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 6,
    position: "relative",
    borderBottomWidth: 1,
  },
  sidebarActiveBar: {
    position: "absolute",
    left: 0,
    top: 10,
    bottom: 10,
    width: 4,
    backgroundColor: BRAND_ORANGE,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  sidebar3dIcon: {
    width: 32,
    height: 32,
    marginBottom: 4,
  },
  sidebarLabel: {
    fontSize: 11,
    textAlign: "center",
  },
  explorerRightPane: {
    flex: 1,
  },
  rightTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
    gap: 8,
  },
  rightActiveHeading: {
    fontSize: 18,
    fontWeight: "800",
    flex: 1,
  },
  showAllCatBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  showAllCatText: {
    fontSize: 12,
    fontWeight: "700",
  },
  subSectionBlock: {
    marginBottom: 24,
    width: "100%",
  },
  subSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 14,
    textAlign: "center",
  },
  subGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    width: "100%",
  },
  subTile: {
    width: "30%",
    marginHorizontal: "1.6%",
    alignItems: "center",
    marginBottom: 14,
  },
  subCircle: {
    width: 58,
    height: 58,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 7,
  },
  subCircleCode: {
    fontSize: 13,
    fontWeight: "800",
  },
  subTileLabel: {
    fontSize: 12,
    textAlign: "center",
    fontWeight: "500",
  },
  sellStripWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  sellStripCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sellStripLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sellStripText: {
    fontSize: 14,
    fontWeight: "700",
  },
  sellStripLink: {
    fontSize: 14,
    fontWeight: "800",
  },

  // Popups (Voice & Notifications)
  centerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "center",
    padding: 20,
  },
  popupCard: {
    borderRadius: 20,
    padding: 18,
  },
  voiceTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  permBadge: {
    backgroundColor: "#DCFCE7",
    color: "#166534",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  liveTranscriptBox: {
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
    minHeight: 50,
    justifyContent: "center",
    borderWidth: 1,
  },
  liveTranscriptText: {
    fontSize: 15,
    fontWeight: "700",
  },
  popupTitle: {
    fontSize: 17,
    fontWeight: "800",
  },
  popupSub: {
    fontSize: 12,
    marginTop: 10,
    marginBottom: 10,
  },
  voiceChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  voiceTag: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  voiceTagText: {
    fontSize: 13,
    fontWeight: "600",
  },
  notifHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  notifTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  unreadPill: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  unreadPillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  markAllText: {
    color: BRAND_ORANGE,
    fontSize: 12,
    fontWeight: "700",
  },
  notifItem: {
    padding: 12,
    borderRadius: 14,
    marginTop: 8,
    borderWidth: 1,
  },
  notifRowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  notifIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#FFF4ED",
    alignItems: "center",
    justifyContent: "center",
  },
  notifItemTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  notifTime: {
    fontSize: 11,
    fontWeight: "500",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_ORANGE,
  },
  notifItemDesc: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  popupCloseBtn: {
    marginTop: 14,
    backgroundColor: BRAND_ORANGE,
    paddingVertical: 12,
    borderRadius: 24,
    alignItems: "center",
  },
  popupCloseText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },

  // Location Modal
  modalContainer: {
    flex: 1,
  },
  locModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
  },
  closeBtn: {
    padding: 4,
  },
  locModalTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  modalSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 12,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 15,
  },
  currentLocRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  currentLocTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND_ORANGE,
  },
  currentLocSub: {
    fontSize: 13,
    marginTop: 2,
  },
  divider: {
    height: 1,
    marginVertical: 6,
  },
  sectionBlock: {
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  allIndiaRow: {
    paddingVertical: 12,
  },
  allIndiaText: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND_ORANGE,
  },
  stateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 0.5,
  },
  stateText: {
    fontSize: 15,
  },
});