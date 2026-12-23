import { NextRequest, NextResponse } from 'next/server';

function getApiKeys(): string[] {
  const raw = process.env.YOUTUBE_API_KEY || '';
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

// ฟังก์ชันยิง YouTube API พร้อมสลับคีย์สำรองอัตโนมัติเมื่อโควต้าเต็ม
async function fetchYouTubeWithFallback(buildUrl: (key: string) => string) {
  const keys = getApiKeys();
  if (keys.length === 0) {
    return { error: 'ยังไม่ได้ตั้งค่า YOUTUBE_API_KEY ในเซิร์ฟเวอร์', status: 500 };
  }

  let lastStatus = 500;
  let lastError: any = null;

  for (const key of keys) {
    const res = await fetch(buildUrl(key), { next: { revalidate: 300 } }); // แคชผลลัพธ์ซ้ำ 5 นาที
    const data = await res.json();

    if (res.ok) {
      return { data, status: 200 };
    }

    lastStatus = res.status;
    lastError = data;

    // ถ้าเป็น Error โควต้าเต็ม (403) ให้ลองคีย์ถัดไป
    const reason = data?.error?.errors?.[0]?.reason;
    if (res.status === 403 && (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded')) {
      continue;
    }
    break;
  }

  return { error: lastError?.error?.message || 'YouTube API Error', status: lastStatus };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type') || 'search';

  // 1. ดึงความยาวคลิป (ใช้แค่ 1 หน่วยโควต้า)
  if (type === 'duration') {
    const videoId = (searchParams.get('videoId') || '').trim();
    if (!videoId) {
      return NextResponse.json({ error: 'missing videoId' }, { status: 400 });
    }

    const result = await fetchYouTubeWithFallback(
      (key) =>
        `https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(videoId)}&part=contentDetails&key=${key}`
    );

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result.data);
  }

  // 2. ค้นหาเพลง (ใช้ 100 หน่วยโควต้าต่อครั้ง)
  const q = (searchParams.get('q') || '').trim();
  const maxResults = Math.min(15, Math.max(1, Number(searchParams.get('maxResults')) || 10));
  const categoryId = searchParams.get('categoryId') || '';

  if (!q) {
    return NextResponse.json({ items: [] });
  }

  const catParam = categoryId ? `&videoCategoryId=${encodeURIComponent(categoryId)}` : '';
  const result = await fetchYouTubeWithFallback(
    (key) =>
      `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=${maxResults}&q=${encodeURIComponent(
        q
      )}&type=video${catParam}&key=${key}`
  );

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result.data);
}