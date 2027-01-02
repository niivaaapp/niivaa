// lib/association/survey-data.ts
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AttendanceStatus,
  GenderCode,
  RoomType,
  SurveyCompanionDTO,
  SurveyConfig,
  SurveyMemberOption,
  SurveyResponseDTO,
  TravelMode,
} from '@/lib/association/survey-types';

export const DEFAULT_SURVEY_CONFIG: SurveyConfig = {
  allow_companions: true,
  max_companions: 3,
  collect_fee: false,
  companion_fee: 0,
  survey_travel: true,
  travel_pickup_points: [],
  survey_hotel: false,
  survey_shirt: true,
  shirt_sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'],
  shirt_note: '',
  extra_questions: [],
};

export const SURVEY_COOKIE_PREFIX = 'nv_survey_';

export function getSurveyCookieName(surveyId: string): string {
  return `${SURVEY_COOKIE_PREFIX}${surveyId}`;
}

export function formatMemberFullName(m: {
  rank_title?: string | null;
  prefix?: string | null;
  first_name: string;
  last_name: string;
}): string {
  const titlePart = m.rank_title?.trim() || m.prefix?.trim() || '';
  return [titlePart, m.first_name?.trim(), m.last_name?.trim()]
    .filter(Boolean)
    .join(' ');
}

export function normalizeSurveyConfig(raw: unknown): SurveyConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const maxCompNum = Number(obj.max_companions);
  const compFeeNum = Number(obj.companion_fee);

  const pickupPoints = Array.isArray(obj.travel_pickup_points)
    ? obj.travel_pickup_points.map((x) => String(x).trim()).filter(Boolean)
    : [];

  const shirtSizes = Array.isArray(obj.shirt_sizes)
    ? obj.shirt_sizes.map((x) => String(x).trim()).filter(Boolean)
    : [];

  return {
    allow_companions:
      typeof obj.allow_companions === 'boolean'
        ? obj.allow_companions
        : DEFAULT_SURVEY_CONFIG.allow_companions,
    max_companions:
      Number.isInteger(maxCompNum) && maxCompNum >= 1 && maxCompNum <= 10
        ? maxCompNum
        : DEFAULT_SURVEY_CONFIG.max_companions,
    collect_fee:
      typeof obj.collect_fee === 'boolean'
        ? obj.collect_fee
        : DEFAULT_SURVEY_CONFIG.collect_fee,
    companion_fee:
      Number.isFinite(compFeeNum) && compFeeNum >= 0
        ? compFeeNum
        : DEFAULT_SURVEY_CONFIG.companion_fee,
    survey_travel:
      typeof obj.survey_travel === 'boolean'
        ? obj.survey_travel
        : DEFAULT_SURVEY_CONFIG.survey_travel,
    travel_pickup_points: pickupPoints,
    survey_hotel:
      typeof obj.survey_hotel === 'boolean'
        ? obj.survey_hotel
        : DEFAULT_SURVEY_CONFIG.survey_hotel,
    survey_shirt:
      typeof obj.survey_shirt === 'boolean'
        ? obj.survey_shirt
        : DEFAULT_SURVEY_CONFIG.survey_shirt,
    shirt_sizes:
      shirtSizes.length > 0 ? shirtSizes : DEFAULT_SURVEY_CONFIG.shirt_sizes,
    shirt_note: typeof obj.shirt_note === 'string' ? obj.shirt_note : '',
    extra_questions: Array.isArray(obj.extra_questions)
      ? (obj.extra_questions as SurveyConfig['extra_questions'])
      : [],
  };
}

