import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import BottomNav from "../components/BottomNav";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import {
  ChatThread,
  deleteChatById,
  getChats,
  syncChatsFromServer,
} from "../data/adsStore";
import { supabase } from "../lib/supabase";

const BRAND_ORANGE = "#E64A00";

export default function ChatsScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { t, language } = useLanguage();

  const [chats, setChats] = useState<ChatThread[]>(() => getChats());
  const [refreshing, setRefreshing] = useState(false);
  const [peerNamesByPhone, setPeerNamesByPhone] = useState<
    Record<string, string>
  >({});
  const [roleFilter, setRoleFilter] = useState<"all" | "buying" | "selling">(
    "all"
  );

  const resolvePeerNames = useCallback(async (threadList: ChatThread[]) => {
    const phones = Array.from(
      new Set(
        threadList
          .map((th) => (th.sellerPhone || "").replace(/\D/g, ""))
          .filter((p) => p.length > 0)
      )
    );

    if (phones.length === 0) return;

    try {
      const { data, error } = await supabase
        .from("users")
        .select("phone, name")
        .in("phone", phones);

      if (!error && Array.isArray(data)) {
        setPeerNamesByPhone((prev) => {
          const next = { ...prev };
          for (const row of data) {
            const cleanP = String(row.phone || "").replace(/\D/g, "");
            const realName = String(row.name || "").trim();
            if (cleanP && realName) {
              next[cleanP] = realName;
            }
          }
          return next;
        });
      }
    } catch {
      // Ignore offline lookup error
    }
  }, []);

  const loadChats = useCallback(async () => {
    const initial = [...getChats()];
    setChats(initial);
    await resolvePeerNames(initial);

    await syncChatsFromServer();
    const latest = [...getChats()];
    setChats(latest);
    await resolvePeerNames(latest);
  }, [resolvePeerNames]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadChats();
    } finally {
      setRefreshing(false);
    }
  }, [loadChats]);

  useFocusEffect(
    useCallback(() => {
      loadChats();
    }, [loadChats])
  );

  useEffect(() => {
    const channel = supabase
      .channel(`chats-inbox-live-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "users",
        },
        () => {
          resolvePeerNames(getChats());
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_messages",
        },
        async () => {
          await syncChatsFromServer();
          const latest = [...getChats()];
          setChats(latest);
          await resolvePeerNames(latest);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [resolvePeerNames]);

  const handleDeleteThread = (thread: ChatThread) => {
    Alert.alert(
      language === "hi" ? "चैट हटाएं" : "Delete Chat",
      language === "hi"
        ? `क्या आप "${thread.adTitle}" की चैट हटाना चाहते हैं?`
        : `Kya aap "${thread.adTitle}" ki chat delete karna chahte hain?`,
      [
        { text: t.cancel, style: "cancel" },
        {
          text: t.deleteAdBtn,
          style: "destructive",
          onPress: () => {
            deleteChatById(thread.id);
            setChats([...getChats()]);
          },
        },
      ]
    );
  };

  const filteredChats = chats.filter((c) =>
    roleFilter === "all" ? true : c.type === roleFilter
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle="light-content" />

      {/* Orange Banner */}
      <View style={styles.orangeBanner}>
        <Text style={styles.bannerSub}>{t.chatsSubBanner}</Text>

        <View style={styles.filterRow}>
          {(
            [
              { key: "all", label: t.filterAllChats },
              { key: "buying", label: t.filterBuying },
              { key: "selling", label: t.filterSelling },
            ] as const
          ).map((tab) => {
            const active = roleFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setRoleFilter(tab.key)}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Curved Content Sheet */}
      <View style={[styles.curvedSheet, { backgroundColor: colors.bg }]}>
        <FlatList
          data={filteredChats}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[BRAND_ORANGE]}
              tintColor={BRAND_ORANGE}
            />
          }
          contentContainerStyle={{
            padding: 14,
            paddingBottom: 28,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="chat-outline"
                size={52}
                color={colors.subText}
              />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {t.noChatsTitle}
              </Text>
              <Text style={[styles.emptySub, { color: colors.subText }]}>
                {t.noChatsSub}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const lastMsg = item.messages[item.messages.length - 1];
            const isOfferPreview =
              item.lastMessage.includes("OFFER") ||
              item.lastMessage.includes("Offer");

            const cleanPhone = (item.sellerPhone || "").replace(/\D/g, "");
            const fallbackName =
              item.sellerName && !item.sellerName.startsWith("Seller (")
                ? item.sellerName
                : "User";
            const displayName = peerNamesByPhone[cleanPhone] || fallbackName;

            return (
              <TouchableOpacity
                style={[
                  styles.chatCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: isOfferPreview ? BRAND_ORANGE : colors.border,
                  },
                ]}
                activeOpacity={0.82}
                onPress={() =>
                  router.push({
                    pathname: "/chat/[id]",
                    params: { id: item.id },
                  })
                }
                onLongPress={() => handleDeleteThread(item)}
              >
                <View style={styles.avatarWrap}>
                  <View style={styles.avatarCircle}>
                    <MaterialCommunityIcons
                      name="account"
                      size={26}
                      color="#FFFFFF"
                    />
                  </View>
                  {item.isOtherOnline && <View style={styles.onlineDot} />}
                </View>

                <View style={styles.chatBody}>
                  <View style={styles.topRow}>
                    <Text
                      style={[styles.sellerName, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {displayName}
                    </Text>
                    <Text style={[styles.timeText, { color: colors.subText }]}>
                      {lastMsg?.time || ""}
                    </Text>
                  </View>

                  <Text
                    style={[styles.adTitleText, { color: BRAND_ORANGE }]}
                    numberOfLines={1}
                  >
                    {item.adTitle}
                  </Text>

                  <View style={styles.previewRow}>
                    <Text
                      style={[
                        styles.lastMsgText,
                        {
                          color: isOfferPreview
                            ? isDark
                              ? "#FDBA74"
                              : "#C2410C"
                            : colors.bodyText,
                          fontWeight: isOfferPreview ? "800" : "500",
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {item.lastMessage}
                    </Text>

                    <TouchableOpacity
                      style={styles.trashBtn}
                      onPress={() => handleDeleteThread(item)}
                    >
                      <MaterialCommunityIcons
                        name="trash-can-outline"
                        size={17}
                        color={colors.subText}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      <BottomNav activeTab="chats" />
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
  filterRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  filterPillActive: {
    backgroundColor: "#FFFFFF",
  },
  filterPillText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  filterPillTextActive: {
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
  chatCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
    gap: 12,
    elevation: 2,
  },
  avatarWrap: {
    position: "relative",
  },
  avatarCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_ORANGE,
    alignItems: "center",
    justifyContent: "center",
  },
  onlineDot: {
    position: "absolute",
    bottom: 1,
    right: 1,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: "#22C55E",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  chatBody: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  sellerName: {
    fontSize: 15,
    fontWeight: "800",
    flex: 1,
  },
  timeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  adTitleText: {
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    gap: 8,
  },
  lastMsgText: {
    fontSize: 13,
    flex: 1,
  },
  trashBtn: {
    padding: 4,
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
});