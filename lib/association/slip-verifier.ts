// lib/association/slip-verifier.ts
export interface SlipVerifyInput {
  associationId: string;
  expectedAmount: number;
  expectedReceiver?: {
    bankCode: string;
    accountNumberDigits: string;
    accountNameTh: string;
    promptpayId?: string | null;
  } | null;
  slipBuffer: Buffer;
  fileSha256: string;
}

export interface SlipVerifyResult {
  provider: 'MANUAL' | 'SLIP2GO';
  status:
    | 'PENDING_MANUAL'
    | 'AUTO_VERIFIED'
    | 'AMOUNT_MISMATCH'
    | 'RECEIVER_MISMATCH'
    | 'DUPLICATE_REF'
    | 'UNREADABLE'
    | 'ERROR_FALLBACK';
  transRef?: string | null;
  amount?: number | null;
  receiverName?: string | null;
  receiverAccountMasked?: string | null;
  receiverMatched?: boolean | null;
  raw?: unknown;
}

export async function verifyPaymentSlip(
  _input: SlipVerifyInput
): Promise<SlipVerifyResult> {
  if (process.env.SLIP2GO_ENABLED !== 'true') {
    return { provider: 'MANUAL', status: 'PENDING_MANUAL' };
  }
  // เมื่อตรวจสอบเงื่อนไขและได้ API Key จาก Slip2Go แล้ว ให้เรียก adapter ที่จุดนี้จุดเดียว
  return { provider: 'SLIP2GO', status: 'ERROR_FALLBACK' };
}