export function formatThaiDateText(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function formatThaiDateTimeNow(): string {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

const INACTIVE_MEMBER_STATUSES = new Set([
  'RESIGNED',
  'DECEASED',
  'DELETED',
  'CANCELLED',
  'ARCHIVED',
  'INACTIVE',
]);

interface RawMemberRow {
  id: string;
  member_no: string | null;
  rank_title: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  gender: string | null;
  photo_url: string | null;
  position_before_retire: string | null;
  status: string | null;
}

export interface LoadedSurveyRow {
  id: string;
  association_id: string;
  event_id: string;
  title: string;
  description: string | null;
  announcement_text: string | null;
  banner_url: string | null;
  contact_line_url: string | null;
  contact_phone: string | null;
  access_mode: 'PIN_ONLY' | 'EMAIL_ONLY' | 'PIN_OR_EMAIL';
  pin_code_hash: string | null;
  pin_enabled: boolean;
  allow_undecided: boolean;
  allow_self_edit: boolean;
  show_public_summary: boolean;
  deadline_at: string | null;
  is_open: boolean;
  config: SurveyConfig;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * โหลดรายชื่อสมาชิกและคำตอบแบบสำรวจทั้งหมด (ใช้ร่วมกันทั้ง Public หลังปลดล็อก, Admin และหน้าพิมพ์ A4)
 */
export async function loadSurveyMembersAndResponses(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: Pick<SupabaseClient<any, any, any>, 'from'>,
  associationId: string,
  surveyId: string
): Promise<{
  members: SurveyMemberOption[];
  responses: SurveyResponseDTO[];
  errors: unknown[];
}> {
  const errors: unknown[] = [];

  const [memRes, respRes] = await Promise.all([
    db
      .from('members')
      .select('id, member_no, rank_title, prefix, first_name, last_name, gender, photo_url,position_before_retire, status')
      .eq('association_id', associationId)
      .order('member_no', { ascending: true, nullsFirst: false })
      .order('first_name', { ascending: true }),
    db
      .from('event_survey_responses')
      .select(
        `id, member_id, attendance_status, travel_mode, travel_pickup_point,
         carpool_group_note, hotel_needed, room_type, roommate_member_id,
         roommate_note, shirt_size, estimated_fee, member_note, updated_at`
      )
      .eq('association_id', associationId)
      .eq('survey_id', surveyId),
  ]);

  if (memRes.error) errors.push(['members', memRes.error]);
  if (respRes.error) errors.push(['event_survey_responses', respRes.error]);

  const rawMembers = (memRes.data ?? []) as RawMemberRow[];
  const allMemberMap = new Map<string, SurveyMemberOption>();
  const activeMembers: SurveyMemberOption[] = [];

  for (const m of rawMembers) {
    const safeGender: GenderCode =
      m.gender === 'M' || m.gender === 'F' || m.gender === 'OTHER' ? m.gender : null;
    const opt: SurveyMemberOption = {
      id: m.id,
      member_no: m.member_no ?? null,
      full_name: formatMemberFullName(m),
      gender: safeGender,
      photo_url: m.photo_url ?? null,
      position_before_retire: (m.position_before_retire ?? '').trim() || null,
    };
    allMemberMap.set(m.id, opt);

    const statusUpper = String(m.status ?? '').toUpperCase();
    if (!INACTIVE_MEMBER_STATUSES.has(statusUpper)) {
      activeMembers.push(opt);
    }
  }

  const rawResponses = (respRes.data ?? []) as Array<{
    id: string;
    member_id: string;
    attendance_status: AttendanceStatus;
    travel_mode: TravelMode | null;
    travel_pickup_point: string | null;
    carpool_group_note: string | null;
    hotel_needed: boolean;
    room_type: RoomType | null;
    roommate_member_id: string | null;
    roommate_note: string | null;
    shirt_size: string | null;
    estimated_fee: number | string;
    member_note: string | null;
    updated_at: string;
  }>;

  const responseIds = rawResponses.map((r) => r.id);
  const compMap = new Map<string, SurveyCompanionDTO[]>();
  const msgMap = new Map<
    string,
    Array<{ id: string; sender_role: 'MEMBER' | 'ADMIN'; message_text: string; created_at: string }>
  >();

  // แบ่ง chunk ทีละ 100 กัน URL ยาวเกินใน PostgREST .in()
  for (const batch of chunkArray(responseIds, 100)) {
    const [compRes, msgRes] = await Promise.all([
      db
        .from('event_survey_companions')
        .select('id, response_id, full_name, relationship, gender, shirt_size, note')
        .eq('association_id', associationId)
        .in('response_id', batch)
        .order('created_at', { ascending: true }),
      db
        .from('event_survey_messages')
        .select('id, response_id, sender_role, message_text, created_at')
        .eq('association_id', associationId)
        .in('response_id', batch)
        .order('created_at', { ascending: true }),
    ]);

    if (compRes.error) errors.push(['event_survey_companions', compRes.error]);
    if (msgRes.error) errors.push(['event_survey_messages', msgRes.error]);

    for (const c of (compRes.data ?? []) as Array<{
      id: string;
      response_id: string;
      full_name: string;
      relationship: 'SPOUSE' | 'FAMILY' | 'OTHER';
      gender: GenderCode;
      shirt_size: string | null;
      note: string | null;
    }>) {
      const list = compMap.get(c.response_id) ?? [];
      list.push({
        id: c.id,
        full_name: c.full_name,
        relationship: c.relationship,
        gender: c.gender,
        shirt_size: c.shirt_size,
        note: c.note,
      });
      compMap.set(c.response_id, list);
    }

    for (const msg of (msgRes.data ?? []) as Array<{
      id: string;
      response_id: string;
      sender_role: 'MEMBER' | 'ADMIN';
      message_text: string;
      created_at: string;
    }>) {
      const list = msgMap.get(msg.response_id) ?? [];
      list.push({
        id: msg.id,
        sender_role: msg.sender_role,
        message_text: msg.message_text,
        created_at: msg.created_at,
      });
      msgMap.set(msg.response_id, list);
    }
  }

  const responses: SurveyResponseDTO[] = rawResponses
    .map((r) => {
      const member = allMemberMap.get(r.member_id);
      const roommate = r.roommate_member_id ? allMemberMap.get(r.roommate_member_id) : undefined;
      return {
        id: r.id,
        member_id: r.member_id,
        member_no: member?.member_no ?? null,
        member_name: member?.full_name ?? '(ไม่พบชื่อในทะเบียน)',
        member_gender: member?.gender ?? null,
        position_before_retire: member?.position_before_retire ?? null,
        attendance_status: r.attendance_status,
        travel_mode: r.travel_mode,
        travel_pickup_point: r.travel_pickup_point,
        carpool_group_note: r.carpool_group_note,
        hotel_needed: Boolean(r.hotel_needed),
        room_type: r.room_type,
        roommate_member_id: r.roommate_member_id,
        roommate_name: roommate?.full_name ?? null,
        roommate_note: r.roommate_note,
        shirt_size: r.shirt_size,
        estimated_fee: Number(r.estimated_fee ?? 0),
        member_note: r.member_note,
        updated_at: r.updated_at,
        companions: compMap.get(r.id) ?? [],
        messages: msgMap.get(r.id) ?? [],
      };
    })
    .sort((a, b) =>
      (a.member_no ?? 'zzzz').localeCompare(b.member_no ?? 'zzzz', 'th', { numeric: true })
    );

  return { members: activeMembers, responses, errors };
}