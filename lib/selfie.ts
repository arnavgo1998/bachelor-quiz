'use client';
import { post } from './client';

/** Centre-crop to a square, shrink to 320px, upload as the player's face. */
export async function uploadSelfie(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 320, 320);
    const { photo } = await post('/api/selfie', { dataUrl: c.toDataURL('image/jpeg', 0.82) });
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Short haptic tick where supported (Android). iOS Safari ignores it. */
export const buzz = (pattern: number | number[] = 25) => { try { navigator.vibrate?.(pattern); } catch {} };
