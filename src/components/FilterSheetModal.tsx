import React, { useState, useEffect } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BottomSheetModal from "./BottomSheetModal";
import { StatusBarang } from "../types/barang";
import { colors } from "../styles/styles";

export type FilterStatus = "Semua" | StatusBarang;
export type SortOrder = "terbaru" | "terlama";

export interface FilterValues {
  status: FilterStatus;
  kategori: string;
  lokasi: string;
  sortOrder: SortOrder;
}

const STATUS_OPTIONS: FilterStatus[] = ["Semua", "Dicari", "Ditemukan"];
const KATEGORI_OPTIONS = [
  "Semua",
  "Kunci",
  "Dompet",
  "Elektronik",
  "Tas",
  "Dokumen",
  "Aksesoris",
  "Lainnya",
];
const LOKASI_OPTIONS = [
  "Semua Lokasi",
  "Kantin Kampus 3",
  "Parkiran GKB 1",
  "Parkiran GKB 2",
  "Lab Informatika",
  "Perpustakaan Lt. 1",
  "Masjid AR Fachruddin",
  "Helipad UMM",
];

interface FilterSheetModalProps {
  visible: boolean;
  onClose: () => void;
  values: FilterValues;
  onApply: (next: FilterValues) => void;
}

export default function FilterSheetModal({
  visible,
  onClose,
  values,
  onApply,
}: FilterSheetModalProps) {
  const [draft, setDraft] = useState<FilterValues>(values);

  useEffect(() => {
    if (visible) {
      setDraft(values);
    }
  }, [visible, values]);

  const handleReset = () => {
    setDraft({
      status: "Semua",
      kategori: "Semua",
      lokasi: "Semua Lokasi",
      sortOrder: "terbaru",
    });
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Filter pencarian"
      rightActionLabel="Reset semua"
      onRightAction={handleReset}
      footer={
        <Pressable
          style={styles.applyBtn}
          onPress={() => {
            onApply(draft);
            onClose();
          }}
        >
          <Text style={styles.applyBtnText}>Tampilkan hasil</Text>
        </Pressable>
      }
    >
      {/* Status barang */}
      <Text style={styles.sectionLabel}>Status barang</Text>
      <View style={styles.chipWrap}>
        {STATUS_OPTIONS.map((st) => {
          const active = draft.status === st;
          return (
            <Pressable
              key={st}
              onPress={() => setDraft((p) => ({ ...p, status: st }))}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {st}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Kategori */}
      <Text style={styles.sectionLabel}>Kategori</Text>
      <View style={styles.chipWrap}>
        {KATEGORI_OPTIONS.map((kat) => {
          const active = draft.kategori === kat;
          return (
            <Pressable
              key={kat}
              onPress={() => setDraft((p) => ({ ...p, kategori: kat }))}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {kat}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Lokasi kampus */}
      <Text style={styles.sectionLabel}>Lokasi kampus</Text>
      <View style={styles.chipWrap}>
        {LOKASI_OPTIONS.map((loc) => {
          const active = draft.lokasi === loc;
          return (
            <Pressable
              key={loc}
              onPress={() => setDraft((p) => ({ ...p, lokasi: loc }))}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Ionicons
                name="location-outline"
                size={13}
                color={active ? colors.primary : colors.textSecondary}
              />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {loc}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Urutkan berdasarkan */}
      <Text style={styles.sectionLabel}>Urutkan berdasarkan</Text>
      {(
        [
          { key: "terbaru", label: "Terbaru" },
          { key: "terlama", label: "Terlama" },
        ] as { key: SortOrder; label: string }[]
      ).map((opt) => {
        const selected = draft.sortOrder === opt.key;
        return (
          <Pressable
            key={opt.key}
            onPress={() => setDraft((p) => ({ ...p, sortOrder: opt.key }))}
            style={styles.radioRow}
          >
            <Text style={styles.radioLabel}>{opt.label}</Text>
            <View
              style={[
                styles.radioOuter,
                selected && styles.radioOuterActive,
              ]}
            >
              {selected ? <View style={styles.radioInner} /> : null}
            </View>
          </Pressable>
        );
      })}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.textPrimary,
    marginTop: 10,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.secondaryTint,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  chipTextActive: {
    fontWeight: "800",
    color: colors.primary,
  },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  radioLabel: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterActive: {
    borderColor: colors.primary,
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  applyBtn: {
    backgroundColor: colors.primary,
    height: 50,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  applyBtnText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "800",
  },
});
