import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import { addAd, Category } from "../data/adsStore";
import { broadcastAdNotification } from "../lib/notificationService";
import { supabase } from "../lib/supabase";

const MAX_PHOTOS = 5;
const BRAND_ORANGE = "#E64A00";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatCurrentDateTime(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, "0");
  const month = MONTHS[d.getMonth()];
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
}

type CategoryIconName = React.ComponentProps<
  typeof MaterialCommunityIcons
>["name"];

const CATEGORY_ITEMS: {
  name: Category;
  icon: CategoryIconName;
  color: string;
}[] = [
  { name: "Cars", icon: "car", color: "#2563EB" },
  { name: "Properties", icon: "office-building", color: BRAND_ORANGE },
  { name: "Mobiles", icon: "cellphone", color: "#7C3AED" },
  { name: "Jobs", icon: "briefcase", color: "#B45309" },
  { name: "Fashion", icon: "tshirt-crew", color: "#DB2777" },
  { name: "Books", icon: "book-open-page-variant", color: "#0284C7" },
  { name: "Sports & Hobbies", icon: "cricket", color: "#15803D" },
  { name: "Bikes", icon: "motorbike", color: "#DC2626" },
  {
    name: "Electronics & Appliances",
    icon: "television-classic",
    color: "#4F46E5",
  },
  { name: "Furniture", icon: "sofa", color: "#92400E" },
  { name: "Service", icon: "tools", color: "#334155" },
];

const SUB_CATEGORIES: Record<Category, string[]> = {
  Cars: [
    "Maruti Suzuki",
    "Hyundai",
    "Mahindra",
    "Toyota",
    "Tata",
    "Honda",
    "Other Cars",
  ],
  Properties: [
    "For Sale: Houses & Apartments",
    "For Rent: Houses & Apartments",
    "Lands & Plots",
    "For Rent: Shops & Offices",
    "For Sale: Shops & Offices",
    "PG & Guest Houses",
  ],
  Mobiles: [
    "iPhone / Apple",
    "Samsung",
    "Redmi / Xiaomi",
    "OnePlus",
    "Vivo / Oppo",
    "Tablets",
    "Mobile Accessories",
  ],
  Jobs: [
    "Sales & Marketing",
    "Delivery & Field",
    "Office & Back Office",
    "Driver",
    "Data Entry & Operator",
    "Teacher & Trainer",
    "Other Jobs",
  ],
  Fashion: ["Men", "Women", "Kids", "Footwear", "Watches & Accessories"],
  Books: [
    "Exam Prep & Competitive",
    "School & College Books",
    "Novels & Fiction",
    "Other Books",
  ],
  "Sports & Hobbies": [
    "Gym & Fitness",
    "Cricket & Outdoor Sports",
    "Musical Instruments",
    "Other Hobbies",
  ],
  Bikes: ["Motorcycles", "Scooters", "Bicycles", "Spare Parts"],
  "Electronics & Appliances": [
    "TVs, Video & Audio",
    "Kitchen & Home Appliances",
    "Computers & Laptops",
    "Cameras & Lenses",
    "ACs & Fridges",
    "Washing Machines",
  ],
  Furniture: [
    "Sofa & Dining",
    "Beds & Wardrobes",
    "Tables & Chairs",
    "Home Decor & Garden",
    "Office Furniture",
  ],
  Service: [
    "Electronics & Computer Repair",
    "Home Cleaning & Pest Control",
    "Education & Classes",
    "Drivers & Taxi",
    "Health & Beauty",
    "Other Services",
  ],
};

// Chip Options
const CAR_FUEL_TYPES = ["Petrol", "Diesel", "CNG", "Electric", "Hybrid"];
const BIKE_FUEL_TYPES = ["Petrol", "Electric"];
const TRANSMISSIONS = ["Manual", "Automatic"];

const BHK_OPTIONS = ["1 BHK", "2 BHK", "3 BHK", "4+ BHK"];
const FURNISHING_OPTIONS = ["Furnished", "Semi-Furnished", "Unfurnished"];

const JOB_TYPES = ["Full-time", "Part-time", "Work from Home", "Contract"];
const SALARY_PERIODS = ["Monthly", "Weekly", "Yearly"];

const ITEM_CONDITIONS = ["New", "Like New", "Good", "Used"];
const SERVICE_MODES = ["Home Visit", "At Shop", "Online"];

