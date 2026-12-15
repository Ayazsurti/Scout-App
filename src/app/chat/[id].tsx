import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  AudioModule,
  RecordingPresets,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as ImagePicker from "expo-image-picker";
import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  Linking,
  Modal,
  Platform,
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
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTheme } from "../../context/ThemeContext";
import {
  ChatMessage,
  ChatThread,
  deleteChatById,
  getAdByTitle,
  getChatById,
  markChatMessagesAsRead,
  MessageStatus,
  sendMessageInChat,
  syncChatsFromServer,
} from "../../data/adsStore";
import { sendNotificationToUser } from "../../lib/notificationService";
import { supabase } from "../../lib/supabase";

const BRAND_ORANGE = "#E64A00";
const EXTRA_UP_OFFSET = 36;
const CHAT_MEDIA_BUCKET = "chat-media";

function normalizeLast10Digits(val?: string | number | null): string {
  if (!val) return "";
  return String(val).replace(/\D/g, "").slice(-10);
}

function formatLastSeenLabel(
  iso?: string | null,
  lang: "en" | "hi" = "en"
): string {
  if (!iso) {
    return lang === "hi" ? "लास्ट सीन उपलब्ध नहीं" : "Last seen unavailable";
  }
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) {
    return lang === "hi" ? "लास्ट सीन उपलब्ध नहीं" : "Last seen unavailable";
  }
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) {
    return lang === "hi" ? "अभी-अभी सक्रिय" : "Last seen just now";
  }
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) {
    return lang === "hi"
      ? `लास्ट सीन ${mins} मिनट पहले`
      : `Last seen ${mins}m ago`;
  }
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) {
    return lang === "hi"
      ? `लास्ट सीन ${hrs} घंटे पहले`
      : `Last seen ${hrs}h ago`;
  }
  const d = new Date(ms);
  const timeStr = d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  return lang === "hi"
    ? `लास्ट सीन ${d.getDate()}/${d.getMonth() + 1}, ${timeStr}`
    : `Last seen ${d.getDate()}/${d.getMonth() + 1}, ${timeStr}`;
}

function parseOfferMessage(text: string): {
  isOffer: boolean;
  offerPrice: string;
  askingPrice: string;
  note: string;
} {
  if (!text.startsWith("💰 OFFER:")) {
    return { isOffer: false, offerPrice: "", askingPrice: "", note: "" };
  }

  const lines = text.split("\n");
  const firstLine = lines[0] || "";
  const offerMatch = firstLine.match(/💰 OFFER:\s*([^\(]+)/);
  const askingMatch = firstLine.match(/\(Asking:\s*([^\)]+)\)/);
  const noteLine = lines.slice(1).join(" ").replace(/^"|"$/g, "").trim();

  return {
    isOffer: true,
    offerPrice: offerMatch ? offerMatch[1].trim() : "",
    askingPrice: askingMatch ? askingMatch[1].trim() : "",
    note: noteLine,
  };
}

function parseMediaPayload(text: string): {
  imageUri?: string;
  audioUri?: string;
  caption: string;
} {
  const lines = text.split("\n");
  let imageUri: string | undefined;
  let audioUri: string | undefined;
  const captionLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("[IMG]::")) {
      imageUri = line.replace("[IMG]::", "").trim();
    } else if (line.startsWith("[AUDIO]::")) {
      audioUri = line.replace("[AUDIO]::", "").trim();
    } else {
      captionLines.push(line);
    }
  }

  return {
    imageUri,
    audioUri,
    caption: captionLines.join("\n").trim(),
  };
}

