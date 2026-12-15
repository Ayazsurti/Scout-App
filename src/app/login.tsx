import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const BRAND_ORANGE = "#E64A00";
const TRACK_HEIGHT = 56;
const THUMB_SIZE = 48;
const TRACK_PADDING = 4;

export default function LoginScreen() {
  const { login } = useAuth();

  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Email OTP Verification States
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Swipe Slider Animation States
  const [trackWidth, setTrackWidth] = useState(300);
  const maxSlide = Math.max(trackWidth - THUMB_SIZE - TRACK_PADDING * 2, 10);
  const maxSlideRef = useRef(maxSlide);
  maxSlideRef.current = maxSlide;

  const slideX = useRef(new Animated.Value(0)).current;
  const submitRef = useRef<() => void>(() => {});
  const submittingRef = useRef(submitting);
  submittingRef.current = submitting;

  const resetSlider = () => {
    Animated.spring(slideX, {
      toValue: 0,
      useNativeDriver: false,
      bounciness: 6,
    }).start();
  };

  useEffect(() => {
    resetSlider();
  }, [isSignup]);

  // Resend OTP Countdown Timer
  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const handleEmailChange = (text: string) => {
    setEmail(text);
    const normalized = text.trim().toLowerCase();
    if (isEmailVerified && normalized !== verifiedEmail) {
      setIsEmailVerified(false);
      setVerifiedEmail("");
      setOtp("");
      setOtpSent(false);
    }
  };

  const handleSendEmailOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      Alert.alert("Invalid Email", "Pehle sahi Email address daalein.");
      return;
    }

    if (sendingOtp || resendSeconds > 0) return;

    setSendingOtp(true);
    try {
      // Check karein ki email pehle se users table mein registered to nahi hai
      const { data: existingEmail, error: emailCheckErr } = await supabase
        .from("users")
        .select("id")
        .eq("email", cleanEmail)
        .maybeSingle();

      if (emailCheckErr) {
        Alert.alert("Error", emailCheckErr.message);
        return;
      }

      if (existingEmail) {
        Alert.alert(
          "Already Registered",
          "Yeh Email pehle se registered hai. Log In karein."
        );
        return;
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (error) {
        Alert.alert("OTP Error", error.message);
        return;
      }

      setOtpSent(true);
      setIsEmailVerified(false);
      setOtp("");
      setResendSeconds(60);
      Alert.alert(
        "OTP Sent",
        `Aapke email (${cleanEmail}) par verification OTP bhej diya gaya hai. Inbox ya Spam folder check karein.`
      );
    } catch {
      Alert.alert(
        "Connection Error",
        "OTP bhejne mein samasya aayi. Internet check karein."
      );
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    if (cleanOtp.length < 6) {
      Alert.alert(
        "Invalid OTP",
        "Kripya email par aaya poora OTP code daalein."
      );
      return;
    }

    if (verifyingOtp) return;

    setVerifyingOtp(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanOtp,
        type: "email",
      });

      if (error) {
        Alert.alert(
          "Verification Failed",
          "Galat ya expired OTP hai. Sahi OTP daalein ya Resend karein."
        );
        return;
      }

      setIsEmailVerified(true);
      setVerifiedEmail(cleanEmail);
      setOtpSent(false);
      setOtp("");
      Alert.alert(
        "Email Verified",
        "Aapka Email successfully verify ho gaya hai! Ab baaki details bharkar Sign Up karein."
      );
    } catch {
      Alert.alert("Error", "OTP verify nahi ho saka. Dobara koshish karein.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const validateSignup = (): boolean => {
    if (
      !name.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !password.trim() ||
      !confirmPassword.trim()
    ) {
      Alert.alert(
        "Required Fields",
        "Full Name, Email, Mobile Number, Password aur Confirm Password sab bharna zaroori hai."
      );
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      Alert.alert("Invalid Email", "Kripya sahi Email address daalein.");
      return false;
    }

    if (!isEmailVerified || verifiedEmail !== email.trim().toLowerCase()) {
      Alert.alert(
        "Email Not Verified",
        "Account banane se pehle apne Email par OTP bhejkar verify karein."
      );
      return false;
    }

    const digitsOnly = phone.replace(/\D/g, "");
    if (digitsOnly.length !== 10) {
      Alert.alert(
        "Invalid Mobile Number",
        "Kripya 10-digit ka sahi Mobile Number daalein."
      );
      return false;
    }

    if (password.includes(",") || password.includes(".")) {
      Alert.alert(
        "Not Supported",
        "Password mein comma (,) aur dot (.) allow nahi hain."
      );
      return false;
    }

    const strongPasswordRegex =
      /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z0-9.,\s])[^.,\s]{8,}$/;

    if (!strongPasswordRegex.test(password)) {
      Alert.alert(
        "Weak Password",
        "Strong password daalein (Example: Abcd@123)\n\n• Kam se kam 8 characters\n• 1 Capital letter (A-Z)\n• 1 Small letter (a-z)\n• 1 Number (0-9)\n• 1 Special symbol (jaise @ # $ %)\n• Comma (,) aur Dot (.) allowed nahi hain"
      );
      return false;
    }

    if (password !== confirmPassword) {
      Alert.alert(
        "Password Mismatch",
        "Password aur Confirm Password same hone chahiye."
      );
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (submittingRef.current) return;

    if (isSignup) {
      if (!validateSignup()) {
        resetSlider();
        return;
      }
    } else {
      if (!phone.trim() || !password.trim()) {
        Alert.alert(
          "Missing Fields",
          "Mobile Number aur Password dono bharein."
        );
        resetSlider();
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSignup) {
        const cleanPhone = phone.replace(/\D/g, "");
        const cleanEmail = email.trim().toLowerCase();

        const { data: existing, error: checkErr } = await supabase
          .from("users")
          .select("id")
          .eq("phone", cleanPhone)
          .maybeSingle();

        if (checkErr) {
          Alert.alert("Error", checkErr.message);
          resetSlider();
          return;
        }

        if (existing) {
          Alert.alert(
            "Already Registered",
            "Yeh mobile number pehle se registered hai. Log In karein."
          );
          resetSlider();
          return;
        }

        const { data: newUser, error: insertErr } = await supabase
          .from("users")
          .insert([
            {
              name: name.trim(),
              email: cleanEmail,
              phone: cleanPhone,
              city: "Surat",
              password: password,
            },
          ])
          .select("id, name, phone, city")
          .single();

        if (insertErr || !newUser) {
          Alert.alert(
            "Signup Error",
            insertErr?.message || "Account nahi ban saka."
          );
          resetSlider();
          return;
        }

        await supabase.auth.signOut().catch(() => {});
        await login(newUser);
      } else {
        const cleanPhone = phone.replace(/\D/g, "") || phone.trim();

        const { data: user, error: loginErr } = await supabase
          .from("users")
          .select("id, name, phone, city")
          .eq("phone", cleanPhone)
          .eq("password", password)
          .maybeSingle();

        if (loginErr) {
          Alert.alert("Login Error", loginErr.message);
          resetSlider();
          return;
        }

        if (!user) {
          Alert.alert("Invalid Login", "Galat mobile number ya password.");
          resetSlider();
          return;
        }

        await login(user);
      }
    } catch {
      Alert.alert(
        "Connection Error",
        "Supabase se connect nahi ho paya. Internet check karein."
      );
      resetSlider();
    } finally {
      setSubmitting(false);
    }
  };

  submitRef.current = handleSubmit;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > Math.abs(gesture.dy) && Math.abs(gesture.dx) > 4,
      onPanResponderMove: (_, gesture) => {
        if (submittingRef.current) return;
        const clamped = Math.max(0, Math.min(gesture.dx, maxSlideRef.current));
        slideX.setValue(clamped);
      },
      onPanResponderRelease: (_, gesture) => {
        if (submittingRef.current) return;
        if (gesture.dx >= maxSlideRef.current * 0.65) {
          Animated.timing(slideX, {
            toValue: maxSlideRef.current,
            duration: 140,
            useNativeDriver: false,
          }).start(() => {
            submitRef.current();
          });
        } else {
          resetSlider();
        }
      },
    })
  ).current;

  const switchMode = (signupMode: boolean) => {
    setIsSignup(signupMode);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setOtp("");
    setOtpSent(false);
    setIsEmailVerified(false);
    setVerifiedEmail("");
    setResendSeconds(0);
  };

  const labelOpacity = slideX.interpolate({
    inputRange: [0, maxSlide * 0.6],
    outputRange: [1, 0.15],
    extrapolate: "clamp",
  });

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollGrow}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Top Vibrant Orange Header */}
          <View style={styles.headerContainer}>
            <View style={styles.decorCircleLeft} />
            <View style={styles.decorCircleRight} />
            <View style={styles.decorWaveBottom} />

            <Text style={styles.brandTitle}>Scout</Text>
            <Text style={styles.heroHeading}>
              {isSignup ? "Create Account" : "Welcome Back"}
            </Text>
            <Text style={styles.heroSubtitle}>
              {isSignup
                ? "Join today and find local deals."
                : "Sign in to start buying and selling."}
            </Text>
          </View>

          {/* Bottom White Rounded Card */}
          <View style={styles.whiteSheet}>
            {/* Segmented Pill Tabs */}
            <View style={styles.tabContainer}>
              <TouchableOpacity
                style={[styles.tabPill, !isSignup && styles.tabPillActive]}
                activeOpacity={0.85}
                onPress={() => switchMode(false)}
              >
                <Text
                  style={[styles.tabText, !isSignup && styles.tabTextActive]}
                >
                  Log In
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabPill, isSignup && styles.tabPillActive]}
                activeOpacity={0.85}
                onPress={() => switchMode(true)}
              >
                <Text
                  style={[styles.tabText, isSignup && styles.tabTextActive]}
                >
                  Sign Up
                </Text>
              </TouchableOpacity>
            </View>

            {/* Sign Up Extra Fields */}
            {isSignup && (
              <>
                <Text style={styles.fieldLabel}>Full Name</Text>
                <View style={styles.inputBox}>
                  <MaterialCommunityIcons
                    name="account-outline"
                    size={20}
                    color="#4B5563"
                    style={styles.leftIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter your full name"
                    placeholderTextColor="#9CA3AF"
                    value={name}
                    onChangeText={setName}
                  />
                </View>

                <Text style={styles.fieldLabel}>Email Verification *</Text>
                <View
                  style={[
                    styles.inputBox,
                    isEmailVerified && styles.verifiedInputBox,
                  ]}
                >
                  <MaterialCommunityIcons
                    name={
                      isEmailVerified
                        ? "email-check-outline"
                        : "email-outline"
                    }
                    size={20}
                    color={isEmailVerified ? "#15803D" : "#4B5563"}
                    style={styles.leftIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter your email address"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={handleEmailChange}
                  />

                  {isEmailVerified ? (
                    <View style={styles.verifiedPill}>
                      <MaterialCommunityIcons
                        name="check-circle"
                        size={14}
                        color="#15803D"
                      />
                      <Text style={styles.verifiedPillText}>Verified</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={[
                        styles.sendOtpBtn,
                        (sendingOtp || resendSeconds > 0) &&
                          styles.sendOtpBtnDisabled,
                      ]}
                      activeOpacity={0.85}
                      disabled={sendingOtp || resendSeconds > 0}
                      onPress={handleSendEmailOtp}
                    >
                      {sendingOtp ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.sendOtpBtnText}>
                          {resendSeconds > 0
                            ? `${resendSeconds}s`
                            : otpSent
                            ? "Resend"
                            : "Send OTP"}
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}
                </View>

                {/* OTP Input Box (Shown after Send OTP until verified) */}
                {otpSent && !isEmailVerified && (
                  <View style={styles.otpSection}>
                    <Text style={styles.otpHelperText}>
                      Email par bheja gaya OTP code neeche daalein:
                    </Text>
                    <View style={styles.otpRow}>
                      <View style={[styles.inputBox, styles.otpInputBox]}>
                        <MaterialCommunityIcons
                          name="shield-key-outline"
                          size={20}
                          color={BRAND_ORANGE}
                          style={styles.leftIcon}
                        />
                        <TextInput
                          style={styles.textInput}
                          placeholder="Enter Email OTP"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="number-pad"
                          maxLength={8}
                          value={otp}
                          onChangeText={setOtp}
                        />
                      </View>

                      <TouchableOpacity
                        style={styles.verifyOtpBtn}
                        activeOpacity={0.85}
                        disabled={verifyingOtp}
                        onPress={handleVerifyEmailOtp}
                      >
                        {verifyingOtp ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <Text style={styles.verifyOtpBtnText}>Verify</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </>
            )}

            {/* Mobile Number Field */}
            <Text style={styles.fieldLabel}>Mobile Number</Text>
            <View style={styles.inputBox}>
              <MaterialCommunityIcons
                name={isSignup ? "phone-outline" : "cellphone"}
                size={20}
                color="#4B5563"
                style={styles.leftIcon}
              />
              <TextInput
                style={styles.textInput}
                placeholder={
                  isSignup
                    ? "Enter 10-digit mobile number"
                    : "Enter your mobile number"
                }
                placeholderTextColor="#9CA3AF"
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={setPhone}
              />
            </View>

            {/* Password Field */}
            <Text style={styles.fieldLabel}>Password</Text>
            <View style={styles.inputBox}>
              <MaterialCommunityIcons
                name="lock-outline"
                size={20}
                color="#4B5563"
                style={styles.leftIcon}
              />
              <TextInput
                style={styles.textInput}
                placeholder={
                  isSignup
                    ? "Enter password (e.g., Abcd@123)"
                    : "Enter your Password"
                }
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity
                style={styles.eyeButton}
                onPress={() => setShowPassword((prev) => !prev)}
              >
                <MaterialCommunityIcons
                  name={showPassword ? "eye-outline" : "eye-off-outline"}
                  size={20}
                  color="#4B5563"
                />
              </TouchableOpacity>
            </View>

            {/* Confirm Password Field (Only on Sign Up) */}
            {isSignup ? (
              <>
                <Text style={styles.fieldLabel}>Confirm Password</Text>
                <View style={styles.inputBox}>
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={20}
                    color="#4B5563"
                    style={styles.leftIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Re-enter your password"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry={!showConfirmPassword}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowConfirmPassword((prev) => !prev)}
                  >
                    <MaterialCommunityIcons
                      name={
                        showConfirmPassword ? "eye-outline" : "eye-off-outline"
                      }
                      size={20}
                      color="#4B5563"
                    />
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              /* Remember Me & Forgot Password Row (Only on Log In) */
              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberRow}
                  activeOpacity={0.75}
                  onPress={() => setRememberMe((prev) => !prev)}
                >
                  <View
                    style={[
                      styles.checkbox,
                      rememberMe && styles.checkboxChecked,
                    ]}
                  >
                    {rememberMe && (
                      <MaterialCommunityIcons
                        name="check"
                        size={13}
                        color="#FFFFFF"
                      />
                    )}
                  </View>
                  <Text style={styles.rememberText}>Remember me</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() =>
                    Alert.alert(
                      "Forgot Password",
                      "Naya password set karne ke liye apne registered mobile number se support@scoutapp.in par sampark karein."
                    )
                  }
                >
                  <Text style={styles.forgotText}>Forgot Password?</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Swipe to Login / Sign Up Pill Slider */}
            <View
              style={styles.sliderTrack}
              onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Animated.Text
                    style={[styles.sliderLabel, { opacity: labelOpacity }]}
                  >
                    {isSignup ? "Swipe to Sign up" : "Swipe to Login"}
                  </Animated.Text>

                  <Animated.View
                    {...panResponder.panHandlers}
                    style={[
                      styles.sliderThumb,
                      { transform: [{ translateX: slideX }] },
                    ]}
                  >
                    <TouchableOpacity
                      style={styles.thumbTouchArea}
                      activeOpacity={0.9}
                      onPress={() => submitRef.current()}
                    >
                      <MaterialCommunityIcons
                        name="chevron-triple-right"
                        size={24}
                        color={BRAND_ORANGE}
                      />
                    </TouchableOpacity>
                  </Animated.View>
                </>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  scrollGrow: {
    flexGrow: 1,
    backgroundColor: "#FFFFFF",
  },
  headerContainer: {
    backgroundColor: BRAND_ORANGE,
    paddingTop: Platform.OS === "android" ? 48 : 62,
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
  decorWaveBottom: {
    position: "absolute",
    bottom: -45,
    left: "15%",
    width: 240,
    height: 110,
    borderRadius: 60,
    backgroundColor: "rgba(255, 160, 90, 0.14)",
  },
  brandTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 0.4,
    marginBottom: 14,
  },
  heroHeading: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 8,
  },
  heroSubtitle: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  whiteSheet: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -28,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 34,
  },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#F3F4F6",
    borderRadius: 28,
    padding: 4,
    marginBottom: 22,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  tabPillActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#9CA3AF",
  },
  tabTextActive: {
    color: "#1F2937",
    fontWeight: "700",
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
    marginBottom: 7,
  },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 14,
    marginBottom: 15,
  },
  verifiedInputBox: {
    borderColor: "#22C55E",
    backgroundColor: "#F0FDF4",
  },
  leftIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: "#111827",
    height: "100%",
  },
  sendOtpBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    marginLeft: 6,
    minWidth: 78,
    alignItems: "center",
    justifyContent: "center",
  },
  sendOtpBtnDisabled: {
    opacity: 0.6,
  },
  sendOtpBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  verifiedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginLeft: 6,
  },
  verifiedPillText: {
    color: "#15803D",
    fontSize: 12,
    fontWeight: "800",
  },
  otpSection: {
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FDBA74",
    borderRadius: 14,
    padding: 12,
    marginBottom: 15,
  },
  otpHelperText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#9A3412",
    marginBottom: 8,
  },
  otpRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  otpInputBox: {
    flex: 1,
    marginBottom: 0,
    height: 46,
    backgroundColor: "#FFFFFF",
  },
  verifyOtpBtn: {
    backgroundColor: "#15803D",
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  verifyOtpBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  eyeButton: {
    padding: 6,
    marginLeft: 4,
  },
  optionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
    marginBottom: 24,
  },
  rememberRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#9CA3AF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    backgroundColor: "#FFFFFF",
  },
  checkboxChecked: {
    backgroundColor: BRAND_ORANGE,
    borderColor: BRAND_ORANGE,
  },
  rememberText: {
    fontSize: 13,
    color: "#374151",
    fontWeight: "500",
  },
  forgotText: {
    fontSize: 13,
    color: BRAND_ORANGE,
    fontWeight: "600",
  },
  sliderTrack: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: BRAND_ORANGE,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
    position: "relative",
    overflow: "hidden",
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  sliderLabel: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  sliderThumb: {
    position: "absolute",
    left: TRACK_PADDING,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  thumbTouchArea: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
});