// Resize large catalog photos on the admin device before sending them over the network.
export async function prepareProductPhoto(file: File): Promise<File> {
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose an image up to 10 MB");
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const {naturalWidth: width, naturalHeight: height} = image;
    if (Math.max(width, height) > 12000 || width * height > 24000000) {
      throw new Error("Choose an image up to 24 megapixels and 12,000 pixels per side");
    }
    const scale = Math.min(1, 1600 / Math.max(width, height));
    if (scale === 1 && file.size <= 200 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to prepare this photo");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Unable to prepare this photo")), "image/webp", 0.82)
    );
    if (scale === 1 && result.size >= file.size) return file;
    return new File([result], result.type === "image/webp" ? "product.webp" : "product.png", {type: result.type});
  } finally {
    URL.revokeObjectURL(url);
  }
}
