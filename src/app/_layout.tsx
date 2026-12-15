import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Network from "expo-network";
import * as Notifications from "expo-notifications";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavThemeProvider,
  Stack,
  useRouter,
  useSegments,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import AppUpdateChecker from "../components/AppUpdateChecker";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { LanguageProvider, useLanguage } from "../context/LanguageContext";
import {
  ThemeProvider as AppThemeProvider,
  useTheme,
} from "../context/ThemeContext";
import {
  AppNotification,
  registerForPushNotificationsAsync,
  triggerLocalPopupNotification,
} from "../lib/notificationService";
import { supabase } from "../lib/supabase";

SplashScreen.preventAutoHideAsync();

const BRAND_ORANGE = "#E64A00";

function RootNavigator() {
  const { isDark } = useTheme();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();
  const segments = useSegments();
  const router = useRouter();

  const [isOnline, setIsOnline] = useState<boolean | null>(null);
  const [checkingNet, setCheckingNet] = useState(false);

  const checkInternet = useCallback(async (showLoader = false) => {
    if (showLoader) setCheckingNet(true);
    try {
      const state = await Network.getNetworkStateAsync();
      if (!state.isConnected || state.isInternetReachable === false) {
        setIsOnline(false);
        SplashScreen.hideAsync().catch(() => {});
        return;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      try {
        await fetch("https://clients3.google.com/generate_204", {
          method: "HEAD",
          signal: controller.signal,
        });
        setIsOnline(true);
      } catch {
        setIsOnline(false);
        SplashScreen.hideAsync().catch(() => {});
      } finally {
        clearTimeout(timeoutId);
      }
    } catch {
      setIsOnline(false);
      SplashScreen.hideAsync().catch(() => {});
    } finally {
      if (showLoader) setCheckingNet(false);
    }
  }, []);

  useEffect(() => {
    checkInternet(false);

    const interval = setInterval(() => {
      checkInternet(false);
    }, 4000);

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        checkInternet(false);
      }
    });

    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [checkInternet]);

  useEffect(() => {
    if (isLoading || !isOnline) return;

    const inLoginScreen = segments[0] === "login";

    if (!user && !inLoginScreen) {
      router.replace("/login");
    } else if (user && inLoginScreen) {
      router.replace("/");
    }
  }, [user, isLoading, isOnline, segments, router]);

  useEffect(() => {
    if (!user?.id || !isOnline) return;

    registerForPushNotificationsAsync(user.id);

    const uniqueChannel = `user-notifications-${user.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    const channel = supabase
      .channel(uniqueChannel)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const item = payload.new as AppNotification;
          if (!item) return;

          triggerLocalPopupNotification(item.title, item.body, {
            type: item.type,
            referenceId: item.reference_id,
            notificationId: item.id,
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, isOnline]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as {
          type?: string;
          referenceId?: string;
        };

        if (data?.type === "ad" && data?.referenceId) {
          router.push(`/listing/${data.referenceId}` as any);
        } else if (data?.type === "message") {
          router.push("/chats");
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, [router]);

  if (isOnline === null) {
    return null;
  }

  if (!isOnline) {
    return (
      <View style={styles.offlineRoot}>
        <StatusBar barStyle="light-content" />

        <View style={styles.orangeHeader}>
          <View style={styles.decorCircleLeft} />
          <View style={styles.decorCircleRight} />
          <Text style={styles.brandTitle}>Scout</Text>
          <Text style={styles.heroHeading}>{t.connectionRequired}</Text>
          <Text style={styles.heroSub}>{t.connectionSub}</Text>
        </View>

        <View style={styles.whiteSheet}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons
              name="wifi-off"
              size={44}
              color={BRAND_ORANGE}
            />
          </View>

          <Text style={styles.offlineTitle}>{t.noInternetTitle}</Text>
          <Text style={styles.offlineDesc}>{t.offlineDesc}</Text>

          <TouchableOpacity
            style={styles.retryBtn}
            activeOpacity={0.85}
            disabled={checkingNet}
            onPress={() => checkInternet(true)}
          >
            {checkingNet ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <MaterialCommunityIcons
                  name="refresh"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.retryBtnText}>{t.tryAgain}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (isLoading) return null;

  return (
    <NavThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppUpdateChecker />
      <Stack
        screenOptions={{
          headerShown: false,
          headerStyle: { backgroundColor: BRAND_ORANGE },
          headerTintColor: "#FFFFFF",
          headerTitleStyle: { fontWeight: "800", fontSize: 18 },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="login" />
        <Stack.Screen name="index" />
        <Stack.Screen
          name="post-ad"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t.postNewAdHeader,
          }}
        />
        <Stack.Screen
          name="listing/[id]"
          options={{
            headerShown: true,
            title: t.productDetailsHeader,
          }}
        />
        <Stack.Screen
          name="chats"
          options={{
            headerShown: true,
            title: t.chatsHeader,
          }}
        />
        <Stack.Screen
          name="chat/[id]"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="my-ads"
          options={{
            headerShown: true,
            title: t.myAdsHeader,
          }}
        />
        <Stack.Screen
          name="account"
          options={{
            headerShown: false,
          }}
        />
      </Stack>
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <LanguageProvider>
      <AppThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </AppThemeProvider>
    </LanguageProvider>
  );
}

const styles = StyleSheet.create({
  offlineRoot: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  orangeHeader: {
    backgroundColor: BRAND_ORANGE,
    paddingTop: Platform.OS === "android" ? 54 : 66,
    paddingBottom: 56,
    paddingHorizontal: 24,
    alignItems: "center",
    overflow: "hidden",
    position: "relative",
  },
  decorCircleLeft: {
    position: "absolute",
    top: -30,
    left: -40,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  decorCircleRight: {
    position: "absolute",
    top: 20,
    right: -50,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
  },
  brandTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 0.4,
    marginBottom: 12,
  },
  heroHeading: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 6,
  },
  heroSub: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 14,
    textAlign: "center",
  },
  whiteSheet: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -28,
    paddingHorizontal: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: "#FFF4ED",
    borderWidth: 1.5,
    borderColor: "#FFD4BC",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  offlineTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
    textAlign: "center",
    marginBottom: 10,
  },
  offlineDesc: {
    fontSize: 14,
    color: "#4B5563",
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 28,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 28,
    minWidth: 180,
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
});