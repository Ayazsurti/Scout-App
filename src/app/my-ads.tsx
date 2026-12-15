import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomNav from "../components/BottomNav";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import {
  AdItem,
  getMyAds,
  markAdAsSoldWithBuyer,
  publishAdById,
  SAMPLE_BUYERS,
  syncAdsFromServer,
} from "../data/adsStore";
import { supabase } from "../lib/supabase";

const BRAND_ORANGE = "#E64A00";

export default function MyAdsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, getCategoryLabel, language } = useLanguage();

  const [myAds, setMyAds] = useState<AdItem[]>(() => getMyAds());
  const [activeFilter, setActiveFilter] = useState<"active" | "sold">("active");

  // Edit Price Modal States
  const [priceModalVisible, setPriceModalVisible] = useState(false);
  const [editingAd, setEditingAd] = useState<AdItem | null>(null);
  const [newPriceInput, setNewPriceInput] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);

  // Mark Sold Modal States
  const [soldModalVisible, setSoldModalVisible] = useState(false);
  const [sellingAd, setSellingAd] = useState<AdItem | null>(null);
  const [customBuyerName, setCustomBuyerName] = useState("");

  const refreshMyAds = useCallback(async () => {
    setMyAds([...getMyAds()]);
    await syncAdsFromServer();
    setMyAds([...getMyAds()]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshMyAds();
    }, [refreshMyAds])
  );

  const openEditPriceModal = (ad: AdItem) => {
    const numericOnly = ad.price.replace(/[^0-9]/g, "");
    setEditingAd(ad);
    setNewPriceInput(numericOnly);
    setPriceModalVisible(true);
  };

  const handleSaveNewPrice = async () => {
    if (!editingAd || savingPrice) return;
    const digits = newPriceInput.replace(/[^0-9]/g, "");
    if (!digits || Number(digits) <= 0) {
      Alert.alert(
        language === "hi" ? "सही कीमत लिखें" : "Invalid Price",
        language === "hi"
          ? "कृपया नई कीमत (₹) दर्ज करें।"
          : "Kripya nayi price (₹) darj karein."
      );
      return;
    }

    const formattedPrice = `₹${Number(digits).toLocaleString("en-IN")}`;
    setSavingPrice(true);
    try {
      setMyAds((prev) =>
        prev.map((item) =>
          item.id === editingAd.id ? { ...item, price: formattedPrice } : item
        )
      );

      await supabase
        .from("ads")
        .update({ price: formattedPrice })
        .eq("id", String(editingAd.id));

      await syncAdsFromServer();
      setMyAds([...getMyAds()]);
      setPriceModalVisible(false);
    } catch {
      Alert.alert("Error", "Price update nahi ho saki.");
    } finally {
      setSavingPrice(false);
    }
  };

  const openMarkSoldModal = (ad: AdItem) => {
    setSellingAd(ad);
    setCustomBuyerName("");
    setSoldModalVisible(true);
  };

  const confirmSoldToBuyer = (buyerName: string) => {
    if (!sellingAd) return;
    const finalBuyer = buyerName.trim() || "Scout Buyer";
    markAdAsSoldWithBuyer(sellingAd.id, finalBuyer);
    setMyAds([...getMyAds()]);
    setSoldModalVisible(false);
    setSellingAd(null);
  };

  const handleDeleteAd = (ad: AdItem) => {
    Alert.alert(
      t.deleteAdBtn,
      language === "hi"
        ? `क्या आप "${ad.title}" को हमेशा के लिए हटाना चाहते हैं?`
        : `Kya aap "${ad.title}" ko hamesha ke liye delete karna chahte hain?`,
      [
        { text: t.cancel, style: "cancel" },
        {
          text: t.deleteAdBtn,
          style: "destructive",
          onPress: async () => {
            setMyAds((prev) => prev.filter((item) => item.id !== ad.id));
            await supabase.from("ads").delete().eq("id", String(ad.id));
            await syncAdsFromServer();
            setMyAds([...getMyAds()]);
          },
        },
      ]
    );
  };

  const filteredList = myAds.filter((item) =>
    activeFilter === "sold" ? Boolean(item.isSold) : !item.isSold
  );

  const activeCount = myAds.filter((a) => !a.isSold).length;
  const soldCount = myAds.filter((a) => Boolean(a.isSold)).length;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle="light-content" />

      {/* Orange Banner */}
      <View style={styles.orangeBanner}>
        <Text style={styles.bannerSub}>{t.myAdsSubBanner}</Text>

        {/* Active / Sold Filter Tabs */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[
              styles.tabPill,
              activeFilter === "active" && styles.tabPillActive,
            ]}
            onPress={() => setActiveFilter("active")}
          >
            <Text
              style={[
                styles.tabText,
                activeFilter === "active" && styles.tabTextActive,
              ]}
            >
              {t.activeTabLabel} ({activeCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabPill,
              activeFilter === "sold" && styles.tabPillActive,
            ]}
            onPress={() => setActiveFilter("sold")}
          >
            <Text
              style={[
                styles.tabText,
                activeFilter === "sold" && styles.tabTextActive,
              ]}
            >
              {t.soldTabLabel} ({soldCount})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Curved Content Sheet */}
      <View style={[styles.curvedSheet, { backgroundColor: colors.bg }]}>
        <FlatList
          data={filteredList}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            padding: 14,
            paddingBottom: 28,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="tag-off-outline"
                size={52}
                color={colors.subText}
              />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {t.noMyAdsTitle}
              </Text>
              <Text style={[styles.emptySub, { color: colors.subText }]}>
                {t.noMyAdsSub}
              </Text>
              <TouchableOpacity
                style={styles.postBtn}
                onPress={() => router.push("/post-ad")}
              >
                <MaterialCommunityIcons name="plus" size={18} color="#FFFFFF" />
                <Text style={styles.postBtnText}>{t.postFirstAdBtn}</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => {
            const views = Number(item.viewsCount ?? item.views_count ?? 0);
            const likes = Number(item.likesCount ?? item.likes_count ?? 0);

            return (
              <View
                style={[
                  styles.adCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.cardTopRow}
                  activeOpacity={0.85}
                  onPress={() =>
                    router.push({
                      pathname: "/listing/[id]",
                      params: { id: item.id },
                    })
                  }
                >
                  <Image source={{ uri: item.image }} style={styles.adThumb} />

                  <View style={styles.adInfo}>
                    <View style={styles.priceBadgeRow}>
                      <Text
                        style={[styles.adPrice, { color: colors.tealText }]}
                      >
                        {item.price}
                      </Text>

                      {item.isSold ? (
                        <View style={styles.soldPill}>
                          <Text style={styles.soldPillText}>{t.soldBadge}</Text>
                        </View>
                      ) : (
                        <View style={styles.livePill}>
                          <Text style={styles.livePillText}>LIVE</Text>
                        </View>
                      )}
                    </View>

                    <Text
                      style={[styles.adTitle, { color: colors.text }]}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>

                    <Text
                      style={[styles.adMeta, { color: colors.subText }]}
                      numberOfLines={1}
                    >
                      📍 {item.city} • {getCategoryLabel(item.category)}
                    </Text>

                    {/* Seller Analytics Strip: Live Views & Likes */}
                    <View style={styles.statsChipRow}>
                      <View
                        style={[
                          styles.statBadge,
                          { backgroundColor: colors.softTealBg },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name="eye-outline"
                          size={13}
                          color={BRAND_ORANGE}
                        />
                        <Text
                          style={[
                            styles.statBadgeText,
                            { color: colors.tealText },
                          ]}
                        >
                          {views} {views === 1 ? t.viewWord : t.viewsWord}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.statBadge,
                          { backgroundColor: "#FEF2F2" },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name="heart"
                          size={13}
                          color="#DC2626"
                        />
                        <Text
                          style={[styles.statBadgeText, { color: "#DC2626" }]}
                        >
                          {likes} {likes === 1 ? t.likeWord : t.likesWord}
                        </Text>
                      </View>
                    </View>

                    {item.isSold && item.soldToBuyer && (
                      <Text style={styles.soldToText}>
                        {t.soldToPrefix} {item.soldToBuyer}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>

                {/* Action Buttons */}
                <View
                  style={[
                    styles.actionRow,
                    { borderTopColor: colors.divider },
                  ]}
                >
                  {!item.isPublished && (
                    <TouchableOpacity
                      style={[
                        styles.actionChip,
                        {
                          backgroundColor: colors.softTealBg,
                          borderColor: BRAND_ORANGE,
                        },
                      ]}
                      onPress={() => {
                        publishAdById(item.id);
                        setMyAds([...getMyAds()]);
                      }}
                    >
                      <Text
                        style={[
                          styles.actionChipText,
                          { color: colors.tealText },
                        ]}
                      >
                        {t.publishNowBtn}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {!item.isSold && (
                    <>
                      <TouchableOpacity
                        style={[
                          styles.actionChip,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                          },
                        ]}
                        onPress={() => openEditPriceModal(item)}
                      >
                        <MaterialCommunityIcons
                          name="tag-edit-outline"
                          size={15}
                          color={BRAND_ORANGE}
                        />
                        <Text
                          style={[
                            styles.actionChipText,
                            { color: colors.text },
                          ]}
                        >
                          {t.editPriceBtn}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.actionChip,
                          {
                            backgroundColor: "#DCFCE7",
                            borderColor: "#86EFAC",
                          },
                        ]}
                        onPress={() => openMarkSoldModal(item)}
                      >
                        <MaterialCommunityIcons
                          name="check-circle-outline"
                          size={15}
                          color="#15803D"
                        />
                        <Text
                          style={[
                            styles.actionChipText,
                            { color: "#15803D" },
                          ]}
                        >
                          {t.markSoldBtn}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.deleteIconBtn,
                      { backgroundColor: colors.logoutBg },
                    ]}
                    onPress={() => handleDeleteAd(item)}
                  >
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={17}
                      color="#DC2626"
                    />
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      </View>

      <BottomNav activeTab="my-ads" />

      {/* Edit Price Modal */}
      <Modal
        visible={priceModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPriceModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {t.editPriceModalTitle}
              </Text>
              <TouchableOpacity onPress={() => setPriceModalVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={22}
                  color={colors.subText}
                />
              </TouchableOpacity>
            </View>

            {editingAd && (
              <Text
                style={[styles.modalSubTitle, { color: colors.bodyText }]}
                numberOfLines={1}
              >
                {editingAd.title} ({editingAd.price})
              </Text>
            )}

            <Text style={[styles.inputLabel, { color: colors.bodyText }]}>
              {t.newPriceLabel}
            </Text>
            <View
              style={[
                styles.priceInputWrap,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: BRAND_ORANGE,
                },
              ]}
            >
              <Text style={styles.rupeeSign}>₹</Text>
              <TextInput
                style={[styles.priceInput, { color: colors.text }]}
                value={newPriceInput}
                onChangeText={setNewPriceInput}
                keyboardType="numeric"
                placeholder="e.g. 15000"
                placeholderTextColor={colors.subText}
              />
            </View>

            <TouchableOpacity
              style={styles.primaryModalBtn}
              disabled={savingPrice}
              onPress={handleSaveNewPrice}
            >
              {savingPrice ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.primaryModalBtnText}>{t.saveChanges}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Mark Sold Modal */}
      <Modal
        visible={soldModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSoldModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom + 12, 20),
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {t.markSoldModalTitle}
              </Text>
              <TouchableOpacity onPress={() => setSoldModalVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={22}
                  color={colors.subText}
                />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalSubTitle, { color: colors.subText }]}>
              {t.selectBuyerSub}
            </Text>

            <View style={styles.buyerChipsWrap}>
              {SAMPLE_BUYERS.slice(0, 5).map((b) => (
                <TouchableOpacity
                  key={b.id}
                  style={[
                    styles.buyerChip,
                    {
                      backgroundColor: colors.softTealBg,
                      borderColor: colors.softTealBorder,
                    },
                  ]}
                  onPress={() => confirmSoldToBuyer(b.name)}
                >
                  <Text
                    style={[styles.buyerChipText, { color: colors.tealText }]}
                  >
                    {b.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[
                styles.customBuyerInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={customBuyerName}
              onChangeText={setCustomBuyerName}
              placeholder={t.customBuyerPlaceholder}
              placeholderTextColor={colors.subText}
            />

            <TouchableOpacity
              style={styles.primaryModalBtn}
              onPress={() => confirmSoldToBuyer(customBuyerName)}
            >
              <Text style={styles.primaryModalBtnText}>{t.confirmSoldBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  orangeBanner: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 32,
  },
  bannerSub: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12.5,
    marginBottom: 12,
  },
  tabRow: {
    flexDirection: "row",
    gap: 10,
  },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  tabPillActive: {
    backgroundColor: "#FFFFFF",
  },
  tabText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  tabTextActive: {
    color: BRAND_ORANGE,
    fontWeight: "800",
  },
  curvedSheet: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -20,
    overflow: "hidden",
  },
  adCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: "row",
    gap: 12,
  },
  adThumb: {
    width: 92,
    height: 92,
    borderRadius: 14,
    backgroundColor: "#E5E7EB",
  },
  adInfo: {
    flex: 1,
  },
  priceBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  adPrice: {
    fontSize: 17,
    fontWeight: "800",
  },
  livePill: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  livePillText: {
    color: "#15803D",
    fontSize: 10,
    fontWeight: "900",
  },
  soldPill: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  soldPillText: {
    color: "#DC2626",
    fontSize: 10,
    fontWeight: "900",
  },
  adTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 3,
  },
  adMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  statsChipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 7,
  },
  statBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statBadgeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  soldToText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#15803D",
    marginTop: 5,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  actionChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  deleteIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    marginTop: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
  },
  postBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 16,
  },
  postBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 22,
    padding: 18,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  modalSubTitle: {
    fontSize: 13,
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
  },
  priceInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 14,
  },
  rupeeSign: {
    fontSize: 19,
    fontWeight: "800",
    color: BRAND_ORANGE,
    marginRight: 6,
  },
  priceInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
  },
  buyerChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  buyerChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  buyerChipText: {
    fontSize: 13,
    fontWeight: "700",
  },
  customBuyerInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 14,
  },
  primaryModalBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingVertical: 13,
    borderRadius: 24,
    alignItems: "center",
  },
  primaryModalBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
});