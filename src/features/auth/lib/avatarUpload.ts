export async function avatarFromFile(
  file: File,
  width = 256,
  height = 256,
): Promise<string> {
  if (!["image/png", "image/jpeg", "image/gif"].includes(file.type))
    throw new Error("Choose a PNG, JPEG or GIF image.");
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Choose an image under 10 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("This image could not be opened."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable.");
    const aspect = width / height;
    const cropWidth = Math.min(
        image.naturalWidth,
        image.naturalHeight * aspect,
      ),
      cropHeight = cropWidth / aspect;
    context.fillStyle = "#171719";
    context.fillRect(0, 0, width, height);
    context.drawImage(
      image,
      (image.naturalWidth - cropWidth) / 2,
      (image.naturalHeight - cropHeight) / 2,
      cropWidth,
      cropHeight,
      0,
      0,
      width,
      height,
    );
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
