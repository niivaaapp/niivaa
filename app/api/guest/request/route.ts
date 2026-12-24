import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('ยังไม่ได้ตั้งค่า NEXT_PUBLIC_SUPABASE_URL หรือ SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?(?:.*&)?v=))([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

function isMatchMode(title: string, mode?: string | null) {
  if (!title) return false;
  const lower = title.toLowerCase();
  const isK = lower.includes('karaoke') || lower.includes('คาราโอเกะ');
  if (mode === 'karaoke') return isK;
  if (mode === 'listening') return !isK;
  return true;
}

// GET: ดึงชื่อเพลย์ลิสต์ + ค้นหาเพลง (ถ้ามี ?q=...)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const playlistId = searchParams.get('playlistId') || '';
    const q = (searchParams.get('q') || '').trim();

    if (!UUID_REGEX.test(playlistId)) {
      return NextResponse.json({ error: 'รหัสห้องไม่ถูกต้อง' }, { status: 400 });
    }

    const supabase = getAdminSupabase();

    const { data: playlist, error: plError } = await supabase
      .from('playlists')
      .select('id, name, type')
      .eq('id', playlistId)
      .maybeSingle();

    if (plError || !playlist) {
      return NextResponse.json({ error: 'ไม่พบชุดสื่อ / ห้องนี้' }, { status: 404 });
    }

    // หากไม่ได้ส่งคำค้นหา ส่งกลับแค่ข้อมูลห้อง + จำนวนคิวปัจจุบัน
    if (!q) {
      const { count } = await supabase
        .from('tracks')
        .select('id', { count: 'exact', head: true })
        .eq('playlist_id', playlistId)
        .eq('is_played', false);

      return NextResponse.json({
        playlist,
        queueCount: count || 0,
      });
    }

    // 1. ค้นหาในคลัง master_songs ก่อน (ประหยัดโควต้า YouTube API)
    const { data: stockData } = await supabase
      .from('master_songs')
      .select('video_id, title, thumbnail_url')
      .ilike('title', `%${q}%`)
      .limit(16);

    const filteredStock = (stockData || []).filter((s) =>
      isMatchMode(s.title, playlist.type)
    );

    if (filteredStock.length > 0) {
      return NextResponse.json({
        playlist,
        results: filteredStock.map((s) => ({ ...s, source: 'stock' })),
      });
    }

    // 2. Fallback ค้นหา YouTube API (ใช้ env key ฝั่ง server เท่านั้น)
    const ytKey = process.env.YOUTUBE_API_KEY || process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;
    if (!ytKey) {
      return NextResponse.json({
        playlist,
        results: [],
        hint: 'ไม่พบเพลงในคลัง กรุณาวางลิงก์ YouTube โดยตรงแทนได้ครับ',
      });
    }

    const suffix = playlist.type === 'karaoke' ? ' คาราโอเกะ' : '';
    const ytRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=8&q=${encodeURIComponent(
        q + suffix
      )}&type=video&key=${ytKey}`
    );

    if (!ytRes.ok) {
      return NextResponse.json({
        playlist,
        results: [],
        hint: 'ค้นหา YouTube ชั่วคราวไม่พร้อม กรุณาวางลิงก์ YouTube โดยตรงแทนได้ครับ',
      });
    }

    const ytData = await ytRes.json();
    const ytResults = (ytData.items || []).map((item: any) => ({
      video_id: item.id.videoId,
      title: item.snippet.title,
      thumbnail_url: item.snippet.thumbnails?.default?.url || `https://img.youtube.com/vi/${item.id.videoId}/hqdefault.jpg`,
      source: 'youtube',
    }));

    return NextResponse.json({ playlist, results: ytResults });
  } catch (err: any) {
    console.error('Guest GET Error:', err);
    return NextResponse.json({ error: err?.message || 'Server error' }, { status: 500 });
  }
}

