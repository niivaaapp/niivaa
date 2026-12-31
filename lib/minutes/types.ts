export interface DirectoryPerson {
  id: string;
  name: string;
  position: string;
  default_group: 'attendee' | 'participant'; // attendee = ผู้มาประชุม (กรรมการ), participant = ผู้เข้าร่วมประชุม
}

export interface Signatory {
  name: string;
  position: string;
  role_label: string;
}

export interface TenantSettings {
  use_thai_numerals: boolean;
  font_family: 'TH Sarabun IT๙' | 'TH Sarabun New';
  venue: {
    room: string;
    building: string;
    org_name: string;
    province: string;
  };
  chairperson: {
    name: string;
    position: string;
  };
  signatories: {
    recorder: Signatory;
    reviewer_1: Signatory;
    reviewer_2: Signatory;
  };
  directory: DirectoryPerson[];
}

export const DEFAULT_TENANT_SETTINGS: TenantSettings = {
  use_thai_numerals: true,
  font_family: 'TH Sarabun IT๙',
  venue: { room: '', building: '', org_name: '', province: '' },
  chairperson: { name: '', position: '' },
  signatories: {
    recorder: { name: '', position: '', role_label: 'ผู้จดบันทึกการประชุม/ผู้พิมพ์รายงานการประชุม' },
    reviewer_1: { name: '', position: '', role_label: 'ผู้ตรวจรายงานการประชุม' },
    reviewer_2: { name: '', position: '', role_label: 'ผู้ตรวจรายงานการประชุม' },
  },
  directory: [],
};

export function formatDigits(text: string, useThaiNumerals: boolean): string {
  if (!useThaiNumerals || !text) return text;
  const thaiDigits = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
  return text.replace(/[0-9]/g, (d) => thaiDigits[Number(d)]);
}