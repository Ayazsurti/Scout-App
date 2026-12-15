import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";

type ActiveTab = "home" | "chats" | "sell" | "my-ads" | "account";

interface BottomNavProps {
  activeTab: ActiveTab;
}

const BRAND_ORANGE = "#E64A00";

export default function BottomNav({ activeTab }: BottomNavProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8) + 2,
        },
      ]}
    >
      {/* Home */}
      <TouchableOpacity
        style={styles.item}
        activeOpacity={0.75}
        onPress={() => router.push("/")}
      >
        <View
          style={[
            styles.iconPill,
            activeTab === "home" && { backgroundColor: colors.softTealBg },
          ]}
        >
          <MaterialCommunityIcons
            name={activeTab === "home" ? "home" : "home-outline"}
            size={22}
            color={activeTab === "home" ? colors.tealText : colors.subText}
          />
        </View>
        <Text
          style={[
            styles.label,
            { color: colors.subText },
            activeTab === "home" && [
              styles.activeText,
              { color: colors.tealText },
            ],
          ]}
          numberOfLines={1}
        >
          {t.navHome}
        </Text>
      </TouchableOpacity>

      {/* Chats */}
      <TouchableOpacity
        style={styles.item}
        activeOpacity={0.75}
        onPress={() => router.push("/chats")}
      >
        <View
          style={[
            styles.iconPill,
            activeTab === "chats" && { backgroundColor: colors.softTealBg },
          ]}
        >
          <MaterialCommunityIcons
            name={
              activeTab === "chats"
                ? "chat-processing"
                : "chat-processing-outline"
            }
            size={21}
            color={activeTab === "chats" ? colors.tealText : colors.subText}
          />
        </View>
        <Text
          style={[
            styles.label,
            { color: colors.subText },
            activeTab === "chats" && [
              styles.activeText,
              { color: colors.tealText },
            ],
          ]}
          numberOfLines={1}
        >
          {t.navChats}
        </Text>
      </TouchableOpacity>

      {/* Center Elevated Orange + Sell Pill */}
      <TouchableOpacity
        style={styles.sellWrapper}
        activeOpacity={0.88}
        onPress={() => router.push("/post-ad" as never)}
      >
        <View
          style={[
            styles.sellBtn,
            { borderColor: isDark ? colors.card : "#FFFFFF" },
          ]}
        >
          <MaterialCommunityIcons name="plus" size={21} color="#FFFFFF" />
          <Text style={styles.sellText}>{t.navSell}</Text>
        </View>
      </TouchableOpacity>

      {/* My Ads */}
      <TouchableOpacity
        style={styles.item}
        activeOpacity={0.75}
        onPress={() => router.push("/my-ads")}
      >
        <View
          style={[
            styles.iconPill,
            activeTab === "my-ads" && { backgroundColor: colors.softTealBg },
          ]}
        >
          <MaterialCommunityIcons
            name={
              activeTab === "my-ads"
                ? "tag-multiple"
                : "tag-multiple-outline"
            }
            size={21}
            color={activeTab === "my-ads" ? colors.tealText : colors.subText}
          />
        </View>
        <Text
          style={[
            styles.label,
            { color: colors.subText },
            activeTab === "my-ads" && [
              styles.activeText,
              { color: colors.tealText },
            ],
          ]}
          numberOfLines={1}
        >
          {t.navMyAds}
        </Text>
      </TouchableOpacity>

      {/* Account */}
      <TouchableOpacity
        style={styles.item}
        activeOpacity={0.75}
        onPress={() => router.push("/account")}
      >
        <View
          style={[
            styles.iconPill,
            activeTab === "account" && { backgroundColor: colors.softTealBg },
          ]}
        >
          <MaterialCommunityIcons
            name={activeTab === "account" ? "account" : "account-outline"}
            size={22}
            color={activeTab === "account" ? colors.tealText : colors.subText}
          />
        </View>
        <Text
          style={[
            styles.label,
            { color: colors.subText },
            activeTab === "account" && [
              styles.activeText,
              { color: colors.tealText },
            ],
          ]}
          numberOfLines={1}
        >
          {t.navAccount}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    borderTopWidth: 1,
    paddingTop: 7,
    paddingHorizontal: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 10,
  },
  item: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 56,
  },
  iconPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  activeText: {
    fontWeight: "800",
  },
  sellWrapper: {
    marginTop: -18,
    alignItems: "center",
    justifyContent: "center",
  },
  sellBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 26,
    borderWidth: 3,
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 6,
  },
  sellText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
    letterSpacing: 0.3,
  },
});