export default function PostAdScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { t, getCategoryLabel, language } = useLanguage();

  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null
  );
  const [selectedSubCategory, setSelectedSubCategory] = useState<string | null>(
    null
  );
  const [publishing, setPublishing] = useState(false);

  // Common fields (city aur phone logged-in user se auto-fill honge)
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [city, setCity] = useState(user?.city || "");
  const [images, setImages] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [sellerPhone, setSellerPhone] = useState(user?.phone || "");

  // Cars & Bikes fields
  const [vehicleYear, setVehicleYear] = useState("");
  const [kmDriven, setKmDriven] = useState("");
  const [fuelType, setFuelType] = useState("Petrol");
  const [transmission, setTransmission] = useState("Manual");

  // Properties fields
  const [bhk, setBhk] = useState("2 BHK");
  const [furnishing, setFurnishing] = useState("Semi-Furnished");
  const [areaSqft, setAreaSqft] = useState("");

  // Jobs fields
  const [jobType, setJobType] = useState("Full-time");
  const [salaryPeriod, setSalaryPeriod] = useState("Monthly");

  // Mobiles fields
  const [ramStorage, setRamStorage] = useState("");

  // General Goods
  const [condition, setCondition] = useState("Good");
  const [extraSpec, setExtraSpec] = useState("");

  // Service fields
  const [experience, setExperience] = useState("");
  const [serviceMode, setServiceMode] = useState("Home Visit");

  const isCar = selectedCategory === "Cars";
  const isMotorBike =
    selectedCategory === "Bikes" &&
    selectedSubCategory !== "Bicycles" &&
    selectedSubCategory !== "Spare Parts";
  const showVehicleFields = isCar || isMotorBike;

  const isProperty = selectedCategory === "Properties";
  const isPlot = selectedSubCategory === "Lands & Plots";
  const isJob = selectedCategory === "Jobs";
  const isMobile = selectedCategory === "Mobiles";
  const isService = selectedCategory === "Service";
  const isGeneralProduct =
    selectedCategory === "Fashion" ||
    selectedCategory === "Books" ||
    selectedCategory === "Sports & Hobbies" ||
    selectedCategory === "Electronics & Appliances" ||
    selectedCategory === "Furniture" ||
    (selectedCategory === "Bikes" && !isMotorBike);

  const resetCategoryFields = () => {
    setVehicleYear("");
    setKmDriven("");
    setFuelType("Petrol");
    setTransmission("Manual");
    setBhk("2 BHK");
    setFurnishing("Semi-Furnished");
    setAreaSqft("");
    setJobType("Full-time");
    setSalaryPeriod("Monthly");
    setRamStorage("");
    setCondition("Good");
    setExtraSpec("");
    setExperience("");
    setServiceMode("Home Visit");
  };

  const handlePickImages = async () => {
    const remainingSlots = MAX_PHOTOS - images.length;
    if (remainingSlots <= 0) {
      Alert.alert(
        "Limit Reached",
        `Aap maximum ${MAX_PHOTOS} photos hi upload kar sakte hain.`
      );
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission Required",
        "Photos select karne ke liye gallery ki permission dein."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
      quality: 0.35,
      base64: true,
    });

    if (result.canceled) return;

    const pickedUris = result.assets.map(
      (asset: ImagePicker.ImagePickerAsset) =>
        asset.base64
          ? `data:image/jpeg;base64,${asset.base64}`
          : asset.uri
    );
    setImages((prev) => [...prev, ...pickedUris].slice(0, MAX_PHOTOS));
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handlePublish = async () => {
    if (publishing) return;

    if (!selectedCategory || !selectedSubCategory) {
      Alert.alert(
        "Select Category",
        "Kripya pehle category aur sub-category select karein."
      );
      return;
    }

    if (!title.trim() || !price.trim() || !city.trim()) {
      Alert.alert(
        "Missing Details",
        `Kripya Title, ${isJob ? "Salary" : "Price"} aur City zaroor bharein.`
      );
      return;
    }

    if (showVehicleFields && (!vehicleYear.trim() || !kmDriven.trim())) {
      Alert.alert(
        "Vehicle Details Missing",
        "Kripya Year aur KM Driven zaroor bharein."
      );
      return;
    }

    if (isProperty && !areaSqft.trim()) {
      Alert.alert(
        "Property Details Missing",
        "Kripya Area (sq.ft.) zaroor bharein."
      );
      return;
    }

    setPublishing(true);
    try {
      const coverImage = images[0] || "";
      const metaLines: string[] = [`Sub-Category: ${selectedSubCategory}`];

      if (showVehicleFields) {
        metaLines.push(`Year: ${vehicleYear.trim()}`);
        metaLines.push(`KM Driven: ${kmDriven.trim()} km`);
        metaLines.push(`Fuel: ${fuelType}`);
        if (isCar) metaLines.push(`Transmission: ${transmission}`);
      } else if (isProperty) {
        if (!isPlot) {
          metaLines.push(`Type: ${bhk}`);
          metaLines.push(`Furnishing: ${furnishing}`);
        }
        metaLines.push(`Area: ${areaSqft.trim()} sq.ft.`);
      } else if (isJob) {
        metaLines.push(`Job Type: ${jobType}`);
        metaLines.push(`Salary Period: ${salaryPeriod}`);
      } else if (isMobile) {
        if (ramStorage.trim())
          metaLines.push(`RAM/Storage: ${ramStorage.trim()}`);
        metaLines.push(`Condition: ${condition}`);
      } else if (isService) {
        if (experience.trim())
          metaLines.push(`Experience: ${experience.trim()}`);
        metaLines.push(`Service Mode: ${serviceMode}`);
      } else if (isGeneralProduct) {
        metaLines.push(`Condition: ${condition}`);
        if (extraSpec.trim()) metaLines.push(`Details: ${extraSpec.trim()}`);
      }

      const finalDescription = description.trim()
        ? `${metaLines.join(" | ")}\n\n${description.trim()}`
        : metaLines.join(" | ");

      const publishedAt = new Date().toISOString();
      const finalSellerPhone = sellerPhone.trim() || user?.phone || "";
      const sellerName = user?.name || "Scout User";

      const createdAd = await Promise.resolve(
        addAd({
          title,
          price,
          city,
          category: selectedCategory,
          image: coverImage,
          images,
          description: finalDescription,
          sellerPhone: finalSellerPhone,
          sellerName,
          userId: user?.id,
          createdAt: publishedAt,
          created_at: publishedAt,
          viewsCount: 0,
          views_count: 0,
          likesCount: 0,
          likes_count: 0,
        } as any)
      );

      const adId = (createdAd as any)?.id
        ? String((createdAd as any).id)
        : undefined;

      // Supabase ads row mein exact publish date/time, views=0, likes=0 aur seller_phone confirm karein
      if (adId) {
        try {
          await supabase
            .from("ads")
            .update({
              created_at: publishedAt,
              views_count: 0,
              likes_count: 0,
              seller_phone: finalSellerPhone,
            })
            .eq("id", adId);
        } catch {}
      }

      const formattedPrice = price.trim().startsWith("₹")
        ? price.trim()
        : `₹${price.trim()}`;

      // Sabhi users ke Bell Icon aur phone screen par Pop-up notification bhejein
      await broadcastAdNotification({
        excludeUserId: user?.id,
        title: `New ${selectedCategory} in ${city.trim()}`,
        body: `${title.trim()} • ${formattedPrice}`,
        adId,
      }).catch(() => {});

      Alert.alert(
        language === "hi" ? "विज्ञापन पब्लिश हो गया!" : "Ad Published!",
        language === "hi"
          ? `आपका विज्ञापन "${formatCurrentDateTime()}" पर Just Listed टैग के साथ लाइव हो गया है!`
          : `Aapka ad "${formatCurrentDateTime()}" par Just Listed tag ke saath live ho gaya hai!`,
        [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ]
      );
    } finally {
      setPublishing(false);
    }
  };

  const getExtraSpecLabelAndPlaceholder = () => {
    switch (selectedCategory) {
      case "Fashion":
        return {
          label:
            language === "hi"
              ? "साइज़ / ब्रांड (वैकल्पिक)"
              : "Size / Brand (Optional)",
          placeholder: "e.g. Size L, Zara",
        };
      case "Books":
        return {
          label:
            language === "hi"
              ? "लेखक / संस्करण (वैकल्पिक)"
              : "Author / Edition (Optional)",
          placeholder: "e.g. 2024 Edition",
        };
      case "Furniture":
        return {
          label:
            language === "hi"
              ? "मटेरियल (वैकल्पिक)"
              : "Material (Optional)",
          placeholder: "e.g. Teak Wood, Metal",
        };
      case "Electronics & Appliances":
        return {
          label:
            language === "hi"
              ? "ब्रांड / वारंटी (वैकल्पिक)"
              : "Brand / Warranty (Optional)",
          placeholder: "e.g. LG, 6 months warranty",
        };
      default:
        return {
          label:
            language === "hi"
              ? "ब्रांड / अतिरिक्त जानकारी (वैकल्पिक)"
              : "Brand / Extra Info (Optional)",
          placeholder: "e.g. Brand name or age",
        };
    }
  };

  const dynamicInputStyle = [
    styles.input,
    {
      backgroundColor: colors.inputBg,
      borderColor: colors.border,
      color: colors.text,
    },
  ];

  // ============================================================================
  // STEP 1: CATEGORY SELECTION SCREEN
  // ============================================================================
  if (!selectedCategory) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <StatusBar barStyle="light-content" />

        {/* Orange Sub-Header Banner */}
        <View style={styles.orangeSubHeader}>
          <View style={styles.decorCircleRight} />
          <View style={styles.bannerTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>{t.step1Title}</Text>
              <Text style={styles.bannerSub}>{t.step1Sub}</Text>
            </View>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>
                {language === "hi" ? "चरण 1 / 3" : "Step 1 / 3"}
              </Text>
            </View>
          </View>
        </View>

        {/* Curved White/Theme Sheet */}
        <View style={[styles.curvedSheet, { backgroundColor: colors.bg }]}>
          <ScrollView
            contentContainerStyle={[
              styles.catGridContainer,
              { paddingBottom: Math.max(insets.bottom + 24, 36) },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.catGrid}>
              {CATEGORY_ITEMS.map((catObj) => (
                <TouchableOpacity
                  key={catObj.name}
                  style={[
                    styles.catCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                  activeOpacity={0.78}
                  onPress={() => {
                    setSelectedCategory(catObj.name);
                    setSelectedSubCategory(null);
                    resetCategoryFields();
                  }}
                >
                  <View
                    style={[
                      styles.catIconCircle,
                      {
                        backgroundColor: isDark ? colors.iconBg : "#FFF4ED",
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={catObj.icon}
                      size={28}
                      color={catObj.color}
                    />
                  </View>
                  <Text
                    style={[styles.catCardTitle, { color: colors.text }]}
                    numberOfLines={2}
                  >
                    {getCategoryLabel(catObj.name)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    );
  }

  // ============================================================================
  // STEP 2: SUB-CATEGORY SELECTION SCREEN
  // ============================================================================
  if (!selectedSubCategory) {
    const subList = SUB_CATEGORIES[selectedCategory] || ["Other"];

    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <StatusBar barStyle="light-content" />

        {/* Orange Sub-Header Banner */}
        <View style={styles.orangeSubHeader}>
          <View style={styles.decorCircleRight} />
          <View style={styles.bannerTopRow}>
            <TouchableOpacity
              style={styles.inlineBackBtn}
              onPress={() => setSelectedCategory(null)}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={20}
                color="#FFFFFF"
              />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>
                {getCategoryLabel(selectedCategory)}
              </Text>
              <Text style={styles.bannerSub}>{t.step2Sub}</Text>
            </View>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>
                {language === "hi" ? "चरण 2 / 3" : "Step 2 / 3"}
              </Text>
            </View>
          </View>
        </View>

        {/* Curved Sheet */}
        <View style={[styles.curvedSheet, { backgroundColor: colors.bg }]}>
          <ScrollView
            contentContainerStyle={[
              styles.subListContainer,
              { paddingBottom: Math.max(insets.bottom + 24, 36) },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.subListCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              {subList.map((sub, idx) => (
                <TouchableOpacity
                  key={sub}
                  style={[
                    styles.subRow,
                    { borderBottomColor: colors.divider },
                    idx === subList.length - 1 && styles.subRowLast,
                  ]}
                  activeOpacity={0.75}
                  onPress={() => setSelectedSubCategory(sub)}
                >
                  <View style={styles.subRowLeft}>
                    <View
                      style={[
                        styles.subBullet,
                        { backgroundColor: colors.softTealBg },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="tag-outline"
                        size={16}
                        color={BRAND_ORANGE}
                      />
                    </View>
                    <Text style={[styles.subRowText, { color: colors.text }]}>
                      {sub}
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={22}
                    color={colors.subText}
                  />
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    );
  }

  // ============================================================================
  // STEP 3: AD DETAILS FORM
  // ============================================================================
  const fuelOptions = isCar ? CAR_FUEL_TYPES : BIKE_FUEL_TYPES;
  const specMeta = getExtraSpecLabelAndPlaceholder();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle="light-content" />

      {/* Orange Sub-Header Banner */}
      <View style={styles.orangeSubHeader}>
        <View style={styles.decorCircleRight} />
        <View style={styles.bannerTopRow}>
          <TouchableOpacity
            style={styles.inlineBackBtn}
            onPress={() => setSelectedSubCategory(null)}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={20}
              color="#FFFFFF"
            />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>{t.step3Title}</Text>
            <Text style={styles.bannerSub}>{t.step3Sub}</Text>
          </View>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>
              {language === "hi" ? "चरण 3 / 3" : "Step 3 / 3"}
            </Text>
          </View>
        </View>
      </View>

      {/* Curved Sheet */}
      <KeyboardAvoidingView
        style={[styles.curvedSheet, { backgroundColor: colors.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom + 28, 42) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Selected Category & Sub-Category Banner */}
          <View
            style={[
              styles.selectedCatBanner,
              {
                backgroundColor: colors.softTealBg,
                borderColor: colors.softTealBorder,
              },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text
                style={[styles.selectedCatLabel, { color: colors.tealText }]}
              >
                {t.selectedCategoryLabel}
              </Text>
              <Text
                style={[styles.selectedCatValue, { color: colors.text }]}
                numberOfLines={1}
              >
                {getCategoryLabel(selectedCategory)} › {selectedSubCategory}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.changeCatBtn,
                { backgroundColor: colors.card, borderColor: colors.tealText },
              ]}
              onPress={() => {
                setSelectedCategory(null);
                setSelectedSubCategory(null);
              }}
            >
              <Text style={[styles.changeCatText, { color: colors.tealText }]}>
                {t.changeBtn}
              </Text>
            </TouchableOpacity>
          </View>

          {/* 1. CARS & BIKES FIELDS */}
          {showVehicleFields && (
            <View
              style={[
                styles.extraCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons
                  name="car-info"
                  size={19}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  {t.vehicleDetails}
                </Text>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.bodyText }]}>
                    {t.yearLabel}
                  </Text>
                  <TextInput
                    style={dynamicInputStyle}
                    placeholder="e.g. 2021"
                    placeholderTextColor={colors.subText}
                    keyboardType="numeric"
                    maxLength={4}
                    value={vehicleYear}
                    onChangeText={setVehicleYear}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.bodyText }]}>
                    {t.kmDrivenLabel}
                  </Text>
                  <TextInput
                    style={dynamicInputStyle}
                    placeholder="e.g. 25000"
                    placeholderTextColor={colors.subText}
                    keyboardType="numeric"
                    value={kmDriven}
                    onChangeText={setKmDriven}
                  />
                </View>
              </View>

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.fuelTypeLabel}
              </Text>
              <View style={styles.chipRow}>
                {fuelOptions.map((fuel) => {
                  const active = fuelType === fuel;
                  return (
                    <TouchableOpacity
                      key={fuel}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: colors.iconBg,
                          borderColor: colors.border,
                        },
                        active && styles.activeChipBtn,
                      ]}
                      onPress={() => setFuelType(fuel)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.bodyText },
                          active && styles.activeChipText,
                        ]}
                      >
                        {fuel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {isCar && (
                <>
                  <Text style={[styles.label, { color: colors.bodyText }]}>
                    {t.transmissionLabel}
                  </Text>
                  <View style={styles.chipRow}>
                    {TRANSMISSIONS.map((trans) => {
                      const active = transmission === trans;
                      return (
                        <TouchableOpacity
                          key={trans}
                          style={[
                            styles.chipBtn,
                            {
                              backgroundColor: colors.iconBg,
                              borderColor: colors.border,
                            },
                            active && styles.activeChipBtn,
                          ]}
                          onPress={() => setTransmission(trans)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: colors.bodyText },
                              active && styles.activeChipText,
                            ]}
                          >
                            {trans}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </View>
          )}

          {/* 2. PROPERTIES FIELDS */}
          {isProperty && (
            <View
              style={[
                styles.extraCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons
                  name="home-city-outline"
                  size={19}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  {t.propertyDetails}
                </Text>
              </View>

              {!isPlot && (
                <>
                  <Text style={[styles.label, { color: colors.bodyText }]}>
                    {t.bedroomsLabel}
                  </Text>
                  <View style={styles.chipRow}>
                    {BHK_OPTIONS.map((opt) => {
                      const active = bhk === opt;
                      return (
                        <TouchableOpacity
                          key={opt}
                          style={[
                            styles.chipBtn,
                            {
                              backgroundColor: colors.iconBg,
                              borderColor: colors.border,
                            },
                            active && styles.activeChipBtn,
                          ]}
                          onPress={() => setBhk(opt)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: colors.bodyText },
                              active && styles.activeChipText,
                            ]}
                          >
                            {opt}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={[styles.label, { color: colors.bodyText }]}>
                    {t.furnishingLabel}
                  </Text>
                  <View style={styles.chipRow}>
                    {FURNISHING_OPTIONS.map((opt) => {
                      const active = furnishing === opt;
                      return (
                        <TouchableOpacity
                          key={opt}
                          style={[
                            styles.chipBtn,
                            {
                              backgroundColor: colors.iconBg,
                              borderColor: colors.border,
                            },
                            active && styles.activeChipBtn,
                          ]}
                          onPress={() => setFurnishing(opt)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: colors.bodyText },
                              active && styles.activeChipText,
                            ]}
                          >
                            {opt}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.areaSqftLabel}
              </Text>
              <TextInput
                style={dynamicInputStyle}
                placeholder="e.g. 1200"
                placeholderTextColor={colors.subText}
                keyboardType="numeric"
                value={areaSqft}
                onChangeText={setAreaSqft}
              />
            </View>
          )}

          {/* 3. JOBS FIELDS */}
          {isJob && (
            <View
              style={[
                styles.extraCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons
                  name="briefcase-outline"
                  size={19}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  {t.jobDetails}
                </Text>
              </View>

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.positionTypeLabel}
              </Text>
              <View style={styles.chipRow}>
                {JOB_TYPES.map((opt) => {
                  const active = jobType === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: colors.iconBg,
                          borderColor: colors.border,
                        },
                        active && styles.activeChipBtn,
                      ]}
                      onPress={() => setJobType(opt)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.bodyText },
                          active && styles.activeChipText,
                        ]}
                      >
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.salaryPeriodLabel}
              </Text>
              <View style={styles.chipRow}>
                {SALARY_PERIODS.map((opt) => {
                  const active = salaryPeriod === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: colors.iconBg,
                          borderColor: colors.border,
                        },
                        active && styles.activeChipBtn,
                      ]}
                      onPress={() => setSalaryPeriod(opt)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.bodyText },
                          active && styles.activeChipText,
                        ]}
                      >
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* 4. MOBILES FIELDS */}
          {isMobile && (
            <View
              style={[
                styles.extraCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons
                  name="cellphone-cog"
                  size={19}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  {t.mobileSpecs}
                </Text>
              </View>

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.ramStorageLabel}
              </Text>
              <TextInput
                style={dynamicInputStyle}
                placeholder="e.g. 8GB RAM / 128GB"
                placeholderTextColor={colors.subText}
                value={ramStorage}
                onChangeText={setRamStorage}
              />

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.conditionLabel}
              </Text>
              <View style={styles.chipRow}>
                {ITEM_CONDITIONS.map((opt) => {
                  const active = condition === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: colors.iconBg,
                          borderColor: colors.border,
                        },
                        active && styles.activeChipBtn,
                      ]}
                      onPress={() => setCondition(opt)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.bodyText },
                          active && styles.activeChipText,
                        ]}
                      >
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* 5. SERVICE FIELDS */}
          {isService && (
            <View
              style={[
                styles.extraCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons
                  name="wrench-outline"
                  size={19}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  {t.serviceDetails}
                </Text>
              </View>

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.experienceLabel}
              </Text>
              <TextInput
                style={dynamicInputStyle}
                placeholder="e.g. 3 Years"
                placeholderTextColor={colors.subText}
                value={experience}
                onChangeText={setExperience}
              />

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.serviceModeLabel}
              </Text>
              <View style={styles.chipRow}>
                {SERVICE_MODES.map((opt) => {
                  const active = serviceMode === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: colors.iconBg,
                          borderColor: colors.border,
                        },
                        active && styles.activeChipBtn,
                      ]}
                      onPress={() => setServiceMode(opt)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.bodyText },
                          active && styles.activeChipText,
                        ]}
                      >
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* 6. GENERAL PRODUCT FIELDS */}
          {isGeneralProduct && (
            <View
              style={[
                styles.extraCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons
                  name="information-outline"
                  size={19}
                  color={BRAND_ORANGE}
                />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  {t.itemDetails}
                </Text>
              </View>

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.conditionLabel}
              </Text>
              <View style={styles.chipRow}>
                {ITEM_CONDITIONS.map((opt) => {
                  const active = condition === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: colors.iconBg,
                          borderColor: colors.border,
                        },
                        active && styles.activeChipBtn,
                      ]}
                      onPress={() => setCondition(opt)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.bodyText },
                          active && styles.activeChipText,
                        ]}
                      >
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: colors.bodyText }]}>
                {specMeta.label}
              </Text>
              <TextInput
                style={dynamicInputStyle}
                placeholder={specMeta.placeholder}
                placeholderTextColor={colors.subText}
                value={extraSpec}
                onChangeText={setExtraSpec}
              />
            </View>
          )}

          {/* Main Listing Form Card */}
          <View
            style={[
              styles.extraCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.label, { color: colors.bodyText }]}>
              {isJob
                ? t.jobTitleLabel
                : isService
                ? t.serviceTitleLabel
                : t.productTitleLabel}
            </Text>
            <TextInput
              style={dynamicInputStyle}
              placeholder={
                isCar
                  ? "e.g. Maruti Suzuki Swift VXi 2021"
                  : isMotorBike
                  ? "e.g. Honda Activa 6G 2022"
                  : isProperty
                  ? "e.g. 2 BHK Flat in Adajan, Surat"
                  : isJob
                  ? "e.g. Delivery Executive Needed"
                  : isService
                  ? "e.g. AC Repair & Servicing at Home"
                  : "e.g. Samsung Galaxy A54 5G"
              }
              placeholderTextColor={colors.subText}
              value={title}
              onChangeText={setTitle}
            />

            <Text style={[styles.label, { color: colors.bodyText }]}>
              {isJob
                ? `${language === "hi" ? "सैलरी" : "Salary"} (₹ / ${salaryPeriod}) *`
                : isService
                ? t.startingPriceLabel
                : t.priceLabel}
            </Text>
            <TextInput
              style={dynamicInputStyle}
              placeholder={isJob ? "e.g. 15000" : "e.g. 18500"}
              placeholderTextColor={colors.subText}
              keyboardType="numeric"
              value={price}
              onChangeText={setPrice}
            />

            <Text style={[styles.label, { color: colors.bodyText }]}>
              {t.cityLabel}
            </Text>
            <TextInput
              style={dynamicInputStyle}
              placeholder="e.g. Surat"
              placeholderTextColor={colors.subText}
              value={city}
              onChangeText={setCity}
            />

            <View style={styles.photoHeaderRow}>
              <Text style={[styles.label, { color: colors.bodyText }]}>
                {t.uploadPhotosLabel} ({images.length}/{MAX_PHOTOS})
              </Text>
              {images.length > 0 && (
                <TouchableOpacity onPress={() => setImages([])}>
                  <Text style={styles.clearAllText}>{t.clearAll}</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.photosGrid}>
              {images.map((uri, index) => (
                <View
                  key={`photo-${index}`}
                  style={[
                    styles.thumbWrapper,
                    {
                      backgroundColor: colors.iconBg,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Image source={{ uri }} style={styles.thumbImg} />
                  <View style={styles.coverBadge}>
                    <Text style={styles.coverBadgeText}>
                      {index === 0 ? "Main" : `#${index + 1}`}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.removePhotoBtn}
                    onPress={() => handleRemoveImage(index)}
                  >
                    <MaterialCommunityIcons
                      name="close"
                      size={14}
                      color="#FFFFFF"
                    />
                  </TouchableOpacity>
                </View>
              ))}

              {images.length < MAX_PHOTOS && (
                <TouchableOpacity
                  style={[
                    styles.addPhotoBox,
                    {
                      borderColor: BRAND_ORANGE,
                      backgroundColor: colors.softTealBg,
                    },
                  ]}
                  activeOpacity={0.75}
                  onPress={handlePickImages}
                >
                  <MaterialCommunityIcons
                    name="camera-plus-outline"
                    size={26}
                    color={BRAND_ORANGE}
                  />
                  <Text
                    style={[styles.addPhotoSub, { color: colors.tealText }]}
                  >
                    {t.addPhoto}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={[styles.label, { color: colors.bodyText }]}>
              {t.sellerPhoneLabel}
            </Text>
            <TextInput
              style={dynamicInputStyle}
              placeholder="e.g. 9876543210"
              placeholderTextColor={colors.subText}
              keyboardType="phone-pad"
              maxLength={10}
              value={sellerPhone}
              onChangeText={setSellerPhone}
            />

            <Text style={[styles.label, { color: colors.bodyText }]}>
              {t.descriptionLabel}
            </Text>
            <TextInput
              style={[dynamicInputStyle, styles.textArea, { marginBottom: 10 }]}
              placeholder={
                language === "hi"
                  ? "प्रोडक्ट की स्थिति या अन्य जानकारी लिखें..."
                  : "Product ki condition, age, ya details likhein..."
              }
              placeholderTextColor={colors.subText}
              multiline
              numberOfLines={4}
              value={description}
              onChangeText={setDescription}
            />

            {/* Live Publish Date, Time & Just Listed Preview */}
            <View
              style={[
                styles.publishMetaBar,
                {
                  backgroundColor: isDark ? colors.iconBg : "#F8FAFC",
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.justListedBadge}>
                <Text style={styles.justListedText}>{t.justListedBadge}</Text>
              </View>
              <Text
                style={[styles.publishTimeText, { color: colors.subText }]}
                numberOfLines={1}
              >
                {formatCurrentDateTime()}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, publishing && { opacity: 0.7 }]}
            activeOpacity={0.85}
            disabled={publishing}
            onPress={handlePublish}
          >
            {publishing ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <MaterialCommunityIcons
                  name="check-circle-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.submitBtnText}>{t.publishAdNow}</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // Seamless Orange Sub-Header Banner
  orangeSubHeader: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 34,
    overflow: "hidden",
    position: "relative",
  },
  decorCircleRight: {
    position: "absolute",
    top: -30,
    right: -35,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  bannerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inlineBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },
  bannerSub: {
    color: "rgba(255, 255, 255, 0.88)",
    fontSize: 12,
    marginTop: 2,
  },
  stepPill: {
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  stepPillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },

  // Curved Sheet
  curvedSheet: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -22,
    overflow: "hidden",
  },

  // Step 1: Category Grid
  catGridContainer: { padding: 14 },
  catGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  catCard: {
    width: "48.2%",
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  catIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  catCardTitle: {
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },

  // Step 2: Sub-Category List
  subListContainer: { padding: 14 },
  subListCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  subRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 15,
    borderBottomWidth: 1,
  },
  subRowLast: {
    borderBottomWidth: 0,
  },
  subRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  subBullet: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  subRowText: {
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },

  // Step 3: Form
  content: { padding: 14 },
  selectedCatBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  selectedCatLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  selectedCatValue: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 2,
  },
  changeCatBtn: {
    borderWidth: 1.2,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
  },
  changeCatText: {
    fontSize: 12,
    fontWeight: "700",
  },

  // Conditional Category Extra Fields Card
  extraCard: {
    borderRadius: 18,
    padding: 15,
    marginBottom: 14,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  twoColRow: {
    flexDirection: "row",
    gap: 10,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  chipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: 1,
  },
  activeChipBtn: {
    backgroundColor: BRAND_ORANGE,
    borderColor: BRAND_ORANGE,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  activeChipText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },

  label: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
    fontSize: 14,
  },
  textArea: { height: 92, textAlignVertical: "top" },
  photoHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#DC2626",
  },
  photosGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
  },
  thumbWrapper: {
    width: 86,
    height: 86,
    borderRadius: 14,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
  },
  thumbImg: {
    width: "100%",
    height: "100%",
  },
  coverBadge: {
    position: "absolute",
    bottom: 5,
    left: 5,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  coverBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  removePhotoBtn: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.68)",
    alignItems: "center",
    justifyContent: "center",
  },
  addPhotoBox: {
    width: 86,
    height: 86,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  addPhotoSub: {
    fontSize: 11,
    fontWeight: "700",
  },
  publishMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  justListedBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  justListedText: {
    color: "#15803D",
    fontSize: 10,
    fontWeight: "800",
  },
  publishTimeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND_ORANGE,
    paddingVertical: 15,
    borderRadius: 28,
    marginTop: 4,
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
});