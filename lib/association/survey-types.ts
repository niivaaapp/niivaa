// lib/association/survey-types.ts

export type AccessMode = 'PIN_ONLY' | 'EMAIL_ONLY' | 'PIN_OR_EMAIL';
export type AttendanceStatus = 'ATTENDING' | 'NOT_ATTENDING' | 'UNDECIDED';
export type AuthMethod = 'PIN' | 'EMAIL' | 'ADMIN';
export type TravelMode = 'CLUB_BUS' | 'CARPOOL' | 'SELF_DRIVE';
export type RoomType = 'PAIR_MEMBER' | 'SINGLE' | 'PAIR_COMPANION' | 'NO_ROOM';
export type GenderCode = 'M' | 'F' | 'OTHER' | null;
export type CompanionRelationship = 'SPOUSE' | 'FAMILY' | 'OTHER';

export interface SurveyExtraQuestion {
  id: string;
  label: string;
  type: 'TEXT' | 'SELECT' | 'BOOLEAN';
  options?: string[];
  required?: boolean;
}

export interface SurveyConfig {
  allow_companions: boolean;
  max_companions: number;
  collect_fee: boolean;
  companion_fee: number;
  survey_travel: boolean;
  travel_pickup_points: string[];
  survey_hotel: boolean;
  survey_shirt: boolean;
  shirt_sizes: string[];
  shirt_note?: string;
  extra_questions: SurveyExtraQuestion[];
}

export interface SurveyMemberOption {
  id: string;
  member_no: string | null;
  full_name: string;
  gender: GenderCode;
  photo_url: string | null;
  position_before_retire?: string | null;
}

export interface SurveyCompanionDTO {
  id?: string;
  full_name: string;
  relationship: CompanionRelationship;
  gender: GenderCode;
  shirt_size: string | null;
  note?: string | null;
}

export interface SurveyMessageDTO {
  id: string;
  sender_role: 'MEMBER' | 'ADMIN';
  message_text: string;
  created_at: string;
}

export interface SurveyResponseDTO {
  id: string;
  member_id: string;
  member_no: string | null;
  member_name: string;
  member_gender: GenderCode;
  attendance_status: AttendanceStatus;
  travel_mode: TravelMode | null;
  travel_pickup_point: string | null;
  carpool_group_note: string | null;
  hotel_needed: boolean;
  room_type: RoomType | null;
  roommate_member_id: string | null;
  roommate_name: string | null;
  roommate_note: string | null;
  shirt_size: string | null;
  estimated_fee: number;
  member_note: string | null;
  updated_at: string;
  companions: SurveyCompanionDTO[];
  messages: SurveyMessageDTO[];
  position_before_retire?: string | null;
}

export interface GenderCountBreakdown {
  male: number;
  female: number;
  unspecified: number;
  total: number;
}

export interface SurveySummaryStats {
  totalMembers: number;
  attendingMembers: GenderCountBreakdown;
  attendingCompanions: GenderCountBreakdown;
  attendingGrand: GenderCountBreakdown;
  notAttendingMembers: number;
  undecidedMembers: number;
  pendingMembers: number;
  travelCounts: {
    CLUB_BUS: number;
    CARPOOL: number;
    SELF_DRIVE: number;
  };
  hotelRooms: {
    pairMember: number;
    pairCompanion: number;
    single: number;
  };
  shirtCounts: Record<string, number>;
}

const SHIRT_ORDER = [
  'XXS',
  'XS',
  'S',
  'M',
  'L',
  'XL',
  '2XL',
  'XXL',
  '3XL',
  'XXXL',
  '4XL',
  '5XL',
  '6XL',
];

function createEmptyGenderBreakdown(): GenderCountBreakdown {
  return { male: 0, female: 0, unspecified: 0, total: 0 };
}

function addGenderCount(bucket: GenderCountBreakdown, gender: 'M' | 'F' | null) {
  bucket.total += 1;
  if (gender === 'M') bucket.male += 1;
  else if (gender === 'F') bucket.female += 1;
  else bucket.unspecified += 1;
}

/**
 * ใช้เพศจากฐานข้อมูลก่อน หากยังไม่ระบุจึงตรวจจากคำนำหน้าชื่อ/ยศภาษาไทยที่ชัดเจน
 */
