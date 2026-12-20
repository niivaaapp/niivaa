export interface PairingConfig {
  defaultSize: number;
  setSizes: number[];
  repeatMonks: boolean;
  skipPresidingMonk?: boolean;
}

export interface PairingItemLike {
  id: string;
  role_type: string;
  group_name?: string | null;
  sequence_order?: number;
  is_revealed?: boolean;
  is_completed?: boolean;
  note?: string | null;
  extra_details?: Record<string, any> | null;
  event_attendees?: {
    prefix?: string;
    fullname?: string;
    position?: string;
    organization?: string;
    bio_note?: string;
    gift_image_url?: string;
    global_profiles?: {
      profile_image_url?: string;
    } | null;
  } | null;
}

export interface PairingRow<T extends PairingItemLike = PairingItemLike> {
  guest: T;
  monk: T | null;
  globalIndex: number;
  subIndex: number;
}

export interface PairingSet<T extends PairingItemLike = PairingItemLike> {
  setNumber: number;
  size: number;
  rows: PairingRow<T>[];
}

export function buildPangsukulSets<T extends PairingItemLike>(
  guests: T[],
  monks: T[],
  config: PairingConfig
): PairingSet<T>[] {
  if (guests.length === 0) return [];
  const sets: PairingSet<T>[] = [];
  let cursor = 0;
  let setIdx = 0;

  while (cursor < guests.length) {
    const rawSize =
      setIdx === 0
        ? (config.setSizes?.[0] ?? 1)
        : (config.setSizes?.[setIdx] ?? config.defaultSize);
    const size = Math.max(1, Number(rawSize) || 1);
    const chunk = guests.slice(cursor, cursor + size);

    const rows: PairingRow<T>[] = chunk.map((guest, localIdx) => {
      const globalIndex = cursor + localIdx;
      const monk =
        monks.length === 0
          ? null
          : config.repeatMonks
            ? monks[globalIndex % monks.length]
            : (monks[globalIndex] || null);

      return {
        guest,
        monk,
        globalIndex,
        subIndex: localIdx + 1,
      };
    });

    sets.push({
      setNumber: setIdx + 1,
      size,
      rows,
    });

    cursor += size;
    setIdx += 1;
  }

  return sets;
}