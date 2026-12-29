// lib/association/survey-pin.ts
import 'server-only';
import crypto from 'node:crypto';

type GlobalWithSurveySecret = typeof globalThis & {
  __niivaa_dev_survey_secret__?: string;
};

function getSessionSecret(): string {
  const envSecret =
    process.env.SURVEY_SESSION_SECRET ||
    process.env.SURVEY_PIN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (envSecret) return envSecret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Missing SURVEY_SESSION_SECRET (or SUPABASE_SERVICE_ROLE_KEY) for event survey session signing.'
    );
  }

  // ใช้ค่าสุ่มชั่วคราวเฉพาะตอน dev เพื่อให้ token ไม่หลุดระหว่าง HMR
  const g = globalThis as GlobalWithSurveySecret;
  if (!g.__niivaa_dev_survey_secret__) {
    g.__niivaa_dev_survey_secret__ = crypto.randomBytes(32).toString('hex');
  }
  return g.__niivaa_dev_survey_secret__;
}

/** แฮชรหัส PIN 4 หลักด้วย scrypt พร้อม random salt */
export function hashSurveyPin(pin: string): string {
  const clean = pin.trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/** ตรวจสอบรหัส PIN กับ hash ที่เก็บไว้ (timing-safe) */
export function verifySurveyPin(
  pin: string,
  storedHash: string | null | undefined
): boolean {
  if (!pin || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, salt, hashHex] = parts;
  if (!salt || !/^[0-9a-f]+$/i.test(hashHex)) return false;

  try {
    const expected = Buffer.from(hashHex, 'hex');
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(pin.trim(), salt, expected.length);
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** สร้าง signed token สำหรับเก็บใน httpOnly cookie เฉพาะแบบสำรวจนี้ */
export function createSurveySessionToken(
  surveyId: string,
  ttlSeconds = 60 * 60 * 6
): string {
  const exp =
    Math.floor(Date.now() / 1000) + Math.max(60, Math.floor(ttlSeconds));
  const payload = Buffer.from(
    JSON.stringify({ s: surveyId, e: exp }),
    'utf8'
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

/** ตรวจลายเซ็น, surveyId และเวลาหมดอายุของ session token */
export function verifySurveySessionToken(
  token: string | null | undefined,
  surveyId: string
): boolean {
  if (!token || typeof token !== 'string' || !surveyId) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(payload)
      .digest('base64url');

    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { s?: unknown; e?: unknown };

    if (parsed.s !== surveyId) return false;
    if (typeof parsed.e !== 'number' || !Number.isFinite(parsed.e)) return false;
    return parsed.e > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}