async function uploadMediaToSupabase(
  localUri: string,
  ext: "jpg" | "m4a",
  mimeType: string
): Promise<string> {
  try {
    const fileName = `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;
    const response = await fetch(localUri);
    const arrayBuffer = await response.arrayBuffer();

    const { error } = await supabase.storage
      .from(CHAT_MEDIA_BUCKET)
      .upload(fileName, arrayBuffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (!error) {
      const { data } = supabase.storage
        .from(CHAT_MEDIA_BUCKET)
        .getPublicUrl(fileName);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }
  } catch {
    // Fallback to local URI if bucket is offline/unavailable
  }
  return localUri;
}

function VoiceMessageBubble({
  audioUri,
  isMe,
  time,
  tickNode,
}: {
  audioUri: string;
  isMe: boolean;
  time: string;
  tickNode: React.ReactNode;
}) {
  const player = useAudioPlayer(audioUri);

  const togglePlay = () => {
    if (player.playing) {
      player.pause();
    } else {
      player.seekTo(0);
      player.play();
    }
  };

  return (
    <View style={styles.voiceBubbleRow}>
      <TouchableOpacity
        style={[
          styles.playCircleBtn,
          {
            backgroundColor: isMe ? "#FFFFFF" : BRAND_ORANGE,
          },
        ]}
        activeOpacity={0.8}
        onPress={togglePlay}
      >
        <MaterialCommunityIcons
          name={player.playing ? "pause" : "play"}
          size={20}
          color={isMe ? BRAND_ORANGE : "#FFFFFF"}
        />
      </TouchableOpacity>

      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.voiceLabelText,
            { color: isMe ? "#FFFFFF" : "#111827" },
          ]}
        >
          {player.playing ? "Playing voice note..." : "Voice message"}
        </Text>
        <View style={styles.metaRow}>
          <Text
            style={[
              styles.timeText,
              isMe ? styles.myTimeText : { color: "#6B7280" },
            ]}
          >
            {time}
          </Text>
          {tickNode}
        </View>
      </View>
    </View>
  );
}

export default function ChatRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList>(null);
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const [thread, setThread] = useState<ChatThread | undefined>(() =>
    id ? getChatById(id) : undefined
  );
  const [refreshing, setRefreshing] = useState(false);
  const [text, setText] = useState("");
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [displayFullName, setDisplayFullName] = useState<string>(
    () => thread?.sellerName || "User"
  );
  const [isOnlineNow, setIsOnlineNow] = useState<boolean>(
    () => Boolean(thread?.isOtherOnline)
  );
  const [lastSeenText, setLastSeenText] = useState<string>("");

  const [menuVisible, setMenuVisible] = useState(false);
  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [isBlockedByOther, setIsBlockedByOther] = useState(false);

  // Attachment & Voice Recorder States
  const [pendingPhotoUri, setPendingPhotoUri] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [previewPhotoUri, setPreviewPhotoUri] = useState<string | null>(null);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  const relatedAd = thread ? getAdByTitle(thread.adTitle) : undefined;
  const cleanOtherPhone = (thread?.sellerPhone || "").replace(/\D/g, "");
  const otherPhone10 = normalizeLast10Digits(thread?.sellerPhone);
  const otherUserIdStr = String(
    (thread as any)?.otherUserId ?? (thread as any)?.sellerId ?? ""
  ).trim();

  const myPhone10 = normalizeLast10Digits(user?.phone);
  const myUserIdStr = user?.id ? String(user.id).trim() : "";

  // Current logged-in user (including admin) = Right side (true)
  // Incoming message from other user = Left side (false)
  const isSenderMe = useCallback(
    (msg: ChatMessage): boolean => {
      const rawSender = String(msg.sender ?? "").trim().toLowerCase();

      if (rawSender === "me" || rawSender === "self" || rawSender === "admin") {
        return true;
      }

      if (
        rawSender === "seller" ||
        rawSender === "other" ||
        rawSender === "buyer" ||
        rawSender === "user"
      ) {
        return false;
      }

      const rawExact = String(msg.sender ?? "").trim();
      if (otherUserIdStr && rawExact === otherUserIdStr) {
        return false;
      }

      const senderDigits10 = normalizeLast10Digits(rawExact);
      if (otherPhone10 && senderDigits10 && senderDigits10 === otherPhone10) {
        return false;
      }

      if (myUserIdStr && rawExact === myUserIdStr) {
        return true;
      }

      if (myPhone10 && senderDigits10 && senderDigits10 === myPhone10) {
        return true;
      }

      return false;
    },
    [myPhone10, myUserIdStr, otherPhone10, otherUserIdStr]
  );

  const quickReplies = [
    t.quickReply1,
    t.quickReply2,
    t.quickReply3,
    t.quickReply4,
  ];

  const isAnyBlocked = isBlockedByMe || isBlockedByOther;

  const refreshPeerMeta = useCallback(
    async (currentThread?: ChatThread) => {
      const activeT = currentThread || (id ? getChatById(id) : undefined);
      if (!activeT) return;

      const cleanPhone = (activeT.sellerPhone || "").replace(/\D/g, "");
      if (activeT.sellerName && !activeT.sellerName.startsWith("Seller (")) {
        setDisplayFullName(activeT.sellerName);
      }

      if (cleanPhone) {
        try {
          const { data: peerRow } = await supabase
            .from("users")
            .select("id, name, last_seen")
            .eq("phone", cleanPhone)
            .maybeSingle();

          if (peerRow) {
            if (peerRow.name && peerRow.name.trim().length > 0) {
              setDisplayFullName(peerRow.name.trim());
            }
            const lastSeenIso = peerRow.last_seen as string | null;
            const online =
              Boolean(lastSeenIso) &&
              Date.now() - new Date(lastSeenIso as string).getTime() <= 40000;
            setIsOnlineNow(online);
            setLastSeenText(formatLastSeenLabel(lastSeenIso, language));
          } else {
            setIsOnlineNow(false);
            setLastSeenText(formatLastSeenLabel(null, language));
          }

          if (user?.id) {
            const myPhone = (user.phone || "").replace(/\D/g, "");

            const { data: myBlockRow } = await supabase
              .from("blocked_users")
              .select("id")
              .eq("blocker_id", user.id)
              .eq("blocked_phone", cleanPhone)
              .maybeSingle();
            setIsBlockedByMe(Boolean(myBlockRow));

            if (myPhone && peerRow?.id) {
              const { data: otherBlockRow } = await supabase
                .from("blocked_users")
                .select("id")
                .eq("blocker_id", peerRow.id)
                .eq("blocked_phone", myPhone)
                .maybeSingle();
              setIsBlockedByOther(Boolean(otherBlockRow));
            }
          }
        } catch {
          // Ignore offline check error
        }
      }
    },
    [id, language, user?.id, user?.phone]
  );

  const handlePullToRefresh = useCallback(async () => {
    if (!id) return;
    setRefreshing(true);
    try {
      await syncChatsFromServer();
      await markChatMessagesAsRead(id);
      const latest = getChatById(id);
      if (latest) {
        setThread({ ...latest, messages: [...latest.messages] });
        await refreshPeerMeta(latest);
      }
    } finally {
      setRefreshing(false);
    }
  }, [id, refreshPeerMeta]);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let isMounted = true;

      const syncAndMarkRead = async () => {
        await syncChatsFromServer();
        await markChatMessagesAsRead(id);
        if (isMounted) {
          const latest = getChatById(id);
          if (latest) {
            setThread({ ...latest, messages: [...latest.messages] });
            await refreshPeerMeta(latest);
          }
        }
      };

      syncAndMarkRead();
      const interval = setInterval(syncAndMarkRead, 3500);

      return () => {
        isMounted = false;
        clearInterval(interval);
      };
    }, [id, refreshPeerMeta])
  );

  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`chat-room-live-${id}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_messages",
          filter: `chat_id=eq.${id}`,
        },
        async () => {
          await syncChatsFromServer();
          await markChatMessagesAsRead(id);
          const latest = getChatById(id);
          if (latest) {
            setThread({ ...latest, messages: [...latest.messages] });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "blocked_users",
        },
        () => {
          refreshPeerMeta();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "users",
        },
        () => {
          refreshPeerMeta();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, refreshPeerMeta]);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const h = e.endCoordinates?.height || 0;
      setKeyboardHeight(h);
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 120);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (!thread) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <MaterialCommunityIcons
          name="chat-remove-outline"
          size={46}
          color={colors.subText}
        />
        <Text style={[styles.notFoundText, { color: colors.subText }]}>
          {language === "hi" ? "चैट नहीं मिली।" : "Chat nahi mili."}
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

  const handleCallPress = () => {
    if (isAnyBlocked) {
      Alert.alert(
        language === "hi" ? "कॉल उपलब्ध नहीं" : "Call Unavailable",
        language === "hi"
          ? "ब्लॉक होने की वजह से कॉल नहीं हो सकता।"
          : "User blocked hone ki wajah se call nahi kiya ja sakta."
      );
      return;
    }
    const phone = thread.sellerPhone || "9876543210";
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert("Call", `Number: ${phone}`);
    });
  };

  const handleDeleteChat = () => {
    setMenuVisible(false);
    deleteChatById(thread.id);
    router.replace("/chats");
  };

  const handleReportUser = () => {
    setMenuVisible(false);
    Alert.alert(
      language === "hi" ? "यूज़र की रिपोर्ट करें" : "Report User",
      language === "hi"
        ? `${displayFullName} की रिपोर्ट दर्ज कर दी गई है। हमारी टीम जांच करेगी।`
        : `${displayFullName} ko report kar diya gaya hai. Hamari team iski jaanch karegi.`
    );
  };

  const handleToggleBlockUser = async () => {
    setMenuVisible(false);
    if (!cleanOtherPhone) {
      Alert.alert("Info", "Is user ka phone number available nahi hai.");
      return;
    }

    if (isBlockedByMe) {
      setIsBlockedByMe(false);
      if (user?.id) {
        await supabase
          .from("blocked_users")
          .delete()
          .eq("blocker_id", user.id)
          .eq("blocked_phone", cleanOtherPhone);
      }
      Alert.alert(
        language === "hi" ? "अनब्लॉक किया गया" : "User Unblocked",
        language === "hi"
          ? `${displayFullName} अनब्लॉक हो गए हैं। अब आप मैसेज कर सकते हैं।`
          : `${displayFullName} unblock ho gaye hain. Ab aap message kar sakte hain.`
      );
    } else {
      setIsBlockedByMe(true);
      if (user?.id) {
        await supabase.from("blocked_users").upsert(
          [
            {
              blocker_id: user.id,
              blocked_phone: cleanOtherPhone,
            },
          ],
          { onConflict: "blocker_id,blocked_phone" }
        );
      }
      Alert.alert(
        language === "hi" ? "यूज़र ब्लॉक किया गया" : "User Blocked",
        language === "hi"
          ? `${displayFullName} ब्लॉक हो गए हैं। अब वे आपको मैसेज नहीं भेज पाएंगे।`
          : `${displayFullName} block ho gaye hain. Ab woh aapko message nahi kar payenge.`
      );
    }
  };

  const pickImageFromGallery = async () => {
    if (isAnyBlocked || uploadingMedia) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Permission Required",
        "Photo attach karne ke liye gallery permission dein."
      );
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.65,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPendingPhotoUri(res.assets[0].uri);
    }
  };

  const capturePhotoFromCamera = async () => {
    if (isAnyBlocked || uploadingMedia) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Permission Required",
        "Photo khinchne ke liye camera permission dein."
      );
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.65,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPendingPhotoUri(res.assets[0].uri);
    }
  };

  const handleOpenAttachMenu = () => {
    if (isAnyBlocked || uploadingMedia) return;
    Alert.alert(
      language === "hi" ? "फ़ोटो अटैच करें" : "Attach Photo",
      language === "hi" ? "गैलरी या कैमरा चुनें:" : "Choose photo source:",
      [
        {
          text: language === "hi" ? "गैलरी (Gallery)" : "Gallery",
          onPress: pickImageFromGallery,
        },
        {
          text: language === "hi" ? "कैमरा (Camera)" : "Camera",
          onPress: capturePhotoFromCamera,
        },
        { text: t.cancel, style: "cancel" },
      ]
    );
  };

  const notifyRecipient = async (messageBody: string) => {
    try {
      let targetUserId: number | null =
        Number(
          (thread as any).otherUserId ??
            (thread as any).sellerId ??
            (relatedAd as any)?.userId ??
            (relatedAd as any)?.user_id
        ) || null;

      if (!targetUserId && cleanOtherPhone) {
        const { data: targetUser } = await supabase
          .from("users")
          .select("id")
          .eq("phone", cleanOtherPhone)
          .maybeSingle();
        if (targetUser?.id) {
          targetUserId = Number(targetUser.id);
        }
      }

      if (targetUserId && targetUserId !== user?.id) {
        await sendNotificationToUser({
          targetUserId,
          title: `${user?.name || "New Message"} • ${thread.adTitle}`,
          body: messageBody,
          type: "message",
          referenceId: thread.id,
        });
      }
    } catch {
      // Ignore notification error
    }
  };

  const handleSend = async (customMessage?: string) => {
    if (isAnyBlocked) {
      Alert.alert(
        language === "hi" ? "मैसेज नहीं भेजा जा सकता" : "Cannot Send Message",
        isBlockedByMe
          ? language === "hi"
            ? "आपने इस यूज़र को ब्लॉक किया है। मैसेज भेजने के लिए पहले अनब्लॉक करें।"
            : "Aapne is user ko block kiya hai. Message bhejne ke liye pehle unblock karein."
          : language === "hi"
          ? "इस यूज़र ने आपको ब्लॉक किया है।"
          : "Is user ne aapko block kiya hai."
      );
      return;
    }

    const captionText = (customMessage ?? text).trim();
    if (!captionText && !pendingPhotoUri) return;

    setUploadingMedia(true);
    try {
      let finalPayload = captionText;
      let notifyPreview = captionText;

      if (pendingPhotoUri) {
        const uploadedUrl = await uploadMediaToSupabase(
          pendingPhotoUri,
          "jpg",
          "image/jpeg"
        );
        finalPayload = captionText
          ? `[IMG]::${uploadedUrl}\n${captionText}`
          : `[IMG]::${uploadedUrl}`;
        notifyPreview = captionText ? `📷 ${captionText}` : "📷 Sent a photo";
      }

      const updated = sendMessageInChat(thread.id, finalPayload);
      if (updated) {
        setThread({ ...updated, messages: [...updated.messages] });
      }
      if (!customMessage) {
        setText("");
      }
      setPendingPhotoUri(null);

      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 120);

      notifyRecipient(notifyPreview);
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleToggleVoiceRecording = async () => {
    if (isAnyBlocked || uploadingMedia) return;

    if (recorderState.isRecording) {
      try {
        await audioRecorder.stop();
        const recordedUri = audioRecorder.uri;
        if (!recordedUri) return;

        setUploadingMedia(true);
        const uploadedAudioUrl = await uploadMediaToSupabase(
          recordedUri,
          "m4a",
          "audio/mp4"
        );
        const audioPayload = `[AUDIO]::${uploadedAudioUrl}`;
        const updated = sendMessageInChat(thread.id, audioPayload);
        if (updated) {
          setThread({ ...updated, messages: [...updated.messages] });
        }
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 120);
        notifyRecipient("🎤 Sent a voice message");
      } catch {
        Alert.alert("Voice Error", "Voice message send nahi ho saka.");
      } finally {
        setUploadingMedia(false);
      }
      return;
    }

    const status = await AudioModule.requestRecordingPermissionsAsync();
    if (!status.granted) {
      Alert.alert(
        "Permission Required",
        "Voice recording ke liye microphone permission dein."
      );
      return;
    }

    await AudioModule.setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: true,
    });
    await audioRecorder.prepareToRecordAsync();
    audioRecorder.record();
  };

  const handleAcceptOffer = (offerPrice: string) => {
    const msg =
      language === "hi"
        ? `✅ ऑफ़र स्वीकार किया गया: ${offerPrice} — डील पक्की!`
        : `✅ OFFER ACCEPTED: ${offerPrice} — Deal Done!`;
    handleSend(msg);
  };

  const handleCounterOffer = (offerPrice: string) => {
    setText(
      language === "hi"
        ? `💬 मेरा नया दाम (Counter Offer): ₹`
        : `💬 Counter Offer (instead of ${offerPrice}): ₹`
    );
  };

  const renderMessageTick = (status?: MessageStatus) => {
    if (status === "read") {
      return (
        <MaterialCommunityIcons
          name="check-all"
          size={15}
          color="rgba(255, 255, 255, 0.55)"
          style={{ marginLeft: 4 }}
        />
      );
    }

    return (
      <MaterialCommunityIcons
        name="check"
        size={14}
        color="rgba(255, 255, 255, 0.8)"
        style={{ marginLeft: 4 }}
      />
    );
  };

  const liftUpAmount =
    keyboardHeight > 0 ? -(keyboardHeight + EXTRA_UP_OFFSET) : 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar barStyle="light-content" />

      {/* Top Vibrant Orange Hero Header */}
      <View
        style={[
          styles.orangeHeader,
          { paddingTop: Math.max(insets.top + 8, 40) },
        ]}
      >
        <View style={styles.decorCircleRight} />

        <View style={styles.topHeaderRow}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backCircleBtn}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={22}
              color="#FFFFFF"
            />
          </TouchableOpacity>

          <View style={styles.avatarWrap}>
            <Image
              source={{
                uri:
                  relatedAd?.image ||
                  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200",
              }}
              style={styles.avatarImg}
            />
            {isOnlineNow && <View style={styles.onlineDot} />}
          </View>

          <View style={styles.headerTitleBox}>
            <Text style={styles.headerName} numberOfLines={1}>
              {displayFullName}
            </Text>
            <Text style={styles.onlineStatusText} numberOfLines={1}>
              {isOnlineNow
                ? `● ${t.onlineLabel}`
                : lastSeenText || t.offlineLabel}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.callBtn}
            activeOpacity={0.85}
            onPress={handleCallPress}
          >
            <MaterialCommunityIcons
              name="phone"
              size={15}
              color={BRAND_ORANGE}
            />
            <Text style={styles.callBtnText}>
              {language === "hi" ? "कॉल" : "Call"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.threeDotsBtn}
            activeOpacity={0.8}
            onPress={() => setMenuVisible(true)}
          >
            <MaterialCommunityIcons
              name="dots-vertical"
              size={22}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Curved Overlapping Chat Sheet */}
      <View style={[styles.curvedSheet, { backgroundColor: colors.bg }]}>
        {/* Ad Summary Strip */}
        <TouchableOpacity
          style={[
            styles.adStrip,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          activeOpacity={relatedAd ? 0.8 : 1}
          onPress={() => {
            if (relatedAd) {
              router.push({
                pathname: "/listing/[id]",
                params: { id: relatedAd.id },
              });
            }
          }}
        >
          <View
            style={[
              styles.adTagBadge,
              { backgroundColor: colors.softTealBg },
            ]}
          >
            <MaterialCommunityIcons
              name="tag-outline"
              size={15}
              color={BRAND_ORANGE}
            />
          </View>
          <Text
            style={[styles.adStripTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {thread.adTitle}
          </Text>
          {relatedAd?.price && (
            <Text style={[styles.adStripPrice, { color: colors.tealText }]}>
              {relatedAd.price}
            </Text>
          )}
        </TouchableOpacity>

        {isAnyBlocked && (
          <View
            style={[
              styles.blockedBanner,
              {
                backgroundColor: colors.logoutBg,
                borderBottomColor: colors.logoutBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.blockedBannerText,
                { color: isDark ? "#FCA5A5" : "#B91C1C" },
              ]}
            >
              {isBlockedByMe
                ? language === "hi"
                  ? "आपने इस यूज़र को ब्लॉक किया है। मैसेज भेजने के लिए अनब्लॉक करें।"
                  : "Aapne is user ko block kiya hai. Message bhejne ke liye unblock karein."
                : language === "hi"
                ? "इस यूज़र ने आपको ब्लॉक किया है। मैसेज नहीं भेजा जा सकता।"
                : "Is user ne aapko block kiya hai. Message nahi bheja ja sakta."}
            </Text>
            {isBlockedByMe && (
              <TouchableOpacity
                style={styles.unblockInlineBtn}
                onPress={handleToggleBlockUser}
              >
                <Text style={styles.unblockInlineText}>
                  {language === "hi" ? "अनब्लॉक करें" : "Unblock"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Messages List */}
        <FlatList
          ref={flatListRef}
          data={thread.messages}
          keyExtractor={(item) => item.id}
          style={{ flex: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handlePullToRefresh}
              colors={[BRAND_ORANGE]}
              tintColor={BRAND_ORANGE}
            />
          }
          contentContainerStyle={[
            styles.msgList,
            {
              paddingBottom:
                keyboardHeight > 0 ? keyboardHeight + EXTRA_UP_OFFSET + 120 : 20,
            },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: true })
          }
          renderItem={({ item }: { item: ChatMessage }) => {
            const isMe = isSenderMe(item);
            const parsedOffer = parseOfferMessage(item.text);
            const media = parseMediaPayload(item.text);

            if (parsedOffer.isOffer) {
              return (
                <View
                  style={[
                    styles.offerCardBubble,
                    isMe ? styles.offerRight : styles.offerLeft,
                    {
                      backgroundColor: isDark ? "#2A1810" : "#FFF7ED",
                      borderColor: BRAND_ORANGE,
                    },
                  ]}
                >
                  <View style={styles.offerCardHeader}>
                    <MaterialCommunityIcons
                      name="handshake"
                      size={16}
                      color={BRAND_ORANGE}
                    />
                    <Text style={styles.offerCardTag}>{t.offerCardHeader}</Text>
                  </View>

                  <Text
                    style={[styles.offerCardAmount, { color: colors.text }]}
                  >
                    {parsedOffer.offerPrice}
                  </Text>

                  {parsedOffer.askingPrice.length > 0 && (
                    <Text
                      style={[
                        styles.offerCardAsking,
                        { color: colors.subText },
                      ]}
                    >
                      Asking: {parsedOffer.askingPrice}
                    </Text>
                  )}

                  {parsedOffer.note.length > 0 && (
                    <Text
                      style={[
                        styles.offerCardNote,
                        { color: colors.bodyText },
                      ]}
                    >
                      "{parsedOffer.note}"
                    </Text>
                  )}

                  {!isAnyBlocked && !isMe && (
                    <View style={styles.offerActionsRow}>
                      <TouchableOpacity
                        style={styles.acceptOfferBtn}
                        activeOpacity={0.85}
                        onPress={() =>
                          handleAcceptOffer(parsedOffer.offerPrice)
                        }
                      >
                        <MaterialCommunityIcons
                          name="check-circle"
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.acceptOfferText}>
                          {t.acceptOfferBtn}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.counterOfferBtn,
                          {
                            backgroundColor: colors.card,
                            borderColor: BRAND_ORANGE,
                          },
                        ]}
                        activeOpacity={0.85}
                        onPress={() =>
                          handleCounterOffer(parsedOffer.offerPrice)
                        }
                      >
                        <Text
                          style={[
                            styles.counterOfferText,
                            { color: BRAND_ORANGE },
                          ]}
                        >
                          {t.counterOfferBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <View style={styles.metaRow}>
                    <Text style={[styles.timeText, { color: colors.subText }]}>
                      {item.time}
                    </Text>
                    {isMe && renderMessageTick(item.status)}
                  </View>
                </View>
              );
            }

            return (
              <View
                style={[
                  styles.bubble,
                  isMe
                    ? styles.myBubble
                    : [
                        styles.sellerBubble,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                        },
                      ],
                ]}
              >
                {media.imageUri && (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() => setPreviewPhotoUri(media.imageUri || null)}
                  >
                    <Image
                      source={{ uri: media.imageUri }}
                      style={styles.attachedPhoto}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                )}

                {media.audioUri ? (
                  <VoiceMessageBubble
                    audioUri={media.audioUri}
                    isMe={isMe}
                    time={item.time}
                    tickNode={isMe ? renderMessageTick(item.status) : null}
                  />
                ) : (
                  <>
                    {media.caption.length > 0 && (
                      <Text
                        style={[
                          styles.msgText,
                          {
                            color: isMe ? "#FFFFFF" : colors.text,
                            marginTop: media.imageUri ? 6 : 0,
                          },
                        ]}
                      >
                        {media.caption}
                      </Text>
                    )}

                    <View style={styles.metaRow}>
                      <Text
                        style={[
                          styles.timeText,
                          isMe ? styles.myTimeText : { color: colors.subText },
                        ]}
                      >
                        {item.time}
                      </Text>
                      {isMe && renderMessageTick(item.status)}
                    </View>
                  </>
                )}
              </View>
            );
          }}
        />
      </View>

      {/* Pending Photo Attachment Preview Strip */}
      {pendingPhotoUri && (
        <View
          style={[
            styles.pendingPhotoBar,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              transform: [{ translateY: liftUpAmount }],
            },
          ]}
        >
          <Image
            source={{ uri: pendingPhotoUri }}
            style={styles.pendingPhotoThumb}
          />
          <Text
            style={[styles.pendingPhotoLabel, { color: colors.text }]}
            numberOfLines={1}
          >
            {language === "hi" ? "फ़ोटो तैयार है" : "Photo ready to send"}
          </Text>
          <TouchableOpacity onPress={() => setPendingPhotoUri(null)}>
            <MaterialCommunityIcons
              name="close-circle"
              size={22}
              color="#DC2626"
            />
          </TouchableOpacity>
        </View>
      )}

      {/* Recording Active Strip */}
      {recorderState.isRecording && (
        <View
          style={[
            styles.recordingBar,
            { transform: [{ translateY: liftUpAmount }] },
          ]}
        >
          <MaterialCommunityIcons
            name="record-circle"
            size={18}
            color="#DC2626"
          />
          <Text style={styles.recordingText}>
            {language === "hi"
              ? "वॉयस रिकॉर्डिंग जारी है... भेजने के लिए माइक दबाएं"
              : "Recording voice... Tap mic again to send"}
          </Text>
        </View>
      )}

      {/* Bottom Quick Replies + Attach Photo + Input + Mic/Send */}
      <View
        style={[
          styles.bottomDock,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom:
              keyboardHeight > 0 ? 12 : Math.max(insets.bottom, 12),
            transform: [{ translateY: liftUpAmount }],
          },
        ]}
      >
        {!isAnyBlocked && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.quickRepliesRow}
          >
            {quickReplies.map((qr) => (
              <TouchableOpacity
                key={qr}
                style={[
                  styles.quickReplyChip,
                  {
                    backgroundColor: colors.softTealBg,
                    borderColor: colors.softTealBorder,
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => handleSend(qr)}
              >
                <Text
                  style={[styles.quickReplyText, { color: colors.tealText }]}
                >
                  {qr}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <View style={styles.inputRow}>
          <TouchableOpacity
            style={[
              styles.attachBtn,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
              },
            ]}
            disabled={isAnyBlocked || uploadingMedia}
            activeOpacity={0.8}
            onPress={handleOpenAttachMenu}
          >
            <MaterialCommunityIcons
              name="image-plus"
              size={21}
              color={BRAND_ORANGE}
            />
          </TouchableOpacity>

          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
                color: colors.text,
              },
              isAnyBlocked && {
                backgroundColor: colors.iconBg,
                color: colors.subText,
              },
            ]}
            placeholder={
              isAnyBlocked
                ? language === "hi"
                  ? "यूज़र ब्लॉक है..."
                  : "User blocked hai..."
                : t.typeMessagePlaceholder
            }
            placeholderTextColor={colors.subText}
            value={text}
            onChangeText={setText}
            editable={!isAnyBlocked}
            multiline
            onFocus={() => {
              setTimeout(() => {
                flatListRef.current?.scrollToEnd({ animated: true });
              }, 150);
            }}
          />

          {uploadingMedia ? (
            <View style={styles.sendBtn}>
              <ActivityIndicator size="small" color="#FFFFFF" />
            </View>
          ) : text.trim().length > 0 || pendingPhotoUri ? (
            <TouchableOpacity
              style={[styles.sendBtn, isAnyBlocked && styles.disabledSendBtn]}
              disabled={isAnyBlocked}
              activeOpacity={0.85}
              onPress={() => handleSend()}
            >
              <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.sendBtn,
                recorderState.isRecording && { backgroundColor: "#DC2626" },
                isAnyBlocked && styles.disabledSendBtn,
              ]}
              disabled={isAnyBlocked}
              activeOpacity={0.85}
              onPress={handleToggleVoiceRecording}
            >
              <MaterialCommunityIcons
                name={recorderState.isRecording ? "stop" : "microphone"}
                size={21}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Full Photo Preview Modal */}
      <Modal
        visible={Boolean(previewPhotoUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewPhotoUri(null)}
      >
        <View style={styles.photoPreviewBackdrop}>
          <TouchableOpacity
            style={styles.photoPreviewClose}
            onPress={() => setPreviewPhotoUri(null)}
          >
            <MaterialCommunityIcons name="close" size={26} color="#FFFFFF" />
          </TouchableOpacity>
          {previewPhotoUri && (
            <Image
              source={{ uri: previewPhotoUri }}
              style={styles.photoPreviewFull}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>

      {/* 3-Dot Action Menu Modal */}
      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <TouchableOpacity
          style={styles.menuBackdrop}
          activeOpacity={1}
          onPress={() => setMenuVisible(false)}
        >
          <View
            style={[
              styles.menuCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              style={styles.menuItem}
              onPress={handleDeleteChat}
            >
              <Text style={styles.deleteMenuText}>
                {language === "hi" ? "चैट हटाएं" : "Delete chat"}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.menuDivider, { backgroundColor: colors.divider }]}
            />

            <TouchableOpacity
              style={styles.menuItem}
              onPress={handleReportUser}
            >
              <Text style={[styles.menuItemText, { color: colors.text }]}>
                {language === "hi" ? "यूज़र की रिपोर्ट करें" : "Report user"}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.menuDivider, { backgroundColor: colors.divider }]}
            />

            <TouchableOpacity
              style={styles.menuItem}
              onPress={handleToggleBlockUser}
            >
              <Text style={styles.deleteMenuText}>
                {isBlockedByMe
                  ? language === "hi"
                    ? "अनब्लॉक करें"
                    : "Unblock user"
                  : language === "hi"
                  ? "यूज़र ब्लॉक करें"
                  : "Block user"}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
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
  notFoundText: { fontSize: 16, fontWeight: "600" },
  backFallbackBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
  },
  backFallbackText: { color: "#FFFFFF", fontWeight: "700" },

  orangeHeader: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 12,
    paddingBottom: 34,
    overflow: "hidden",
    position: "relative",
  },
  decorCircleRight: {
    position: "absolute",
    top: -30,
    right: -35,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  topHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWrap: {
    position: "relative",
    width: 40,
    height: 40,
  },
  avatarImg: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    backgroundColor: "#E5E7EB",
  },
  onlineDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#22C55E",
    borderWidth: 2,
    borderColor: BRAND_ORANGE,
  },
  headerTitleBox: {
    flex: 1,
  },
  headerName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  onlineStatusText: {
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.9)",
    fontWeight: "600",
    marginTop: 1,
  },
  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#FFFFFF",
    elevation: 2,
  },
  callBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: BRAND_ORANGE,
  },
  threeDotsBtn: {
    paddingHorizontal: 4,
    paddingVertical: 4,
  },

  curvedSheet: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -22,
    overflow: "hidden",
  },
  adStrip: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 12,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1,
    gap: 9,
  },
  adTagBadge: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  adStripTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
  },
  adStripPrice: {
    fontSize: 14,
    fontWeight: "800",
  },
  blockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  blockedBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  unblockInlineBtn: {
    backgroundColor: "#DC2626",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
  },
  unblockInlineText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "800",
  },

  msgList: { padding: 14, gap: 10 },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
  myBubble: {
    alignSelf: "flex-end",
    backgroundColor: BRAND_ORANGE,
    borderBottomRightRadius: 4,
    elevation: 2,
  },
  sellerBubble: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  attachedPhoto: {
    width: 210,
    height: 160,
    borderRadius: 12,
    backgroundColor: "#E5E7EB",
  },
  voiceBubbleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 175,
  },
  playCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  voiceLabelText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  msgText: { fontSize: 14, lineHeight: 20 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 4,
  },
  timeText: {
    fontSize: 10,
    fontWeight: "600",
  },
  myTimeText: { color: "rgba(255, 255, 255, 0.88)" },

  offerCardBubble: {
    width: "85%",
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 13,
    elevation: 2,
  },
  offerRight: {
    alignSelf: "flex-end",
  },
  offerLeft: {
    alignSelf: "flex-start",
  },
  offerCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 4,
  },
  offerCardTag: {
    fontSize: 11,
    fontWeight: "900",
    color: BRAND_ORANGE,
    letterSpacing: 0.5,
  },
  offerCardAmount: {
    fontSize: 22,
    fontWeight: "900",
  },
  offerCardAsking: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 1,
  },
  offerCardNote: {
    fontSize: 13,
    fontStyle: "italic",
    marginTop: 6,
  },
  offerActionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    marginBottom: 4,
  },
  acceptOfferBtn: {
    flex: 1.25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#16A34A",
    paddingVertical: 8,
    borderRadius: 18,
  },
  acceptOfferText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "800",
  },
  counterOfferBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.3,
    paddingVertical: 8,
    borderRadius: 18,
  },
  counterOfferText: {
    fontSize: 12.5,
    fontWeight: "800",
  },

  pendingPhotoBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    gap: 10,
  },
  pendingPhotoThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
  },
  pendingPhotoLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
  },
  recordingBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: "#FECACA",
  },
  recordingText: {
    color: "#DC2626",
    fontSize: 12,
    fontWeight: "700",
    flex: 1,
  },

  bottomDock: {
    borderTopWidth: 1,
    paddingTop: 8,
    zIndex: 20,
    elevation: 10,
  },
  quickRepliesRow: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 8,
  },
  quickReplyChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  quickReplyText: {
    fontSize: 12,
    fontWeight: "700",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
  },
  attachBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 10,
    minHeight: 44,
    maxHeight: 110,
    fontSize: 14.5,
  },
  sendBtn: {
    backgroundColor: BRAND_ORANGE,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  disabledSendBtn: {
    backgroundColor: "#9CA3AF",
  },

  photoPreviewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    justifyContent: "center",
    alignItems: "center",
  },
  photoPreviewClose: {
    position: "absolute",
    top: 48,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  photoPreviewFull: {
    width: "100%",
    height: "80%",
  },

  menuBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.28)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 72,
    paddingRight: 14,
  },
  menuCard: {
    width: 185,
    borderRadius: 16,
    paddingVertical: 4,
    elevation: 6,
    borderWidth: 1,
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: "600",
  },
  deleteMenuText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#DC2626",
  },
  menuDivider: {
    height: 1,
  },
});