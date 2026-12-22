// app/api/association/upload/route.ts
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export const runtime = 'nodejs';

const BUCKET = 'assoc-assets';
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

type UploadKind = 'logo' | 'banner' | 'signature' | 'qr';

const ALLOWED_ROLES_BY_KIND: Record<UploadKind, string[]> = {
  logo: ['ADMIN', 'PRESIDENT'],
  signature: ['ADMIN', 'PRESIDENT'],
  qr: ['ADMIN', 'PRESIDENT', 'SECRETARY'],
  banner: ['ADMIN', 'PRESIDENT', 'SECRETARY'],
};

function isUploadKind(value: string): value is UploadKind {
  return (
    value === 'logo' ||
    value === 'banner' ||
    value === 'signature' ||
    value === 'qr'
  );
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json(
        { error: 'กรุณาเข้าสู่ระบบก่อนอัปโหลดไฟล์' },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const associationId = String(formData.get('associationId') ?? '').trim();
    const rawKind = String(formData.get('kind') ?? '').trim();

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'ไม่พบไฟล์รูปภาพที่ต้องการอัปโหลด' },
        { status: 400 }
      );
    }
    if (!UUID_REGEX.test(associationId)) {
      return NextResponse.json(
        { error: 'รหัสสมาคม (associationId) ไม่ถูกต้อง' },
        { status: 400 }
      );
    }
    if (!isUploadKind(rawKind)) {
      return NextResponse.json(
        { error: 'ประเภทไฟล์ (kind) ไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const ext = MIME_TO_EXT[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: 'รองรับเฉพาะไฟล์ภาพ PNG, JPG และ WebP เท่านั้น' },
        { status: 400 }
      );
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: 'ขนาดไฟล์ต้องมากกว่า 0 และไม่เกิน 4 MB' },
        { status: 400 }
      );
    }

    const db = supabase.schema('assoc');
    const { data: member, error: memberErr } = await db
      .from('association_memberships')
      .select('role, is_active')
      .eq('association_id', associationId)
      .eq('user_id', authData.user.id)
      .maybeSingle();

    if (memberErr) {
      return NextResponse.json({ error: memberErr.message }, { status: 500 });
    }
    if (
      !member?.is_active ||
      !ALLOWED_ROLES_BY_KIND[rawKind].includes(member.role)
    ) {
      return NextResponse.json(
        { error: 'คุณไม่มีสิทธิ์อัปโหลดไฟล์ประเภทนี้ของสมาคม' },
        { status: 403 }
      );
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const objectPath = `${associationId}/${rawKind}/${randomUUID()}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(objectPath, fileBuffer, {
        contentType: file.type,
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `อัปโหลดเข้า Storage ไม่สำเร็จ: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    const { data: publicData } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(objectPath);

    return NextResponse.json({
      url: publicData.publicUrl,
      path: objectPath,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'เกิดข้อผิดพลาดที่ไม่คาดคิดระหว่างอัปโหลดไฟล์';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}