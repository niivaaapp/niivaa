// src/lib/association/image-compress.ts
export interface UploadAssetResult {
  url: string;
  error?: string;
}

export async function compressImageForUpload(
  file: File,
  kind: 'logo' | 'banner' | 'signature' | 'qr'
): Promise<Blob> {
  const maxWidth = kind === 'banner' ? 1600 : kind === 'logo' || kind === 'qr' ? 512 : 600;
  const keepPng = (kind === 'logo' || kind === 'signature') && file.type === 'image/png';

  const imgBitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / imgBitmap.width);
  const width = Math.max(1, Math.round(imgBitmap.width * scale));
  const height = Math.max(1, Math.round(imgBitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ไม่สามารถสร้าง canvas สำหรับบีบอัดภาพได้');
  ctx.drawImage(imgBitmap, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('บีบอัดภาพไม่สำเร็จ'));
      },
      keepPng ? 'image/png' : 'image/webp',
      keepPng ? undefined : kind === 'banner' ? 0.82 : 0.88
    );
  });
}

/** อัปโหลดไปยัง API Route ของโปรเจกต์ที่เซ็น presigned / เขียนไฟล์เข้า Cloudflare R2 */
export async function uploadAssociationAsset(
  associationId: string,
  file: File,
  kind: 'logo' | 'banner' | 'signature' | 'qr'
): Promise<UploadAssetResult> {
  try {
    const compressed = await compressImageForUpload(file, kind);
    const ext = compressed.type === 'image/png' ? 'png' : 'webp';
    const formData = new FormData();
    formData.append('file', compressed, `${kind}-${Date.now()}.${ext}`);
    formData.append('associationId', associationId);
    formData.append('kind', kind);

    const res = await fetch('/api/association/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok || !data?.url) {
      return { url: '', error: data?.error ?? 'อัปโหลดไฟล์ไม่สำเร็จ กรุณาตรวจสอบ API Route /api/association/upload' };
    }
    return { url: data.url as string };
  } catch (err) {
    return { url: '', error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างประมวลผลภาพ' };
  }
}