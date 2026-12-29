import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import BottomSheetModal from "../components/BottomSheetModal";
import AppModal, { AppModalTone } from "../components/AppModal";
import { colors } from "../styles/styles";

const PRODI_OPTIONS = [
  "Informatika",
  "Teknik Elektro",
  "Teknik Mesin",
  "Teknik Sipil",
  "Manajemen",
  "Akuntansi",
  "Ilmu Komunikasi",
  "Kedokteran",
  "Lainnya",
];

/**
 * Edit Profil Screen - Sesuai referensi 15_edit_profil.png.
 * Menyimpan ke tabel public.profiles (nama) & user_metadata Supabase Auth.
 */
export default function EditProfilScreen() {
  const router = useRouter();
  const { user, profile, refreshProfile } = useAuth();

  const initialNama =
    profile?.nama ||
    (user?.user_metadata?.callsign as string) ||
    (user?.user_metadata?.nama as string) ||
    "Mahasiswa UMM";

  const [nama, setNama] = useState<string>(initialNama);
  const [prodi, setProdi] = useState<string>(
    (user?.user_metadata?.prodi as string) || "Informatika"
  );
  const [telepon, setTelepon] = useState<string>(
    (user?.user_metadata?.telepon as string) || ""
  );
  const [bio, setBio] = useState<string>(
    (user?.user_metadata?.bio as string) ||
      "Mahasiswa Universitas Muhammadiyah Malang."
  );
  const [saving, setSaving] = useState<boolean>(false);
  const [showProdiSheet, setShowProdiSheet] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    title: string;
    message: string;
    tone: AppModalTone;
    onConfirm?: () => void;
  }>({
    visible: false,
    title: "",
    message: "",
    tone: "info",
  });

  const handleSimpan = async () => {
    const cleanNama = nama.trim();
    if (!cleanNama) {
      setFeedback({
        visible: true,
        title: "Nama Wajib Diisi",
        message: "Nama lengkap tidak boleh kosong.",
        tone: "danger",
      });
      return;
    }

    setSaving(true);
    try {
      if (isSupabaseConfigured && user?.id) {
        const { error: profileErr } = await supabase
          .from("profiles")
          .update({ nama: cleanNama })
          .eq("id", user.id);

        if (profileErr) {
          throw new Error(profileErr.message);
        }

        const { error: authErr } = await supabase.auth.updateUser({
          data: {
            callsign: cleanNama,
            nama: cleanNama,
            prodi,
            telepon: telepon.trim(),
            bio: bio.trim(),
          },
        });

        if (authErr) {
          throw new Error(authErr.message);
        }

        await refreshProfile();
      }

      setFeedback({
        visible: true,
        title: "Profil Diperbarui",
        message: "Perubahan profil Anda berhasil disimpan.",
        tone: "success",
        onConfirm: () => {
          setFeedback((p) => ({ ...p, visible: false }));
          router.back();
        },
      });
    } catch (err) {
      setFeedback({
        visible: true,
        title: "Gagal Menyimpan Profil",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memperbarui profil.",
        tone: "danger",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={editStyles.safe} edges={["top"]}>
      <View style={editStyles.header}>
        <Pressable onPress={() => router.back()} style={editStyles.backBtn}>
          <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
        </Pressable>
        <Text style={editStyles.headerTitle}>Edit profil</Text>
        <View style={{ width: 38 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={editStyles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Avatar */}
          <View style={editStyles.avatarSection}>
            <View style={editStyles.avatar}>
              <Text style={editStyles.avatarText}>
                {nama.trim().slice(0, 2).toUpperCase() || "UM"}
              </Text>
            </View>
            <Text style={editStyles.avatarHint}>
              Avatar otomatis dari inisial nama
            </Text>
          </View>

          <Text style={editStyles.label}>Nama lengkap</Text>
          <View style={editStyles.inputWrap}>
            <Ionicons name="person-outline" size={18} color={colors.textSecondary} />
            <TextInput
              style={editStyles.input}
              value={nama}
              onChangeText={setNama}
              placeholder="Nama lengkap"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <Text style={editStyles.label}>Email</Text>
          <View style={[editStyles.inputWrap, { backgroundColor: colors.surfaceSecondary }]}>
            <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={[editStyles.input, { color: colors.textSecondary }]}
              value={user?.email || ""}
              editable={false}
            />
          </View>

          <Text style={editStyles.label}>Program studi</Text>
          <Pressable
            onPress={() => setShowProdiSheet(true)}
            style={editStyles.selectWrap}
          >
            <Text style={editStyles.selectText}>{prodi}</Text>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>

          <Text style={editStyles.label}>Nomor telepon</Text>
          <View style={editStyles.inputWrap}>
            <TextInput
              style={editStyles.input}
              value={telepon}
              onChangeText={setTelepon}
              placeholder="08xxxxxxxxxx"
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
            />
          </View>

          <Text style={editStyles.label}>Bio (opsional)</Text>
          <TextInput
            style={editStyles.textArea}
            value={bio}
            onChangeText={setBio}
            placeholder="Ceritakan singkat tentang Anda..."
            placeholderTextColor={colors.textMuted}
            multiline
          />
        </ScrollView>

        <View style={editStyles.footer}>
          <Pressable
            onPress={handleSimpan}
            disabled={saving}
            style={editStyles.saveBtn}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={editStyles.saveText}>Simpan perubahan</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <BottomSheetModal
        visible={showProdiSheet}
        onClose={() => setShowProdiSheet(false)}
        title="Pilih Program Studi"
      >
        <View style={{ gap: 6 }}>
          {PRODI_OPTIONS.map((item) => {
            const active = prodi === item;
            return (
              <Pressable
                key={item}
                onPress={() => {
                  setProdi(item);
                  setShowProdiSheet(false);
                }}
                style={[
                  editStyles.pickerRow,
                  active && { backgroundColor: colors.secondaryTint },
                ]}
              >
                <Text
                  style={[
                    editStyles.pickerText,
                    active && { color: colors.primary, fontWeight: "800" },
                  ]}
                >
                  {item}
                </Text>
                {active ? (
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheetModal>

      <AppModal
        visible={feedback.visible}
        onClose={() => setFeedback((p) => ({ ...p, visible: false }))}
        title={feedback.title}
        message={feedback.message}
        tone={feedback.tone}
        onConfirm={feedback.onConfirm}
      />
    </SafeAreaView>
  );
}

const editStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 18, fontWeight: "900", color: colors.textPrimary },
  scroll: { paddingHorizontal: 18, paddingBottom: 30 },
  avatarSection: { alignItems: "center", marginVertical: 14 },
  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.secondaryTint,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.secondaryTintBorder,
  },
  avatarText: { fontSize: 24, fontWeight: "900", color: colors.primary },
  avatarHint: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
    marginTop: 8,
  },
  label: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.textPrimary,
    marginTop: 14,
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  input: { flex: 1, fontSize: 14, color: colors.textPrimary },
  selectWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  selectText: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  textArea: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    minHeight: 88,
    fontSize: 14,
    color: colors.textPrimary,
    textAlignVertical: "top",
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 26 : 16,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    height: 50,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
  },
  pickerText: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
});
