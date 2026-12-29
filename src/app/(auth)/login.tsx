import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import Logo from "../../components/Logo";
import AppModal from "../../components/AppModal";
import { colors } from "../../styles/styles";

/**
 * Login & Register Screen - Mengikuti referensi desain modern Temu Barang
 * dengan palet Maroon (#581825) & Soft Pink (#FBEAEB).
 * Role user tetap ditetapkan oleh backend trigger (public.profiles).
 */
export default function LoginScreen() {
  const [isRegistering, setIsRegistering] = useState<boolean>(false);
  const [callsign, setCallsign] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    tone: "success" | "info" | "danger";
  }>({
    visible: false,
    title: "",
    message: "",
    tone: "info",
  });

  const handleAuth = async () => {
    setErrorMsg(null);

    const cleanEmail = email.trim();
    const cleanPassword = password.trim();
    const cleanCallsign = callsign.trim();

    if (!cleanEmail || !cleanPassword) {
      setErrorMsg("Email dan kata sandi wajib diisi.");
      return;
    }

    if (cleanPassword.length < 6) {
      setErrorMsg("Kata sandi minimal harus terdiri dari 6 karakter.");
      return;
    }

    if (isRegistering && !cleanCallsign) {
      setErrorMsg("Nama lengkap / panggilan wajib diisi untuk pendaftaran.");
      return;
    }

    setLoading(true);

    try {
      if (!isSupabaseConfigured) {
        setInfoModal({
          visible: true,
          title: "Mode Demo Offline",
          message:
            "Kredensial Supabase di file .env belum diisi. Silakan isi Project URL & Anon Key terlebih dahulu.",
          tone: "info",
        });
        setLoading(false);
        return;
      }

      if (isRegistering) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: {
            data: {
              callsign: cleanCallsign,
              nama: cleanCallsign,
            },
          },
        });

        if (error) {
          setErrorMsg(error.message);
        } else if (!data.session) {
          setInfoModal({
            visible: true,
            title: "Pendaftaran Berhasil",
            message:
              "Akun Anda berhasil didaftarkan sebagai User. Silakan masuk menggunakan email dan kata sandi Anda.",
            tone: "success",
          });
          setIsRegistering(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPassword,
        });

        if (error) {
          try {
            const { data: exists } = await supabase.rpc("check_email_exists", {
              email_input: cleanEmail,
            });

            if (exists === false) {
              setErrorMsg(
                "Akun tidak terdaftar di sistem. Silakan daftar akun terlebih dahulu."
              );
            } else {
              setErrorMsg("Email atau kata sandi yang Anda masukkan salah.");
            }
          } catch {
            if (
              error.message.toLowerCase().includes("user not found") ||
              error.message.toLowerCase().includes("not registered")
            ) {
              setErrorMsg(
                "Akun tidak terdaftar di sistem. Silakan daftar akun terlebih dahulu."
              );
            } else {
              setErrorMsg("Email atau kata sandi yang Anda masukkan salah.");
            }
          }
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan sistem."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={loginStyles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={loginStyles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Header Brand */}
          <View style={loginStyles.brandRow}>
            <Logo variant="full" size="medium" />
          </View>

          {/* 2. Soft Pink Illustration Card (Sesuai 01_login.png) */}
          {!isRegistering ? (
            <View style={loginStyles.heroBox}>
              <View style={loginStyles.heroRingOuter}>
                <View style={loginStyles.heroRingInner}>
                  <View style={loginStyles.heroBadge}>
                    <Ionicons name="search" size={38} color="#FFFFFF" />
                  </View>
                </View>
              </View>

              <View style={[loginStyles.floatChip, loginStyles.floatTopLeft]}>
                <Ionicons name="location-outline" size={18} color={colors.primary} />
              </View>
              <View style={[loginStyles.floatChip, loginStyles.floatBottomRight]}>
                <Ionicons name="archive-outline" size={18} color={colors.primary} />
              </View>
            </View>
          ) : null}

          {/* 3. Heading */}
          <Text style={loginStyles.heading}>
            {isRegistering ? "Buat akun baru" : "Selamat datang!"}
          </Text>
          <Text style={loginStyles.subheading}>
            {isRegistering
              ? "Daftar dengan akun UMM untuk melaporkan atau mengklaim barang."
              : "Masuk untuk mencari dan menemukan barang di lingkungan kampus."}
          </Text>

          {/* 4. Error Banner */}
          {errorMsg ? (
            <View style={loginStyles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color="#DC2626" />
              <Text style={loginStyles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {/* 5. Form Inputs */}
          <View style={loginStyles.form}>
            {isRegistering ? (
              <View style={loginStyles.field}>
                <Text style={loginStyles.label}>Nama lengkap</Text>
                <View style={loginStyles.inputWrap}>
                  <Ionicons
                    name="person-outline"
                    size={18}
                    color={colors.textSecondary}
                    style={loginStyles.inputIcon}
                  />
                  <TextInput
                    style={loginStyles.input}
                    placeholder="Contoh: Abex atau Mahasiswa UMM"
                    placeholderTextColor={colors.textMuted}
                    value={callsign}
                    onChangeText={setCallsign}
                    autoCapitalize="words"
                    editable={!loading}
                  />
                </View>
              </View>
            ) : null}

            <View style={loginStyles.field}>
              <Text style={loginStyles.label}>Email</Text>
              <View style={loginStyles.inputWrap}>
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={colors.textSecondary}
                  style={loginStyles.inputIcon}
                />
                <TextInput
                  style={loginStyles.input}
                  placeholder="nama@webmail.umm.ac.id"
                  placeholderTextColor={colors.textMuted}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading}
                />
              </View>
            </View>

            <View style={loginStyles.field}>
              <Text style={loginStyles.label}>Kata sandi</Text>
              <View style={loginStyles.inputWrap}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={colors.textSecondary}
                  style={loginStyles.inputIcon}
                />
                <TextInput
                  style={loginStyles.input}
                  placeholder="Minimal 6 karakter"
                  placeholderTextColor={colors.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading}
                />
                <Pressable
                  onPress={() => setShowPassword((p) => !p)}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={19}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>

            {!isRegistering ? (
              <Pressable
                onPress={() =>
                  setInfoModal({
                    visible: true,
                    title: "Lupa Kata Sandi?",
                    message:
                      "Hubungi Admin Temu Barang atau reset kata sandi melalui email terdaftar Anda.",
                    tone: "info",
                  })
                }
                style={{ alignSelf: "flex-end" }}
              >
                <Text style={loginStyles.forgotText}>Lupa kata sandi?</Text>
              </Pressable>
            ) : null}

            {/* Primary CTA */}
            <Pressable
              onPress={handleAuth}
              disabled={loading}
              style={[
                loginStyles.ctaBtn,
                loading && { backgroundColor: colors.primaryMuted },
              ]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={loginStyles.ctaText}>
                  {isRegistering ? "Daftar sekarang" : "Masuk"}
                </Text>
              )}
            </Pressable>

            {/* Switch Mode */}
            <Pressable
              onPress={() => {
                setErrorMsg(null);
                setIsRegistering((prev) => !prev);
              }}
              style={loginStyles.switchBtn}
            >
              <Text style={loginStyles.switchText}>
                {isRegistering ? "Sudah punya akun? " : "Belum punya akun? "}
                <Text style={loginStyles.switchAccent}>
                  {isRegistering ? "Masuk di sini" : "Daftar sekarang"}
                </Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppModal
        visible={infoModal.visible}
        onClose={() => setInfoModal((p) => ({ ...p, visible: false }))}
        title={infoModal.title}
        message={infoModal.message}
        tone={infoModal.tone}
      />
    </SafeAreaView>
  );
}

const loginStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 32,
  },
  brandRow: {
    marginBottom: 20,
  },
  heroBox: {
    height: 176,
    borderRadius: 24,
    backgroundColor: colors.secondaryTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
    position: "relative",
    overflow: "hidden",
  },
  heroRingOuter: {
    width: 164,
    height: 164,
    borderRadius: 82,
    backgroundColor: "rgba(88, 24, 37, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroRingInner: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(88, 24, 37, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroBadge: {
    width: 78,
    height: 78,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-6deg" }],
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
      },
      android: { elevation: 6 },
    }),
  },
  floatChip: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
      },
      android: { elevation: 3 },
    }),
  },
  floatTopLeft: {
    top: 22,
    left: 26,
    transform: [{ rotate: "-8deg" }],
  },
  floatBottomRight: {
    bottom: 22,
    right: 26,
    transform: [{ rotate: "8deg" }],
  },
  heading: {
    fontSize: 25,
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.6,
  },
  subheading: {
    fontSize: 13.5,
    color: colors.textSecondary,
    lineHeight: 19,
    marginTop: 5,
    marginBottom: 18,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "700",
    color: "#B91C1C",
  },
  form: {
    gap: 14,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: "500",
  },
  forgotText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.primary,
  },
  ctaBtn: {
    backgroundColor: colors.primary,
    borderRadius: 9999,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.28,
        shadowRadius: 8,
      },
      android: { elevation: 4 },
    }),
  },
  ctaText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  switchBtn: {
    paddingVertical: 10,
    alignItems: "center",
  },
  switchText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  switchAccent: {
    color: colors.primary,
    fontWeight: "800",
  },
});
