import React from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  ActivityIndicator,
  Platform,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../styles/styles";

export type AppModalTone = "primary" | "success" | "danger" | "info";

interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  message: string;
  tone?: AppModalTone;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void | Promise<void>;
  loading?: boolean;
}

function getToneConfig(tone: AppModalTone) {
  switch (tone) {
    case "success":
      return {
        icon: "checkmark-circle" as const,
        iconColor: "#059669",
        iconBg: "#ECFDF5",
        btnBg: "#059669",
      };
    case "danger":
      return {
        icon: "alert-circle" as const,
        iconColor: "#DC2626",
        iconBg: "#FEF2F2",
        btnBg: "#DC2626",
      };
    case "info":
      return {
        icon: "information-circle" as const,
        iconColor: colors.primary,
        iconBg: colors.secondaryTint,
        btnBg: colors.primary,
      };
    case "primary":
    default:
      return {
        icon: "shield-checkmark" as const,
        iconColor: colors.primary,
        iconBg: colors.secondaryTint,
        btnBg: colors.primary,
      };
  }
}

/**
 * Reusable modern confirmation & feedback dialog untuk menggantikan Alert.alert
 * agar tampilan konsisten di iOS, Android, dan Web.
 */
export default function AppModal({
  visible,
  onClose,
  title,
  message,
  tone = "primary",
  confirmLabel = "Mengerti",
  cancelLabel,
  onConfirm,
  loading = false,
}: AppModalProps) {
  const cfg = getToneConfig(tone);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={modalStyles.overlay}>
        <Pressable style={modalStyles.backdrop} onPress={loading ? undefined : onClose} />
        <View style={modalStyles.card}>
          <View style={[modalStyles.iconWrap, { backgroundColor: cfg.iconBg }]}>
            <Ionicons name={cfg.icon} size={28} color={cfg.iconColor} />
          </View>

          <Text style={modalStyles.title}>{title}</Text>
          <Text style={modalStyles.message}>{message}</Text>

          <View style={modalStyles.actions}>
            {cancelLabel ? (
              <Pressable
                onPress={onClose}
                disabled={loading}
                style={modalStyles.cancelBtn}
              >
                <Text style={modalStyles.cancelText}>{cancelLabel}</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => {
                if (onConfirm) {
                  onConfirm();
                } else {
                  onClose();
                }
              }}
              disabled={loading}
              style={[modalStyles.confirmBtn, { backgroundColor: cfg.btnBg }]}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={modalStyles.confirmText}>{confirmLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(17, 24, 39, 0.52)",
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.16,
        shadowRadius: 20,
      },
      android: { elevation: 12 },
    }),
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: "900",
    color: colors.textPrimary,
    textAlign: "center",
    letterSpacing: -0.3,
  },
  message: {
    fontSize: 13.5,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 9999,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  confirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
