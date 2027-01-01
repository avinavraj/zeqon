function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf('base64,');
      resolve(idx >= 0 ? result.slice(idx + 7) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

const ALLOWED_AVATAR_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const MAX_INPUT_BYTES = 10 * 1024 * 1024;

function clampFilename(name: string, ext: string): string {
  const base = name.trim().replace(/\.[^.]+$/, '') || 'avatar';
  const maxBase = Math.max(1, 80 - ext.length - 1);
  return `${base.slice(0, maxBase)}.${ext}`;
}

export async function prepareAvatarUpload(file: File): Promise<{
  filename: string;
  contentType: string;
  dataBase64: string;
}> {
  if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
    throw new Error('Please choose a PNG, JPEG, WebP, or GIF image.');
  }
  if (file.size <= 0 || file.size > MAX_INPUT_BYTES) {
    throw new Error('Image must be smaller than 10 MB.');
  }
  if (file.type === 'image/gif') {
    if (file.size > 1.8 * 1024 * 1024) {
      throw new Error('Animated GIFs must be 1.8 MB or smaller.');
    }
    return {
      filename: clampFilename(file.name, 'gif'),
      contentType: 'image/gif',
      dataBase64: await readFileBase64(file),
    };
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        if (img.width <= 0 || img.height <= 0) {
          URL.revokeObjectURL(url);
          reject(new Error('Invalid image dimensions.'));
          return;
        }
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - side) / 2);
        const sy = Math.max(0, (img.height - side) / 2);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

        const outType = 'image/webp';
        let dataUrl = canvas.toDataURL(outType, 0.86);
        let finalType = outType;
        if (!dataUrl.startsWith('data:image/webp')) {
          finalType = 'image/jpeg';
          dataUrl = canvas.toDataURL(finalType, 0.88);
        }
        const idx = dataUrl.indexOf('base64,');
        const ext = finalType === 'image/webp' ? 'webp' : 'jpg';
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';
        URL.revokeObjectURL(url);
        resolve({
          filename: `${baseName}.${ext}`,
          contentType: finalType,
          dataBase64: idx >= 0 ? dataUrl.slice(idx + 7) : dataUrl,
        });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err instanceof Error ? err : new Error('Failed to process image'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unsupported or corrupted image file'));
    };
    img.src = url;
  });
}
