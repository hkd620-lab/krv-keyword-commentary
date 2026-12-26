export async function prepareStudyImage(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      !file.size || file.size > 20 * 1024 * 1024) {
    throw new Error("20MB 이하의 JPG, PNG, WebP 그림을 골라 주세요.");
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    const longest = Math.max(bitmap.width, bitmap.height);
    for (const size of [1200, 960, 720, 480]) {
      const scale = Math.min(1, size / longest);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
      if (jpeg?.type === "image/jpeg" && jpeg.size <= 350000) return jpeg;
    }
  } catch {
    throw new Error("그림을 열 수 없습니다. 저장한 파일을 확인해 주세요.");
  } finally {
    bitmap?.close();
  }
  throw new Error("더 작은 그림을 골라 주세요.");
}
