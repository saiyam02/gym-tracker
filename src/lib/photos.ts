import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, onLocalWrite, uid } from './db';
import { supabase } from './supabase';
import { PHOTO_BUCKET, scheduleSync } from './sync';

/** Resize + JPEG-compress a photo on-device before storing/uploading it. */
export async function compressImage(file: Blob, maxSide = 1280, quality = 0.82): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not process image'))), 'image/jpeg', quality));
}

export const blobToBase64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(b);
  });

/** Store a photo locally; it's uploaded to private Supabase Storage on the next sync. Returns its id. */
export async function savePhoto(blob: Blob) {
  const id = uid();
  await db.photos.put({ id, blob, uploaded: 0 });
  scheduleSync();
  return id;
}

/** Object URL for a photo id: local cache first, otherwise a signed URL from Storage (then cached). */
export function usePhotoUrl(id: string | null) {
  const local = useLiveQuery(() => (id ? db.photos.get(id) : undefined), [id]);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return setUrl(null);
    if (local) {
      const u = URL.createObjectURL(local.blob);
      setUrl(u);
      return () => URL.revokeObjectURL(u);
    }
    let cancelled = false;
    (async () => {
      if (!supabase) return;
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return;
      const { data } = await supabase.storage.from(PHOTO_BUCKET).download(`${s.session.user.id}/${id}.jpg`);
      if (data && !cancelled) await db.photos.put({ id, blob: data, uploaded: 1 });
    })();
    return () => {
      cancelled = true;
    };
  }, [id, local]);
  return url;
}

export interface BodyFatAIResult {
  estimate: number;
  low: number;
  high: number;
  confidence: 'low' | 'medium' | 'high';
  notes: string;
}

/** Extract the real JSON `{ error }` from a Supabase Edge Function non-2xx error. */
export async function fnErrorMessage(error: { message?: string; context?: Response }, fallback: string): Promise<string> {
  try {
    if (error.context) {
      const body = (await error.context.clone().json()) as { error?: string; detail?: string };
      if (body?.error) return body.detail ? `${body.error}: ${String(body.detail).slice(0, 160)}` : body.error;
    }
  } catch {
    /* ignore non-JSON body */
  }
  return error.message || fallback;
}

/** Ask the `estimate-bodyfat` Edge Function (Gemini vision) for a body-fat range. */
export async function estimateBodyFatFromPhoto(photo: Blob, profile: { sex: string; age: number | null; height_cm: number; weight_kg: number | null; ethnicity: string }) {
  if (!supabase) throw new Error('AI photo estimate needs cloud setup (Supabase) first.');
  const image = await blobToBase64(photo);
  const { data, error } = await supabase.functions.invoke('estimate-bodyfat', { body: { image, mime: 'image/jpeg', ...profile } });
  if (error) throw new Error(await fnErrorMessage(error, 'Estimate failed'));
  if (data?.error) throw new Error(data.error);
  return data as BodyFatAIResult;
}

// keep the photo cache in sync when local writes happen elsewhere
onLocalWrite(() => {});
