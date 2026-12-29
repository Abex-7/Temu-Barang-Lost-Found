import React, { ReactNode } from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../styles/styles";

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  rightActionLabel?: string;
  onRightAction?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  scrollable?: boolean;
}

/**
 * Reusable modern bottom sheet modal dengan rounded top corners (28px),
 * handle bar, dan keyboard-safe container.
 */
export default function BottomSheetModal({
  visible,
  onClose,
  title,
  subtitle,
  rightActionLabel,
  onRightAction,
  children,
  footer,
  scrollable = true,
}: BottomSheetModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={sheetStyles.overlay}
      >
        <Pressable style={sheetStyles.backdrop} onPress={onClose} />
        <View style={sheetStyles.sheet}>
          <View style={sheetStyles.handleWrap}>
            <View style={sheetStyles.handle} />
          </View>

          <View style={sheetStyles.header}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={sheetStyles.title}>{title}</Text>
              {subtitle ? (
                <Text style={sheetStyles.subtitle}>{subtitle}</Text>
              ) : null}
            </View>

            {rightActionLabel && onRightAction ? (
              <Pressable onPress={onRightAction} hitSlop={8}>
                <Text style={sheetStyles.rightAction}>{rightActionLabel}</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={onClose}
                hitSlop={8}
                style={sheetStyles.closeBtn}
              >
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            )}
          </View>

          {scrollable ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={sheetStyles.bodyScroll}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={sheetStyles.bodyScroll}>{children}</View>
          )}

          {footer ? <View style={sheetStyles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const sheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(17, 24, 39, 0.48)",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: "88%",
    paddingBottom: Platform.OS === "ios" ? 26 : 16,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
      },
      android: { elevation: 16 },
    }),
  },
  handleWrap: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  title: {
    fontSize: 18,
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rightAction: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  bodyScroll: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
});
