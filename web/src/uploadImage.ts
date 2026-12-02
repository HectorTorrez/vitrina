const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const SKIP_COMPRESS_BYTES = 180 * 1024;

async function compressImage(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  if (file.size <= SKIP_COMPRESS_BYTES && (file.type === "image/webp" || file.type === "image/jpeg")) {
    return file;
  }

  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource;
  let cleanup: (() => void) | undefined;

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    drawSource = bitmap;
    cleanup = () => bitmap.close();
  } else {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    width = img.naturalWidth;
    height = img.naturalHeight;
    drawSource = img;
    cleanup = () => URL.revokeObjectURL(url);
  }

  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    const toBlob = (type: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

    const webp = await toBlob("image/webp", 0.84);
    if (webp && webp.type === "image/webp" && (webp.size < file.size || scale < 1)) {
      return webp;
    }
    if (file.type !== "image/png") {
      const jpeg = await toBlob("image/jpeg", 0.85);
      if (jpeg && (jpeg.size < file.size || scale < 1)) {
        return jpeg;
      }
    }
    return file;
  } finally {
    cleanup?.();
  }
}

export async function uploadImage(file: File): Promise<string | undefined> {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
    throw new Error("Usá una imagen JPG, PNG, WebP o GIF.");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("La imagen es demasiado pesada. Probá con una menor a 20 MB.");
  }

  let body: Blob = file;
  try {
    body = await compressImage(file);
  } catch {
    body = file;
  }

  if (body.size > MAX_UPLOAD_BYTES) {
    throw new Error("La imagen supera los 5 MB. Probá con una más liviana.");
  }
  const response = await fetch("/subir", { method: "POST", body });
  if (response.status === 401) {
    window.location.assign("/ingresar");
    return;
  }
  if (!response.ok) throw new Error((await response.text()).trim() || "No se pudo subir la imagen");
  return (await response.json()).url;
}
