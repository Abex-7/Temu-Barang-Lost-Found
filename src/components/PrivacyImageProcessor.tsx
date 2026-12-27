import React, { useEffect, useRef } from "react";
import { Platform, View } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { BoundingBox, OcrResult, RedactionResult } from "../types/privacy";
import { registerPrivacyBridge } from "../services/privacyBridge";
import { parseTesseractWords } from "../services/ocrService";

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

const PROCESSOR_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <script src="https://cdn.jsdelivr.net/npm/tesseract.js@7/dist/tesseract.min.js"></script>
</head>
<body>
<script>
  function postResult(id, ok, payload, error) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ id, ok, payload, error }));
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Gagal memuat gambar di processor WebView."));
      img.src = dataUrl;
    });
  }

  async function handleOcr(id, dataUrl) {
    if (typeof Tesseract === "undefined") {
      throw new Error("Library Tesseract.js belum termuat. Periksa koneksi internet perangkat.");
    }
    const img = await loadImage(dataUrl);
    const worker = await Tesseract.createWorker("eng");
    try {
      const res = await worker.recognize(dataUrl, {}, { blocks: true, text: true });
      postResult(id, true, {
        text: res.data && res.data.text ? res.data.text : "",
        data: res.data,
        imageWidth: img.naturalWidth || img.width,
        imageHeight: img.naturalHeight || img.height
      });
    } finally {
      await worker.terminate();
    }
  }

  async function handleRedact(id, dataUrl, boxes) {
    const img = await loadImage(dataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, width, height);

    const list = Array.isArray(boxes) ? boxes : [];
    for (const box of list) {
      const x = Math.max(0, Math.floor(box.x0));
      const y = Math.max(0, Math.floor(box.y0));
      const w = Math.min(width - x, Math.ceil(box.x1 - box.x0));
      const h = Math.min(height - y, Math.ceil(box.y1 - box.y0));
      if (w <= 0 || h <= 0) continue;

      const small = document.createElement("canvas");
      small.width = Math.max(2, Math.floor(w * 0.08));
      small.height = Math.max(2, Math.floor(h * 0.08));
      const sCtx = small.getContext("2d");

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      if (sCtx) {
        sCtx.drawImage(canvas, x, y, w, h, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
        ctx.imageSmoothingEnabled = true;
      }

      if ("filter" in ctx) {
        ctx.filter = "blur(10px)";
        ctx.drawImage(canvas, x, y, w, h, x, y, w, h);
        ctx.filter = "none";
      }

      ctx.fillStyle = "rgba(30, 41, 59, 0.28)";
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    const redactedUri = canvas.toDataURL("image/jpeg", 0.88);
    postResult(id, true, {
      redactedUri,
      width,
      height,
      redactionCount: list.length
    });
  }

  window.handlePrivacyTask = async function(msg) {
    try {
      if (msg.type === "OCR") {
        await handleOcr(msg.id, msg.dataUrl);
      } else if (msg.type === "REDACT") {
        await handleRedact(msg.id, msg.dataUrl, msg.boxes);
      } else {
        postResult(msg.id, false, null, "Task tidak dikenal.");
      }
    } catch (err) {
      postResult(msg.id, false, null, err && err.message ? err.message : String(err));
    }
  };
</script>
</body>
</html>`;

async function uriToDataUrl(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error("Gagal membaca file gambar lokal.");
  }
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal mengonversi gambar ke data URI."));
      }
    };
    reader.onerror = () => reject(new Error("Error FileReader saat membaca gambar."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Komponen tersembunyi untuk menjalankan OCR (Tesseract.js) & selective canvas blur
 * pada perangkat Native (Android/iOS) tanpa API berbayar atau API key eksternal.
 */
export default function PrivacyImageProcessor() {
  const webViewRef = useRef<WebView>(null);
  const pendingRef = useRef<Map<string, PendingRequest>>(new Map());
  const readyRef = useRef<boolean>(false);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const sendTask = <T,>(
      type: "OCR" | "REDACT",
      uri: string,
      boxes?: BoundingBox[],
      timeoutMs = 45000
    ): Promise<T> => {
      return new Promise<T>(async (resolve, reject) => {
        if (!webViewRef.current || !readyRef.current) {
          reject(new Error("Processor gambar privat belum siap."));
          return;
        }

        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        try {
          const dataUrl = await uriToDataUrl(uri);
          const timer = setTimeout(() => {
            pendingRef.current.delete(id);
            reject(new Error(`Timeout saat memproses ${type} pada foto dokumen.`));
          }, timeoutMs);

          pendingRef.current.set(id, {
            resolve: resolve as (v: unknown) => void,
            reject,
            timer,
          });

          const payload = JSON.stringify({ id, type, dataUrl, boxes });
          webViewRef.current.injectJavaScript(
            `window.handlePrivacyTask(${payload}); true;`
          );
        } catch (err) {
          reject(err);
        }
      });
    };

    registerPrivacyBridge({
      runOcr: async (imageUri: string): Promise<OcrResult> => {
        const res = await sendTask<{
          text: string;
          data: unknown;
          imageWidth: number;
          imageHeight: number;
        }>("OCR", imageUri);
        return {
          text: res.text,
          words: parseTesseractWords(res.data),
          imageWidth: res.imageWidth,
          imageHeight: res.imageHeight,
          engine: "tesseract.js-webview",
        };
      },
      runRedaction: async (
        imageUri: string,
        boxes: BoundingBox[]
      ): Promise<RedactionResult> => {
        return sendTask<RedactionResult>("REDACT", imageUri, boxes, 25000);
      },
    });

    const pendingMap = pendingRef.current;
    return () => {
      registerPrivacyBridge(null);
      pendingMap.forEach((p) => clearTimeout(p.timer));
      pendingMap.clear();
    };
  }, []);

  if (Platform.OS === "web") {
    return null;
  }

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      const entry = pendingRef.current.get(msg.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pendingRef.current.delete(msg.id);

      if (msg.ok) {
        entry.resolve(msg.payload);
      } else {
        entry.reject(new Error(msg.error || "Pemrosesan gambar privat gagal."));
      }
    } catch {
      // Abaikan pesan yang bukan JSON valid
    }
  };

  const WebViewComponent = WebView as unknown as React.ComponentType<any>;

  return (
    <View
      pointerEvents="none"
      style={{
        width: 1,
        height: 1,
        opacity: 0,
        position: "absolute",
        top: -100,
        left: -100,
      }}
    >
      <WebViewComponent
        ref={webViewRef}
        source={{ html: PROCESSOR_HTML }}
        originWhitelist={["*"]}
        javaScriptEnabled
        onLoadEnd={() => {
          readyRef.current = true;
        }}
        onMessage={handleMessage}
        style={{ width: 1, height: 1 }}
      />
    </View>
  );
}
