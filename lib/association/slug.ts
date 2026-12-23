// lib/association/slug.ts
// ฟังก์ชันกลางสำหรับตรวจและจัดการ URL Slug (ไม่มี import ฝั่ง Server)

export const RESERVED_ASSOC_SLUGS = new Set([
  'admin',
  'api',
  'login',
  'signup',
  'welcome',
  'pricing',
  'onboarding',
  'dashboard',
  'members',
  'settings',
  'finance',
  'print',
  'dues',
  'reports',
  'switch',
  'new',
  'create',
  'a',
  'static',
  'assets',
]);

const SLUG_FORMAT_REGEX = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;

export function sanitizeSlugTyping(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .slice(0, 60);
}

export function validateAssocSlug(
  raw: string
): { valid: true; slug: string } | { valid: false; error: string } {
  const slug = raw.trim().toLowerCase();
  if (slug.length < 3 || slug.length > 60) {
    return {
      valid: false,
      error: 'URL Slug ต้องมีความยาว 3–60 ตัวอักษร',
    };
  }
  if (!SLUG_FORMAT_REGEX.test(slug) || slug.includes('--')) {
    return {
      valid: false,
      error:
        'ใช้ได้เฉพาะ a–z ตัวพิมพ์เล็ก, ตัวเลข 0–9 และขีดกลาง (-) ห้ามขึ้นต้น/ลงท้ายด้วยขีดกลาง',
    };
  }
  if (RESERVED_ASSOC_SLUGS.has(slug)) {
    return {
      valid: false,
      error: `ชื่อ "${slug}" เป็นคำสงวนของระบบ กรุณาเลือกชื่ออื่น`,
    };
  }
  return { valid: true, slug };
}

export function assocHref(slug: string, subPath = 'dashboard'): string {
  const cleanSub = subPath.replace(/^\/+/, '');
  return cleanSub
    ? `/smartassociation/${encodeURIComponent(slug)}/${cleanSub}`
    : `/smartassociation/${encodeURIComponent(slug)}`;
}