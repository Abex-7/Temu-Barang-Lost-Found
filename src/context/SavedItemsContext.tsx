import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const STORAGE_KEY = "temu_barang_saved_ids_v1";

interface SavedItemsContextType {
  savedIds: string[];
  isSaved: (id: string) => boolean;
  toggleSaved: (id: string) => void;
}

const SavedItemsContext = createContext<SavedItemsContextType>({
  savedIds: [],
  isSaved: () => false,
  toggleSaved: () => {},
});

export const useSavedItems = () => useContext(SavedItemsContext);

async function loadSavedIds(): Promise<string[]> {
  try {
    let raw: string | null = null;
    if (Platform.OS === "web") {
      raw =
        typeof localStorage !== "undefined"
          ? localStorage.getItem(STORAGE_KEY)
          : null;
    } else {
      raw = await SecureStore.getItemAsync(STORAGE_KEY);
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

async function persistSavedIds(ids: string[]): Promise<void> {
  try {
    const raw = JSON.stringify(ids);
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, raw);
      }
      return;
    }
    await SecureStore.setItemAsync(STORAGE_KEY, raw);
  } catch {
    // Abaikan error penyimpanan lokal
  }
}

export function SavedItemsProvider({ children }: { children: ReactNode }) {
  const [savedIds, setSavedIds] = useState<string[]>([]);

  useEffect(() => {
    loadSavedIds().then(setSavedIds);
  }, []);

  const isSaved = useCallback(
    (id: string) => savedIds.includes(id),
    [savedIds]
  );

  const toggleSaved = useCallback((id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [id, ...prev];
      persistSavedIds(next);
      return next;
    });
  }, []);

  return (
    <SavedItemsContext.Provider value={{ savedIds, isSaved, toggleSaved }}>
      {children}
    </SavedItemsContext.Provider>
  );
}
