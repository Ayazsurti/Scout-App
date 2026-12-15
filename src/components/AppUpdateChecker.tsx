import { MaterialCommunityIcons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useCallback, useEffect, useState } from "react";
import {
    Alert,
    Linking,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useTheme } from "../context/ThemeContext";
import { supabase } from "../lib/supabase";

const BRAND_ORANGE = "#E64A00";

export interface AppUpdateInfo {
  latest_version: string;
  update_title: string;
  release_notes: string;
  download_url: string;
  force_update: boolean;
}

export function getInstalledAppVersion(): string {
  return (
    Constants.expoConfig?.version ||
    (Constants as any)?.manifest?.version ||
    "1.0.0"
  );
}

// Compare versions like "1.0.1" vs "1.0.0"
export function isVersionNewer(latest: string, current: string): boolean {
  const latestParts = latest
    .replace(/[^0-9.]/g, "")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);
  const currentParts = current
    .replace(/[^0-9.]/g, "")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);

  const maxLen = Math.max(latestParts.length, currentParts.length);
  for (let i = 0; i < maxLen; i += 1) {
    const l = latestParts[i] ?? 0;
    const c = currentParts[i] ?? 0;
    if (l > c) return true;
    if (l < c) return false;
  }
  return false;
}

// Settings ya Account button se manual update check karne ke liye
export async function checkAppUpdateManually(): Promise<void> {
  const currentVersion = getInstalledAppVersion();
  const { data, error } = await supabase
    .from("app_updates")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    Alert.alert("Check Failed", "Internet connection check karke dobara try karein.");
    return;
  }

  if (isVersionNewer(data.latest_version, currentVersion)) {
    Alert.alert(
      `${data.update_title} (v${data.latest_version})`,
      `${data.release_notes}\n\nAapka current version: v${currentVersion}`,
      [
        { text: "Later", style: "cancel" },
        {
          text: "Update Now",
          onPress: () => {
            if (data.download_url) {
              Linking.openURL(data.download_url);
            }
          },
        },
      ]
    );
  } else {
    Alert.alert(
      "App Up to Date",
      `Aap pehle se Scout App ka latest version (v${currentVersion}) use kar rahe hain.`
    );
  }
}

export default function AppUpdateChecker() {
  const { colors } = useTheme();
  const [updateData, setUpdateData] = useState<AppUpdateInfo | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  const installedVersion = getInstalledAppVersion();

  const evaluateUpdateRow = useCallback(
    (row: any) => {
      if (!row?.latest_version) return;
      const newer = isVersionNewer(row.latest_version, installedVersion);

      if (newer) {
        setUpdateData({
          latest_version: row.latest_version,
          update_title: row.update_title || "New App Update Available!",
          release_notes:
            row.release_notes ||
            "Naye features aur improvements ke liye app update karein.",
          download_url: row.download_url || "",
          force_update: Boolean(row.force_update),
        });

        if (row.force_update || dismissedVersion !== row.latest_version) {
          setModalVisible(true);
        }
      } else {
        setModalVisible(false);
      }
    },
    [dismissedVersion, installedVersion]
  );

  useEffect(() => {
    let active = true;

    const fetchLatestUpdate = async () => {
      try {
        const { data } = await supabase
          .from("app_updates")
          .select("*")
          .eq("id", 1)
          .maybeSingle();

        if (active && data) {
          evaluateUpdateRow(data);
        }
      } catch {
        // Ignore offline errors
      }
    };

    fetchLatestUpdate();

    // Live listener: jab aap naya build release karein to open app par bhi turant popup aaye
    const channel = supabase
      .channel(`app-updates-live-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "app_updates",
          filter: "id=eq.1",
        },
        (payload) => {
          if (active && payload.new) {
            evaluateUpdateRow(payload.new);
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [evaluateUpdateRow]);

  const handleUpdatePress = async () => {
    if (!updateData?.download_url) {
      Alert.alert("Link Missing", "Update link abhi set nahi hai.");
      return;
    }

    try {
      await Linking.openURL(updateData.download_url);
    } catch {
      Alert.alert(
        "Download Error",
        `Browser mein yeh link kholein:\n${updateData.download_url}`
      );
    }
  };

  if (!updateData || !modalVisible) return null;

  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!updateData.force_update) {
          setDismissedVersion(updateData.latest_version);
          setModalVisible(false);
        }
      }}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons
              name="rocket-launch"
              size={32}
              color="#FFFFFF"
            />
          </View>

          <View style={styles.versionBadge}>
            <Text style={styles.versionBadgeText}>
              NEW VERSION v{updateData.latest_version}
            </Text>
          </View>

          <Text style={[styles.title, { color: colors.text }]}>
            {updateData.update_title}
          </Text>

          <Text style={[styles.currentVerText, { color: colors.subText }]}>
            Installed: v{installedVersion} → Latest: v{updateData.latest_version}
          </Text>

          <View
            style={[
              styles.notesBox,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.notesHeading, { color: colors.text }]}>
              What's New:
            </Text>
            <Text style={[styles.notesBody, { color: colors.bodyText }]}>
              {updateData.release_notes}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.updateBtn}
            activeOpacity={0.85}
            onPress={handleUpdatePress}
          >
            <MaterialCommunityIcons
              name="download"
              size={20}
              color="#FFFFFF"
            />
            <Text style={styles.updateBtnText}>Update App Now</Text>
          </TouchableOpacity>

          {!updateData.force_update && (
            <TouchableOpacity
              style={styles.laterBtn}
              onPress={() => {
                setDismissedVersion(updateData.latest_version);
                setModalVisible(false);
              }}
            >
              <Text style={[styles.laterBtnText, { color: colors.subText }]}>
                Baad Mein (Later)
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.58)",
    justifyContent: "center",
    alignItems: "center",
    padding: 22,
  },
  card: {
    width: "100%",
    borderRadius: 24,
    padding: 22,
    alignItems: "center",
    elevation: 10,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: BRAND_ORANGE,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  versionBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  versionBadgeText: {
    color: "#15803D",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  currentVerText: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  notesBox: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginTop: 14,
    marginBottom: 16,
  },
  notesHeading: {
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 4,
  },
  notesBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  updateBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND_ORANGE,
    paddingVertical: 14,
    borderRadius: 26,
  },
  updateBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  laterBtn: {
    marginTop: 12,
    paddingVertical: 6,
  },
  laterBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
});