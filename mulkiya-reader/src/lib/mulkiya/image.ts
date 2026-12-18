/** Browser-only helpers for turning camera frames and picked files into small JPEGs. */

/** ID-1 card size (85.6 x 54 mm), the size of a mulkiya. */
export const CARD_ASPECT = 85.6 / 54;

/** Longest side sent to the server. Big enough to read chassis numbers, small enough to upload fast. */
const MAX_SIDE = 1800;
const JPEG_QUALITY = 0.9;

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not encode the image."))),
      "image/jpeg",
      JPEG_QUALITY,
    ),
  );
}

function drawScaled(
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): HTMLCanvasElement {
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported on this device.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Captures the part of the video inside the on-screen card frame.
 * `frame` is the frame's box relative to the displayed video element (0..1),
 * and the video is shown with object-fit: cover.
 */
export async function captureFrame(
  video: HTMLVideoElement,
  frame: { x: number; y: number; w: number; h: number },
  margin = 0.06,
): Promise<Blob> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const ew = video.clientWidth;
  const eh = video.clientHeight;
  if (!vw || !vh || !ew || !eh) throw new Error("The camera is not ready yet.");

  // Undo object-fit: cover to map element coordinates to video pixels.
  const scale = Math.max(ew / vw, eh / vh);
  const offsetX = (vw * scale - ew) / 2;
  const offsetY = (vh * scale - eh) / 2;

  // Grow the box a little so card edges are never cut off.
  const fx = frame.x - frame.w * margin;
  const fy = frame.y - frame.h * margin;
  const fw = frame.w * (1 + 2 * margin);
  const fh = frame.h * (1 + 2 * margin);

  let sx = (fx * ew + offsetX) / scale;
  let sy = (fy * eh + offsetY) / scale;
  let sw = (fw * ew) / scale;
  let sh = (fh * eh) / scale;
  sx = Math.max(0, sx);
  sy = Math.max(0, sy);
  sw = Math.min(vw - sx, sw);
  sh = Math.min(vh - sy, sh);

  return canvasToBlob(drawScaled(video, sx, sy, sw, sh));
}

/**
 * Re-encodes a picked photo as a resized JPEG (PDFs are passed through). This also converts iPhone HEIC
 * photos (which the AI does not accept) and applies EXIF rotation.
 */
export async function prepareFile(file: File): Promise<Blob> {
  // The Ministry of Interior PDF is sent as it is: the AI reads PDFs directly.
  if (file.type === "application/pdf") {
    if (file.size > 10 * 1024 * 1024) throw new Error("The PDF is larger than 10 MB.");
    return file;
  }
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (bitmap) {
    try {
      return await canvasToBlob(drawScaled(bitmap, 0, 0, bitmap.width, bitmap.height));
    } finally {
      bitmap.close();
    }
  }
  // Fallback for browsers without createImageBitmap support for this file
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await canvasToBlob(drawScaled(img, 0, 0, img.naturalWidth, img.naturalHeight));
  } catch {
    throw new Error("This photo format is not supported. Please use JPEG or PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
