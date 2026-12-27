import jsQR from "jsqr";
import { encode } from "uqr";

export function drawQr(canvas: HTMLCanvasElement, text: string): void {
  const qr = encode(text, { ecc: "M", border: 2, boostEcc: true });
  const scale = Math.max(3, Math.floor(320 / qr.size));
  const size = qr.size * scale;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#120e0a";
  for (let y = 0; y < qr.size; y++) {
    const row = qr.data[y];
    if (!row) continue;
    for (let x = 0; x < qr.size; x++) {
      if (row[x]) ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
}

export function readQrFromImageData(image: ImageData): string | null {
  const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "attemptBoth" });
  return found?.data ?? null;
}

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

export function cameraScanSupported(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

export async function detectQrInVideo(video: HTMLVideoElement, canvas: HTMLCanvasElement): Promise<string | null> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) return null;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  const Detector = (globalThis as { BarcodeDetector?: new (options?: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
  if (Detector) {
    try {
      const detector = new Detector({ formats: ["qr_code"] });
      const codes = await detector.detect(canvas);
      const value = codes.find((entry) => entry.rawValue)?.rawValue;
      if (value) return value;
    } catch {
      // Fall through to the JavaScript reader.
    }
  }
  return readQrFromImageData(ctx.getImageData(0, 0, width, height));
}