export function inferGenderFallback(
  gender: GenderCode | string | null | undefined,
  fullName?: string | null
): 'M' | 'F' | null {
  if (gender === 'M') return 'M';
  if (gender === 'F') return 'F';
  if (gender === 'OTHER') return null;

  const raw = (fullName ?? '').trim();
  if (!raw) return null;

  // ตัดตำแหน่งนำหน้าที่ไม่ระบุเพศออกก่อน (เช่น ผอ., ดร., รอง ผอ.)
  const normalized = raw
    .replace(
      /^(?:(?:รอง\s*ผอ\.|ผอ\.|ศ\.?\s*ดร\.|รศ\.?\s*ดร\.|ผศ\.?\s*ดร\.|ดร\.|ศ\.|รศ\.|ผศ\.)\s*)+/u,
      ''
    )
    .trim();

  // ยศตำรวจ/ทหารที่มีคำว่า "หญิง" กำกับ (เช่น พ.ต.อ.หญิง, ว่าที่ ร.ต.หญิง)
  if (/^(?:ว่าที่\s*)?(?:พล|พ|ร|จ|ส|ด)(?:\.[ก-ฮ]+)+\.?\s*หญิง/u.test(normalized)) {
    return 'F';
  }

  // คำนำหน้าเพศหญิง (ตรวจก่อนเพศชาย)
  if (
    /^(?:นางสาว|น\.ส\.|นาง|ด\.ญ\.|เด็กหญิง|คุณหญิง|ท่านผู้หญิง|พญ\.|แพทย์หญิง|ทพญ\.|ทันตแพทย์หญิง|mrs\.?|ms\.?|miss\b)/i.test(
      normalized
    )
  ) {
    return 'F';
  }

  // คำนำหน้าเพศชาย (เลี่ยงคำว่า นายก / นายทะเบียน)
  if (
    /^(?:นาย(?!ก(?:\s|สมาคม|ฯ|$)|ทะเบียน|ช่าง)|ด\.ช\.|เด็กชาย|พระภิกษุ|สามเณร|นพ\.|นายแพทย์|ทพ\.|ทันตแพทย์|mr\.?\b)/i.test(
      normalized
    )
  ) {
    return 'M';
  }

  return null;
}

function sortShirtCounts(counts: Record<string, number>): Record<string, number> {
  const entries = Object.entries(counts).sort(([a], [b]) => {
    const ia = SHIRT_ORDER.indexOf(a.toUpperCase());
    const ib = SHIRT_ORDER.indexOf(b.toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, 'en', { numeric: true });
  });
  return Object.fromEntries(entries);
}

/**
 * คำนวณสรุปยอดผู้ตอบแบบสำรวจ แยกชาย / หญิง / ผู้ติดตาม / การเดินทาง / ที่พัก / เสื้อ
 */
export function computeSurveySummary(
  totalActiveMembers: number,
  responses: SurveyResponseDTO[]
): SurveySummaryStats {
  const attendingMembers = createEmptyGenderBreakdown();
  const attendingCompanions = createEmptyGenderBreakdown();
  const travelCounts = {
    CLUB_BUS: 0,
    CARPOOL: 0,
    SELF_DRIVE: 0,
  };
  const hotelRooms = {
    pairMember: 0,
    pairCompanion: 0,
    single: 0,
  };
  const rawShirtCounts: Record<string, number> = {};

  let notAttendingMembers = 0;
  let undecidedMembers = 0;

  const addShirt = (size?: string | null) => {
    const clean = (size ?? '').trim();
    if (!clean) return;
    rawShirtCounts[clean] = (rawShirtCounts[clean] ?? 0) + 1;
  };

  for (const r of responses) {
    if (r.attendance_status === 'ATTENDING') {
      addGenderCount(
        attendingMembers,
        inferGenderFallback(r.member_gender, r.member_name)
      );

      if (r.travel_mode === 'CLUB_BUS') travelCounts.CLUB_BUS += 1;
      else if (r.travel_mode === 'CARPOOL') travelCounts.CARPOOL += 1;
      else if (r.travel_mode === 'SELF_DRIVE') travelCounts.SELF_DRIVE += 1;

      if (r.hotel_needed) {
        if (r.room_type === 'PAIR_MEMBER') hotelRooms.pairMember += 1;
        else if (r.room_type === 'PAIR_COMPANION') hotelRooms.pairCompanion += 1;
        else if (r.room_type === 'SINGLE') hotelRooms.single += 1;
      }

      addShirt(r.shirt_size);

      for (const comp of r.companions ?? []) {
        addGenderCount(
          attendingCompanions,
          inferGenderFallback(comp.gender, comp.full_name)
        );
        addShirt(comp.shirt_size);
      }
    } else if (r.attendance_status === 'NOT_ATTENDING') {
      notAttendingMembers += 1;
    } else if (r.attendance_status === 'UNDECIDED') {
      undecidedMembers += 1;
    }
  }

  const attendingGrand: GenderCountBreakdown = {
    male: attendingMembers.male + attendingCompanions.male,
    female: attendingMembers.female + attendingCompanions.female,
    unspecified: attendingMembers.unspecified + attendingCompanions.unspecified,
    total: attendingMembers.total + attendingCompanions.total,
  };

  const respondedMembers =
    attendingMembers.total + notAttendingMembers + undecidedMembers;
  const pendingMembers = Math.max(0, totalActiveMembers - respondedMembers);

  return {
    totalMembers: totalActiveMembers,
    attendingMembers,
    attendingCompanions,
    attendingGrand,
    notAttendingMembers,
    undecidedMembers,
    pendingMembers,
    travelCounts,
    hotelRooms,
    shirtCounts: sortShirtCounts(rawShirtCounts),
  };
}