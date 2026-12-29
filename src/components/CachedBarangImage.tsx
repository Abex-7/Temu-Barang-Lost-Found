import { Image, ImageProps } from "expo-image";
import { useCallback, useRef } from "react";

const ENABLE_PERF_LOGS = __DEV__;

interface CachedBarangImageProps extends Omit<ImageProps, "source"> {
  uri: string;
  label?: string;
}

function getShortImageLabel(uri: string, label?: string): string {
  if (label && label.trim().length > 0) {
    return label.trim();
  }
  const clean = uri.split("?")[0] ?? uri;
  return clean.length > 48 ? `...${clean.slice(-45)}` : clean;
}

/**
 * Komponen gambar teroptimasi berbasis expo-image dengan memory + disk caching,
 * transisi halus, dan pengukuran cold vs warm load time saat __DEV__.
 */
// [Modul 5] Two-Tier Image Caching (Memory + Disk) via expo-image
export default function CachedBarangImage({
  uri,
  label,
  cachePolicy = "memory-disk",
  contentFit = "cover",
  transition = 150,
  onLoadStart,
  onLoadEnd,
  ...rest
}: CachedBarangImageProps) {
  const loadStartRef = useRef<number>(0);

  const handleLoadStart = useCallback(() => {
    if (ENABLE_PERF_LOGS) {
      loadStartRef.current = Date.now();
    }
    onLoadStart?.();
  }, [onLoadStart]);

  const handleLoadEnd = useCallback(() => {
    if (ENABLE_PERF_LOGS && loadStartRef.current > 0) {
      const loadTimeMs = Date.now() - loadStartRef.current;
      console.log("[IMAGE_LOAD_BENCHMARK]", {
        image: getShortImageLabel(uri, label),
        loadTimeMs,
      });
      loadStartRef.current = 0;
    }
    onLoadEnd?.();
  }, [uri, label, onLoadEnd]);

  return (
    <Image
      source={{ uri }}
      cachePolicy={cachePolicy}
      contentFit={contentFit}
      transition={transition}
      onLoadStart={handleLoadStart}
      onLoadEnd={handleLoadEnd}
      {...rest}
    />
  );
}