// POST: ส่งเพลงเข้าคิว (action: 'song') หรือส่งข้อความขึ้นแถบวิ่ง (action: 'message')
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, playlistId } = body || {};

    if (!UUID_REGEX.test(playlistId || '')) {
      return NextResponse.json({ error: 'รหัสห้องไม่ถูกต้อง' }, { status: 400 });
    }

    const supabase = getAdminSupabase();

    // ตรวจสอบว่าห้องมีอยู่จริง
    const { data: playlist } = await supabase
      .from('playlists')
      .select('id, name')
      .eq('id', playlistId)
      .maybeSingle();

    if (!playlist) {
      return NextResponse.json({ error: 'ไม่พบห้องนี้ในระบบ' }, { status: 404 });
    }

    // --- กรณี A: ขอเพลง / เพิ่มเข้าคิว ---
    if (action === 'song') {
      const singerName = String(body.singerName || '').trim().slice(0, 40) || 'แขกผู้ร่วมงาน';
      let videoId: string | null = body.videoId ? extractYouTubeId(String(body.videoId)) : null;
      let title = String(body.title || '').trim();
      let thumbnailUrl = String(body.thumbnailUrl || '').trim();

      if (!videoId && body.youtubeUrl) {
        videoId = extractYouTubeId(String(body.youtubeUrl));
      }

      if (!videoId) {
        return NextResponse.json({ error: 'ไม่พบรหัสวิดีโอ YouTube ที่ถูกต้อง' }, { status: 400 });
      }

      // หากยังไม่มีชื่อเพลง (เช่น วางลิงก์มาโดยตรง) ให้ดึงจาก oEmbed ฟรี
      if (!title || !thumbnailUrl) {
        try {
          const oEmbedRes = await fetch(
            `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
          );
          if (oEmbedRes.ok) {
            const oEmbed = await oEmbedRes.json();
            title = title || oEmbed.title;
            thumbnailUrl = thumbnailUrl || oEmbed.thumbnail_url;
          }
        } catch {
          // ใช้ค่าสำรองด้านล่าง
        }
        title = title || `YouTube Video (${videoId})`;
        thumbnailUrl = thumbnailUrl || `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
      }

      // 1. บันทึกลง master_songs ก่อน (รองรับ Foreign Key ของตาราง tracks)
      const { error: masterErr } = await supabase
        .from('master_songs')
        .upsert(
          {
            video_id: videoId,
            title,
            thumbnail_url: thumbnailUrl,
          },
          { onConflict: 'video_id' }
        );

      if (masterErr) throw masterErr;

      // 2. หา order_index ล่าสุดเพื่อนำไปต่อท้ายคิว
      const { data: lastTrack } = await supabase
        .from('tracks')
        .select('order_index')
        .eq('playlist_id', playlistId)
        .order('order_index', { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextOrderIndex = (lastTrack?.order_index ?? -1) + 1;

      // 3. เพิ่มลงตาราง tracks (หน้าหลักมี Realtime ดึงขึ้นจอทันที)
      const { data: inserted, error: trackErr } = await supabase
        .from('tracks')
        .insert({
          playlist_id: playlistId,
          video_id: videoId,
          singer_name: singerName,
          order_index: nextOrderIndex,
          repeat_count: 1,
          is_played: false,
          is_app_intro: false,
        })
        .select('id')
        .single();

      if (trackErr) throw trackErr;

      const { count } = await supabase
        .from('tracks')
        .select('id', { count: 'exact', head: true })
        .eq('playlist_id', playlistId)
        .eq('is_played', false);

      return NextResponse.json({
        success: true,
        trackId: inserted.id,
        title,
        singerName,
        queuePosition: count || 1,
      });
    }

    // --- กรณี B: ส่งข้อความขึ้นแถบวิ่ง (Marquee) ---
    if (action === 'message') {
      const senderName = String(body.senderName || '').trim().slice(0, 40) || 'แขกผู้ร่วมงาน';
      const message = String(body.message || '').trim().slice(0, 120);

      if (!message) {
        return NextResponse.json({ error: 'กรุณาพิมพ์ข้อความก่อนส่ง' }, { status: 400 });
      }

      const { data: insertedMsg, error: msgErr } = await supabase
        .from('guest_marquee_messages')
        .insert({
          playlist_id: playlistId,
          sender_name: senderName,
          message,
          is_shown: false,
        })
        .select('id, sender_name, message, created_at')
        .single();

      if (msgErr) throw msgErr;

      return NextResponse.json({
        success: true,
        item: insertedMsg,
      });
    }

    return NextResponse.json({ error: 'ไม่รู้จักประเภทคำสั่ง' }, { status: 400 });
  } catch (err: any) {
    console.error('Guest POST Error:', err);
    return NextResponse.json({ error: err?.message || 'ไม่สามารถบันทึกข้อมูลได้' }, { status: 500 });
  }
}