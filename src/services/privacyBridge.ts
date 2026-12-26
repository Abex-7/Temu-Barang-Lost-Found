import { BoundingBox, OcrResult, RedactionResult } from "../types/privacy";

export interface PrivacyProcessorBridge {
  runOcr: (imageUri: string) => Promise<OcrResult>;
  runRedaction: (
    imageUri: string,
    boxes: BoundingBox[]
  ) => Promise<RedactionResult>;
}

let activeBridge: PrivacyProcessorBridge | null = null;

export function registerPrivacyBridge(bridge: PrivacyProcessorBridge | null): void {
  activeBridge = bridge;
}

export function getPrivacyBridge(): PrivacyProcessorBridge | null {
  return activeBridge;
}
