const STORAGE_KEY = 'ramti_custom_trademark_logo_v1';

export function getCustomBrandLogo(): string | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val && val.startsWith('data:image/')) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveCustomBrandLogo(file: File): Promise<string> {
  const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  if (!validTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, WebP, or SVG image file.');
  }
  if (file.size > 1024 * 1024 * 2) {
    throw new Error('Logo file must be 2 MB or smaller.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read uploaded logo file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read uploaded logo file.'));
    reader.readAsDataURL(file);
  });

  try {
    localStorage.setItem(STORAGE_KEY, dataUrl);
  } catch {
    throw new Error('Browser storage is full. Please upload a smaller image file (under 500 KB).');
  }
  return dataUrl;
}

export function clearCustomBrandLogo(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage clear errors
  }
}
