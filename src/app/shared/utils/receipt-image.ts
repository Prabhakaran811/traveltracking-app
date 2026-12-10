export const receiptMaxBytes = 2 * 1024 * 1024;
export function receiptDimensions(width: number, height: number, limit = 1600) {
  if (width <= 0 || height <= 0)
    throw new Error("Image dimensions are invalid.");
  const scale = Math.min(1, limit / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function compressReceipt(source: Blob): Promise<Blob> {
  const image = await createImageBitmap(source);
  try {
    const { width, height } = receiptDimensions(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Could not prepare receipt image.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const jpeg = (quality: number) =>
      new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (image) =>
            image
              ? resolve(image)
              : reject(new Error("Could not encode receipt image.")),
          "image/jpeg",
          quality,
        ),
      );
    let result = await jpeg(0.78);
    if (result.size > 300 * 1024) result = await jpeg(0.72);
    if (result.size > receiptMaxBytes)
      throw new Error("Receipt exceeds 2 MB. Crop or retake the photo.");
    return result;
  } finally {
    image.close();
  }
}
