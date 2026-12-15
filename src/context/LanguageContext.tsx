import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";
import { Category } from "../data/adsStore";

export type AppLanguage = "en" | "hi";

const LANGUAGE_STORAGE_KEY = "@scout_app_language";

const CATEGORY_LABELS_HI: Record<Category, string> = {
  Cars: "कारें",
  Properties: "प्रॉपर्टी",
  Mobiles: "मोबाइल",
  Jobs: "नौकरियां",
  Fashion: "फ़ैशन",
  Books: "किताबें",
  "Sports & Hobbies": "खेल और शौक",
  Bikes: "बाइक",
  "Electronics & Appliances": "इलेक्ट्रॉनिक्स",
  Furniture: "फ़र्नीचर",
  Service: "सर्विस",
};

const TRANSLATIONS = {
  en: {
    // Navigation & Headers
    navHome: "Home",
    navChats: "Chats",
    navSell: "Sell",
    navMyAds: "My Ads",
    navAccount: "Account",
    postNewAdHeader: "Post New Ad",
    productDetailsHeader: "Product Details",
    chatsHeader: "Chats",
    myAdsHeader: "My Ads",

    // Offline Screen
    connectionRequired: "Connection Required",
    connectionSub: "Internet access is required to use the app",
    noInternetTitle: "No Internet Connection",
    offlineDesc:
      "Please turn ON your Mobile Data or Wi-Fi. Scout app will open automatically once connected.",
    tryAgain: "Try Again",

    // Home Screen
    searchPlaceholder: 'Search "Cars", Mobiles, Bikes...',
    showingWishlist: "Showing Wishlist",
    showAll: "Show All",
    allCategory: "All",
    justListedBadge: "✨ JUST LISTED",
    soldBadge: "SOLD",
    viewsWord: "Views",
    viewWord: "View",
    likesWord: "Likes",
    likeWord: "Like",
    noAdsWishlist: "No ads saved in your wishlist yet.",
    noAdsLocation: "No ads found in this category/location.",
    seeAllAds: "View All Ads",
    categoriesTitle: "Categories",
    showAdsBtn: "Show Ads",
    haveSimilarItem: "Have a similar item?",
    sellNow: "Sell Now ›",

    // Voice & Notifications & Location Modals
    voiceListening: "🎙️ Listening... Speak now",
    voiceSearchTitle: "🎙️ Voice Search",
    micAllowed: "Mic Allowed",
    voicePromptPlaceholder: "Tap a voice phrase below to test live typing...",
    voiceSubHint: "Spoken words will type live into the search box:",
    voiceCloseBtn: "Done / Close",
    notificationsTitle: "Notifications",
    newBadge: "New",
    markAllRead: "Mark all read",
    welcomeScoutTitle: "Welcome to Scout",
    welcomeScoutDesc:
      "Alerts for new ads, offers, and chat messages will appear here and as pop-ups on your phone.",
    closeBtn: "Close",
    selectLocationTitle: "Select Location",
    searchLocationPlaceholder: "Search city, area or neighbourhood",
    useCurrentLocation: "Use current location",
    detectingGps: "Detecting GPS location...",
    matchingCities: "MATCHING CITIES",
    chooseState: "CHOOSE STATE",
    allInIndia: "All in India",

    // Post Ad Screen
    step1Title: "What are you offering?",
    step1Sub: "Select a category to list your item",
    step2Sub: "Select a sub-category",
    step3Title: "Include Some Details",
    step3Sub: "Enter accurate item details and photos",
    selectedCategoryLabel: "SELECTED CATEGORY",
    changeBtn: "Change",
    vehicleDetails: "Vehicle Details",
    propertyDetails: "Property Details",
    jobDetails: "Job Details",
    mobileSpecs: "Mobile Specs",
    serviceDetails: "Service Details",
    itemDetails: "Item Details",
    yearLabel: "Year *",
    kmDrivenLabel: "KM Driven *",
    fuelTypeLabel: "Fuel Type *",
    transmissionLabel: "Transmission *",
    bedroomsLabel: "Bedrooms (BHK) *",
    furnishingLabel: "Furnishing *",
    areaSqftLabel: "Area (sq.ft.) *",
    positionTypeLabel: "Position Type *",
    salaryPeriodLabel: "Salary Period *",
    ramStorageLabel: "RAM & Storage (Optional)",
    conditionLabel: "Condition *",
    experienceLabel: "Experience (Optional)",
    serviceModeLabel: "Service Mode *",
    jobTitleLabel: "Job Title *",
    serviceTitleLabel: "Service Title *",
    productTitleLabel: "Product Title *",
    startingPriceLabel: "Starting Price (₹) *",
    priceLabel: "Price (₹) *",
    cityLabel: "City *",
    uploadPhotosLabel: "Upload Photos",
    clearAll: "Clear All",
    addPhoto: "Add Photo",
    sellerPhoneLabel: "Seller Phone Number (For Direct Calls)",
    descriptionLabel: "Description",
    publishAdNow: "Publish Ad Now",

    // Listing Detail Screen
    productNotFound: "Product not found.",
    goBack: "Go Back",
    photosZoomHint: "Tap any photo for Full Screen & Zoom",
    itemSoldPill: "ITEM SOLD",
    yourAdPill: "Your Ad",
    localDealPill: "Local Deal",
    verifiedSellerBadge: "Verified Seller",
    postedLabel: "Posted:",
    descriptionHeading: "Description",
    sellerInfoHeading: "Seller Info",
    youSeller: "You (Seller)",
    memberSince: "Member since",
    followers: "Followers",
    following: "Following",
    soldSellerNote: "This item has been marked as Sold by the seller.",
    chatWithSeller: "Chat with Seller",
    followBtn: "Follow",
    followingBtn: "Following",
    editInMyAds: "Edit / Mark Sold in My Ads",
    soldBottomBanner: "Item Already Sold — Chat & Call Disabled",
    manageMyAd: "Manage My Ad",
    chatBtn: "Chat",
    callSellerBtn: "Call Seller",
    whatsappShare: "Share on WhatsApp",
    rateSellerTitle: "Rate Seller",
    submitRating: "Submit Rating",

    // My Ads Screen
    myAdsSubBanner: "Manage your listings, edit prices & track views",
    activeTabLabel: "Active",
    soldTabLabel: "Sold",
    noMyAdsTitle: "No ads posted yet",
    noMyAdsSub: "Start selling your items for free in your city.",
    postFirstAdBtn: "Post Your First Ad",
    editPriceBtn: "Edit Price",
    markSoldBtn: "Mark Sold",
    publishNowBtn: "Publish Now",
    deleteAdBtn: "Delete",
    editPriceModalTitle: "Update Ad Price",
    newPriceLabel: "New Price (₹) *",
    markSoldModalTitle: "Who bought this item?",
    selectBuyerSub: "Select a buyer or enter buyer's name:",
    customBuyerPlaceholder: "Enter buyer name...",
    confirmSoldBtn: "Confirm Sold",
    soldToPrefix: "Sold to:",

    // Chats & Chat Thread Screen
    chatsSubBanner: "Negotiate deals & message buyers/sellers live",
    filterAllChats: "All",
    filterBuying: "Buying",
    filterSelling: "Selling",
    noChatsTitle: "No conversations yet",
    noChatsSub: "Tap Chat or Make Offer on any ad to start talking.",
    onlineLabel: "Online",
    offlineLabel: "Offline",
    typeMessagePlaceholder: "Type a message...",
    offerCardHeader: "PRICE OFFER",
    acceptOfferBtn: "Accept Offer",
    counterOfferBtn: "Counter",
    quickReply1: "Is it still available?",
    quickReply2: "What is your final price?",
    quickReply3: "Please share your location",
    quickReply4: "I can pick it up today",

    // Account Screen
    myAccount: "My Account",
    editProfile: "Edit Profile",
    myAds: "My Ads",
    wishlist: "Wishlist",
    activeChats: "Active Chats",
    myWishlistTitle: "My Wishlist",
    wishlistSavedSub: "View saved ads",
    myAdsSub: "View and manage your posted ads",
    myChatsTitle: "My Chats",
    myChatsSub: "Messages with buyers and sellers",
    sellSomething: "Sell Something",
    sellSomethingSub: "Post a new product or service",
    languageTitle: "App Language",
    settingsTitle: "Settings",
    helpSupport: "Help & Support",
    helpSupportSub: "FAQs, safety tips and contact support",
    logout: "Logout",
    logoutConfirm: "Are you sure you want to logout?",
    selectLanguage: "Select Language",
    chooseLanguageSub: "Choose your preferred language across the app",
    appTheme: "App Theme",
    appThemeSub: "Choose Light or Dark mode",
    light: "Light",
    dark: "Dark",
    pushNotif: "Push Notifications",
    pushNotifSub: "Alerts for new chat messages and ad updates",
    showPhone: "Show Phone on Ads",
    showPhoneSub: "Buyers will see your phone number",
    done: "Done",
    saveChanges: "Save Changes",
    cancel: "Cancel",
    wishlistEmptyTitle: "Wishlist is empty",
    wishlistEmptySub: "Tap the heart icon on any ad you like to save it here.",
    exploreAds: "Explore Ads",
  },
  hi: {
    // Navigation & Headers
    navHome: "होम",
    navChats: "चैट",
    navSell: "बेचें",
    navMyAds: "मेरे विज्ञापन",
    navAccount: "अकाउंट",
    postNewAdHeader: "नया विज्ञापन पोस्ट करें",
    productDetailsHeader: "प्रोडक्ट विवरण",
    chatsHeader: "चैट",
    myAdsHeader: "मेरे विज्ञापन",

    // Offline Screen
    connectionRequired: "इंटरनेट कनेक्शन ज़रूरी है",
    connectionSub: "ऐप इस्तेमाल करने के लिए इंटरनेट चालू होना ज़रूरी है",
    noInternetTitle: "इंटरनेट कनेक्शन नहीं है",
    offlineDesc:
      "कृपया अपना मोबाइल डेटा या वाई-फ़ाई चालू करें। इंटरनेट चालू होते ही Scout ऐप अपने आप खुल जाएगा।",
    tryAgain: "पुनः प्रयास करें",

    // Home Screen
    searchPlaceholder: '"कार", मोबाइल, बाइक खोजें...',
    showingWishlist: "विशलिस्ट दिख रही है",
    showAll: "सभी दिखाएं",
    allCategory: "सभी",
    justListedBadge: "✨ नया लिस्टेड",
    soldBadge: "बिक गया",
    viewsWord: "व्यूज़",
    viewWord: "व्यू",
    likesWord: "लाइक्स",
    likeWord: "लाइक",
    noAdsWishlist: "अभी आपकी विशलिस्ट में कोई विज्ञापन सेव नहीं है।",
    noAdsLocation: "इस कैटेगरी या शहर में कोई विज्ञापन नहीं मिला।",
    seeAllAds: "सभी विज्ञापन देखें",
    categoriesTitle: "कैटेगरी",
    showAdsBtn: "विज्ञापन देखें",
    haveSimilarItem: "क्या आपके पास ऐसा सामान है?",
    sellNow: "अभी बेचें ›",

    // Voice & Notifications & Location Modals
    voiceListening: "🎙️ सुन रहा हूँ... बोलिए",
    voiceSearchTitle: "🎙️ वॉइस सर्च",
    micAllowed: "माइक चालू",
    voicePromptPlaceholder: "लाइव टाइपिंग देखने के लिए नीचे किसी विकल्प पर टैप करें...",
    voiceSubHint: "बोले गए शब्द सर्च बॉक्स में लाइव टाइप होंगे:",
    voiceCloseBtn: "ठीक है / बंद करें",
    notificationsTitle: "नोटिफिकेशन",
    newBadge: "नया",
    markAllRead: "सभी पढ़ा हुआ मार्क करें",
    welcomeScoutTitle: "Scout में आपका स्वागत है",
    welcomeScoutDesc:
      "नए विज्ञापनों, ऑफ़र और चैट मैसेज के अलर्ट आपको यहाँ और फ़ोन स्क्रीन पर पॉप-अप में मिलेंगे।",
    closeBtn: "बंद करें",
    selectLocationTitle: "लोकेशन चुनें",
    searchLocationPlaceholder: "शहर या एरिया खोजें",
    useCurrentLocation: "वर्तमान GPS लोकेशन चुनें",
    detectingGps: "GPS लोकेशन खोजी जा रही है...",
    matchingCities: "मिलते-जुलते शहर",
    chooseState: "राज्य चुनें",
    allInIndia: "पूरे भारत में",

    // Post Ad Screen
    step1Title: "आप क्या बेचना चाहते हैं?",
    step1Sub: "बेचने के लिए अपनी कैटेगरी चुनें",
    step2Sub: "सब-कैटेगरी चुनें",
    step3Title: "विज्ञापन की जानकारी भरें",
    step3Sub: "प्रोडक्ट की सही जानकारी और फ़ोटो डालें",
    selectedCategoryLabel: "चुनी गई कैटेगरी",
    changeBtn: "बदलें",
    vehicleDetails: "वाहन का विवरण",
    propertyDetails: "प्रॉपर्टी का विवरण",
    jobDetails: "नौकरी का विवरण",
    mobileSpecs: "मोबाइल स्पेसिफिकेशन",
    serviceDetails: "सर्विस का विवरण",
    itemDetails: "सामान का विवरण",
    yearLabel: "मॉडल वर्ष (Year) *",
    kmDrivenLabel: "कितने KM चला है *",
    fuelTypeLabel: "ईंधन का प्रकार *",
    transmissionLabel: "ट्रांसमिशन *",
    bedroomsLabel: "बेडरूम (BHK) *",
    furnishingLabel: "फर्निशिंग *",
    areaSqftLabel: "क्षेत्रफल (sq.ft.) *",
    positionTypeLabel: "नौकरी का प्रकार *",
    salaryPeriodLabel: "सैलरी अवधि *",
    ramStorageLabel: "RAM और स्टोरेज (वैकल्पिक)",
    conditionLabel: "स्थिति (Condition) *",
    experienceLabel: "अनुभव (वैकल्पिक)",
    serviceModeLabel: "सर्विस का तरीका *",
    jobTitleLabel: "नौकरी का शीर्षक *",
    serviceTitleLabel: "सर्विस का शीर्षक *",
    productTitleLabel: "प्रोडक्ट का नाम *",
    startingPriceLabel: "शुरुआती कीमत (₹) *",
    priceLabel: "कीमत (₹) *",
    cityLabel: "शहर *",
    uploadPhotosLabel: "फ़ोटो अपलोड करें",
    clearAll: "सभी हटाएं",
    addPhoto: "फ़ोटो जोड़ें",
    sellerPhoneLabel: "विक्रेता का फ़ोन नंबर (सीधे कॉल के लिए)",
    descriptionLabel: "विवरण (Description)",
    publishAdNow: "विज्ञापन अभी पब्लिश करें",

    // Listing Detail Screen
    productNotFound: "प्रोडक्ट नहीं मिला।",
    goBack: "वापस जाएं",
    photosZoomHint: "फुल स्क्रीन और ज़ूम देखने के लिए फ़ोटो पर क्लिक करें",
    itemSoldPill: "बिक चुका है",
    yourAdPill: "आपका विज्ञापन",
    localDealPill: "लोकल डील",
    verifiedSellerBadge: "वेरिफाइड विक्रेता",
    postedLabel: "पोस्ट किया गया:",
    descriptionHeading: "विवरण",
    sellerInfoHeading: "विक्रेता की जानकारी",
    youSeller: "आप (विक्रेता)",
    memberSince: "सदस्य बने",
    followers: "फॉलोअर्स",
    following: "फॉलोइंग",
    soldSellerNote: "यह सामान विक्रेता द्वारा बिका हुआ मार्क किया जा चुका है।",
    chatWithSeller: "विक्रेता से चैट करें",
    followBtn: "फ़ॉलो करें",
    followingBtn: "फ़ॉलो कर रहे हैं",
    editInMyAds: "मेरे विज्ञापन में एडिट / सोल्ड मार्क करें",
    soldBottomBanner: "सामान बिक चुका है — चैट और कॉल बंद हैं",
    manageMyAd: "मेरा विज्ञापन मैनेज करें",
    chatBtn: "चैट",
    callSellerBtn: "कॉल करें",
    whatsappShare: "WhatsApp पर शेयर करें",
    rateSellerTitle: "विक्रेता को रेटिंग दें",
    submitRating: "रेटिंग सबमिट करें",

    // My Ads Screen
    myAdsSubBanner: "अपने विज्ञापन मैनेज करें, कीमत बदलें और व्यूज़ देखें",
    activeTabLabel: "सक्रिय (Active)",
    soldTabLabel: "बिक चुके (Sold)",
    noMyAdsTitle: "अभी कोई विज्ञापन पोस्ट नहीं किया है",
    noMyAdsSub: "अपने शहर में मुफ्त में सामान बेचना शुरू करें।",
    postFirstAdBtn: "पहला विज्ञापन पोस्ट करें",
    editPriceBtn: "कीमत बदलें",
    markSoldBtn: "बिका हुआ मार्क करें",
    publishNowBtn: "अभी पब्लिश करें",
    deleteAdBtn: "हटाएं",
    editPriceModalTitle: "विज्ञापन की कीमत बदलें",
    newPriceLabel: "नई कीमत (₹) *",
    markSoldModalTitle: "यह सामान किसने खरीदा?",
    selectBuyerSub: "खरीदार चुनें या नीचे नाम लिखें:",
    customBuyerPlaceholder: "खरीदार का नाम लिखें...",
    confirmSoldBtn: "बिका हुआ कन्फ़र्म करें",
    soldToPrefix: "खरीदार:",

    // Chats & Chat Thread Screen
    chatsSubBanner: "खरीदारों और विक्रेताओं से लाइव बात करें",
    filterAllChats: "सभी",
    filterBuying: "खरीदना (Buying)",
    filterSelling: "बेचना (Selling)",
    noChatsTitle: "अभी कोई चैट नहीं है",
    noChatsSub: "बात शुरू करने के लिए किसी विज्ञापन पर चैट या ऑफ़र दबाएं।",
    onlineLabel: "ऑनलाइन",
    offlineLabel: "ऑफ़लाइन",
    typeMessagePlaceholder: "मैसेज लिखें...",
    offerCardHeader: "प्राइस ऑफ़र (OFFER)",
    acceptOfferBtn: "ऑफ़र स्वीकार करें",
    counterOfferBtn: "नया दाम दें",
    quickReply1: "क्या यह अभी उपलब्ध है?",
    quickReply2: "अंतिम कीमत क्या होगी?",
    quickReply3: "कृपया अपनी लोकेशन भेजें",
    quickReply4: "मैं आज ही आकर ले सकता हूँ",

    // Account Screen
    myAccount: "मेरा अकाउंट",
    editProfile: "प्रोफ़ाइल बदलें",
    myAds: "मेरे विज्ञापन",
    wishlist: "विशलिस्ट",
    activeChats: "सक्रिय चैट",
    myWishlistTitle: "मेरी विशलिस्ट",
    wishlistSavedSub: "सेव किए गए विज्ञापन देखें",
    myAdsSub: "अपने पोस्ट किए गए विज्ञापन देखें और मैनेज करें",
    myChatsTitle: "मेरी चैट",
    myChatsSub: "खरीदारों और विक्रेताओं के साथ संदेश",
    sellSomething: "कुछ बेचें",
    sellSomethingSub: "नया प्रोडक्ट या सर्विस पोस्ट करें",
    languageTitle: "ऐप की भाषा (Language)",
    settingsTitle: "सेटिंग्स",
    helpSupport: "सहायता और सपोर्ट",
    helpSupportSub: "सवाल-जवाब, सुरक्षा सुझाव और सपोर्ट",
    logout: "लॉगआउट",
    logoutConfirm: "क्या आप सच में लॉगआउट करना चाहते हैं?",
    selectLanguage: "भाषा चुनें (Select Language)",
    chooseLanguageSub: "पूरे ऐप के लिए अपनी पसंद की भाषा चुनें",
    appTheme: "ऐप थीम",
    appThemeSub: "लाइट या डार्क मोड चुनें",
    light: "लाइट",
    dark: "डार्क",
    pushNotif: "पुश नोटिफिकेशन",
    pushNotifSub: "नए चैट मैसेज और विज्ञापन अपडेट के अलर्ट",
    showPhone: "विज्ञापनों पर फ़ोन दिखाएं",
    showPhoneSub: "खरीदारों को आपका फ़ोन नंबर दिखेगा",
    done: "ठीक है",
    saveChanges: "बदलाव सेव करें",
    cancel: "रद्द करें",
    wishlistEmptyTitle: "विशलिस्ट खाली है",
    wishlistEmptySub: "जो विज्ञापन आपको पसंद आएं उन्हें हार्ट आइकन पर टैप करके सेव करें।",
    exploreAds: "विज्ञापन देखें",
  },
};

export type TranslationKeys = typeof TRANSLATIONS.en;

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  t: TranslationKeys;
  getCategoryLabel: (cat: Category | "All") => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: "en",
  setLanguage: async () => {},
  t: TRANSLATIONS.en,
  getCategoryLabel: (cat) => cat,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>("en");

  useEffect(() => {
    AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .then((saved) => {
        if (saved === "en" || saved === "hi") {
          setLanguageState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback(async (lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {}
  }, []);

  const getCategoryLabel = useCallback(
    (cat: Category | "All"): string => {
      if (cat === "All") {
        return language === "hi" ? "सभी" : "All";
      }
      if (language === "hi") {
        return CATEGORY_LABELS_HI[cat] || cat;
      }
      return cat;
    },
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t: TRANSLATIONS[language],
        getCategoryLabel,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}