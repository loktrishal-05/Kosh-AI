export const MAX_BILL_BYTES = 5 * 1024 * 1024;
export const ALLOWED_BILL_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function validateBillFile(file: Pick<File, "type" | "size">): void {
  if (!ALLOWED_BILL_TYPES.has(file.type) || file.size > MAX_BILL_BYTES) {
    throw new Error("Choose a JPG, PNG or WebP photo up to 5 MB.");
  }
}

export function readBillFileBase64(file: File): Promise<string> {
  validateBillFile(file);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? "");
      const comma = value.indexOf(",");
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.onerror = () => reject(new Error("Could not read this photo. Choose it again."));
    reader.readAsDataURL(file);
  });
}
