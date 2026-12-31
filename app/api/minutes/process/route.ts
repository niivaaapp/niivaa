import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@/utils/supabase/server'; // ปรับ path ตามโปรเจกต์ของคุณ

// อนุญาตให้ API ทำงานได้นานขึ้นสำหรับไฟล์เสียงขนาดใหญ่ (สูงสุด 60s บน Vercel Hobby / 300s บน Pro)
export const maxDuration = 60;

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// ฟังก์ชันสร้าง Prompt แยกตามโหมดการใช้งานทั้ง 3 รูปแบบ
function buildPrompt(
  mode: 'meeting' | 'interview' | 'classroom',
  title: string,
  glossary: string[],
  bookmarks: { timestamp_seconds: number; label: string }[],
  styleProfile: any
) {
  const glossaryText = glossary.length > 0 ? glossary.join(', ') : 'ไม่มีข้อมูลเพิ่มเติม';
  const bookmarksText =
    bookmarks.length > 0
      ? bookmarks
          .map((b) => `- นาทีที่ ${Math.floor(b.timestamp_seconds / 60)}:${String(b.timestamp_seconds % 60).padStart(2, '0')} : ${b.label}`)
          .join('\n')
      : 'ไม่มีการปักหมุด';

  const styleText =
    styleProfile && Object.keys(styleProfile).length > 0
      ? JSON.stringify(styleProfile)
      : 'ใช้ภาษาราชการ/ภาษาเขียนที่สุภาพ กระชับ เป็นทางการ';

  const baseContext = `
### ข้อมูลอ้างอิง:
- ชื่อเรื่อง: ${title}
- คำศัพท์เฉพาะ / รายชื่อผู้พูด (ใช้เทียบเคียงเพื่อสะกดให้ถูกต้อง): ${glossaryText}
- จุดที่ผู้ใช้ปักหมุดเน้นสำคัญระหว่างอัดเสียง:
${bookmarksText}
- สไตล์ภาษาของหน่วยงาน: ${styleText}

### กฎเหล็ก:
1. ถอดเสียงภาษาไทยให้ครบถ้วนและถูกต้องที่สุด ใส่ในฟิลด์ "raw_transcript"
2. ห้ามแต่งเติมข้อมูล ตัวเลข หรือมติที่ไม่ได้พูดจริงในไฟล์เสียง
3. ตอบกลับเป็น Valid JSON เท่านั้น ห้ามมีข้อความอื่นนอกเหนือจาก JSON
`;

  if (mode === 'interview') {
    return `คุณคือบรรณาธิการและนักวิจัยมืออาชีพ จงฟังไฟล์เสียงสัมภาษณ์นี้แล้วถอดความพร้อมสรุปเป็น JSON ตามโครงสร้างนี้:
${baseContext}
### โครงสร้าง JSON ที่ต้องการ:
{
  "raw_transcript": "ข้อความถอดเสียงแบบถาม-ตอบ (Q&A) ระบุผู้สัมภาษณ์และผู้ให้สัมภาษณ์ให้ชัดเจน",
  "structured": {
    "meeting_title": "${title}",
    "executive_summary": "สรุปภาพรวมบทสัมภาษณ์ 3-5 บรรทัด",
    "agendas": [
      {
        "agenda_number": 1,
        "topic": "ประเด็นคำถามหลักที่ 1",
        "discussion_points": ["คำตอบและรายละเอียดสำคัญจากผู้ให้สัมภาษณ์"],
        "resolution": "ประโยคเด็ด / Key Quote หรือข้อสรุปของประเด็นนี้"
      }
    ]
  }
}`;
  }

  if (mode === 'classroom') {
    return `คุณคือติวเตอร์และผู้ช่วยจดเลกเชอร์มืออาชีพ จงฟังไฟล์เสียงการสอนนี้แล้วสรุปเป็นชีทอ่านสอบ (Study Notes) ในรูปแบบ JSON:
${baseContext}
### โครงสร้าง JSON ที่ต้องการ:
{
  "raw_transcript": "ข้อความถอดเสียงการบรรยายทั้งหมด",
  "structured": {
    "meeting_title": "${title}",
    "executive_summary": "สรุปภาพรวมบทเรียนวันนี้แบบเข้าใจง่าย",
    "agendas": [
      {
        "agenda_number": 1,
        "topic": "สรุปเนื้อหาสำคัญ (Key Concepts)",
        "discussion_points": ["ประเด็นความรู้ข้อที่ 1", "ประเด็นความรู้ข้อที่ 2"],
        "resolution": "จุดเน้นออกสอบ (Exam Hints) หรือสิ่งที่ผู้สอนย้ำ"
      },
      {
        "agenda_number": 2,
        "topic": "คำศัพท์ สูตร และนิยามสำคัญ",
        "discussion_points": ["คำศัพท์/สูตร : คำอธิบาย"],
        "resolution": "การบ้าน / งานที่มอบหมายและกำหนดส่ง (ถ้าไม่มีให้ใส่ - ไม่มี -)"
      }
    ]
  }
}`;
  }

  // Default: mode === 'meeting' (รายงานการประชุม 5 วาระตามระเบียบงานสารบรรณ)
  return `คุณคือเลขานุการและเจ้าหน้าที่งานสารบรรณมืออาชีพ จงฟังไฟล์เสียงการประชุมนี้แล้วถอดความพร้อมเรียบเรียงเป็น "รายงานการประชุม 5 วาระมาตรฐานราชการไทย" ในรูปแบบ JSON:
${baseContext}
### โครงสร้าง JSON ที่ต้องการ:
{
  "raw_transcript": "ข้อความถอดเสียงการประชุมทั้งหมด",
  "structured": {
    "meeting_title": "${title}",
    "executive_summary": "สรุปภาพรวมการประชุมแบบกระชับ 3-5 บรรทัด",
    "agendas": [
      {
        "agenda_number": 1,
        "topic": "เรื่องที่ประธานแจ้งให้ที่ประชุมทราบ",
        "discussion_points": ["รายละเอียดที่ประธานแจ้ง (ถ้าไม่มีให้ใส่ - ไม่มี -)"],
        "resolution": "รับทราบ"
      },
      {
        "agenda_number": 2,
        "topic": "เรื่องรับรองรายงานการประชุมครั้งที่แล้ว",
        "discussion_points": ["รายละเอียดการรับรองหรือขอแก้ไข (ถ้าไม่มีให้ใส่ - ไม่มี -)"],
        "resolution": "รับรอง / - ไม่มี -"
      },
      {
        "agenda_number": 3,
        "topic": "เรื่องสืบเนื่อง / เรื่องเสนอเพื่อทราบ",
        "discussion_points": ["รายละเอียดเรื่องเสนอเพื่อทราบ"],
        "resolution": "รับทราบ"
      },
      {
        "agenda_number": 4,
        "topic": "เรื่องเสนอเพื่อพิจารณา",
        "discussion_points": ["ข้อเท็จจริงและประเด็นการอภิปราย"],
        "resolution": "มติที่ประชุมในวาระที่ 4 อย่างชัดเจน"
      },
      {
        "agenda_number": 5,
        "topic": "เรื่องอื่น ๆ",
        "discussion_points": ["เรื่องอื่นๆ ที่หารือ (ถ้าไม่มีให้ใส่ - ไม่มี -)"],
        "resolution": "รับทราบ / - ไม่มี -"
      }
    ]
  }
}`;
}

export async function POST(req: NextRequest) {
  let uploadedFileName: string | null = null;

  try {
    const { sessionId } = await req.json();
    if (!sessionId) {
      return NextResponse.json({ error: 'กรุณาระบุ sessionId' }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' }, { status: 401 });
    }

    // 1. ดึงข้อมูลเซสชัน, บุ๊กมาร์ก และแม่แบบ (RLS จะช่วยเช็กสิทธิ์ให้อัตโนมัติ)
    const { data: session, error: sessErr } = await supabase
      .schema('minutes')
      .from('sessions')
      .select('id, tenant_id, template_id, title, mode, audio_url, context_metadata')
      .eq('id', sessionId)
      .single();

    if (sessErr || !session) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลเซสชันหรือไม่มีสิทธิ์เข้าถึง' }, { status: 404 });
    }

    if (!session.audio_url) {
      return NextResponse.json({ error: 'ยังไม่มีไฟล์เสียงในเซสชันนี้' }, { status: 400 });
    }

    // อัปเดตสถานะเป็นกำลังถอดเสียง
    await supabase
      .schema('minutes')
      .from('sessions')
      .update({ status: 'transcribing', error_message: null })
      .eq('id', sessionId);

    const [{ data: bookmarks }, { data: template }] = await Promise.all([
      supabase
        .schema('minutes')
        .from('session_bookmarks')
        .select('timestamp_seconds, label')
        .eq('session_id', sessionId)
        .order('timestamp_seconds', { ascending: true }),
      session.template_id
        ? supabase
            .schema('minutes')
            .from('templates')
            .select('style_profile')
            .eq('id', session.template_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    // 2. ดาวน์โหลดไฟล์เสียงจาก Supabase Storage (Bucket: minutes-audio)
    const { data: audioBlob, error: dlErr } = await supabase.storage
      .from('minutes-audio')
      .download(session.audio_url);

    if (dlErr || !audioBlob) {
      throw new Error(`ไม่สามารถดาวน์โหลดไฟล์เสียงได้: ${dlErr?.message}`);
    }

    // 3. อัปโหลดไฟล์เสียงขึ้น Gemini Files API (ตัด ;codecs=... ออกให้เหลือแค่ audio/webm)
    const rawMimeType = audioBlob.type || 'audio/webm';
    const cleanMimeType = rawMimeType.split(';')[0].trim();

    const uploadedFile = await ai.files.upload({
      file: audioBlob,
      config: { mimeType: cleanMimeType },
    });
    uploadedFileName = uploadedFile.name ?? null;

    if (!uploadedFile.uri) {
      throw new Error('อัปโหลดไฟล์เสียงไปยัง Gemini ไม่สำเร็จ (ไม่พบ File URI)');
    }

    // อัปเดตสถานะเป็นกำลังสรุปรายงาน
    await supabase
      .schema('minutes')
      .from('sessions')
      .update({ status: 'summarizing' })
      .eq('id', sessionId);

    // 4. ส่งให้ Gemini 2.5 Flash ถอดเสียงและสรุปเป็น JSON
    const glossary: string[] = session.context_metadata?.participants || [];
    const prompt = buildPrompt(
      session.mode,
      session.title,
      glossary,
      bookmarks || [],
      template?.style_profile
    );

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            {
              fileData: {
                fileUri: uploadedFile.uri,
                mimeType: uploadedFile.mimeType || cleanMimeType,
              },
            },
            { text: prompt },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    const parsedResult = JSON.parse(response.text || '{}');
    const rawTranscript = parsedResult.raw_transcript || '';
    const structuredJson = parsedResult.structured || {};

    // 5. บันทึกผลลัพธ์ลงตาราง minutes.session_outputs
    const { error: outErr } = await supabase
      .schema('minutes')
      .from('session_outputs')
      .upsert(
        {
          session_id: sessionId,
          raw_transcript: rawTranscript,
          ai_structured_json: structuredJson,
          edited_json: structuredJson, // คัดลอกเป็นฉบับเริ่มต้นให้ผู้ใช้ตรวจแก้ได้ทันที
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'session_id' }
      );

    if (outErr) throw outErr;

    // 6. อัปเดตสถานะเซสชันเป็น 'review' (รอเจ้าหน้าที่ตรวจทาน)
    await supabase
      .schema('minutes')
      .from('sessions')
      .update({ status: 'review' })
      .eq('id', sessionId);

    return NextResponse.json({
      success: true,
      raw_transcript: rawTranscript,
      structured: structuredJson,
    });
  } catch (err: any) {
    console.error('SmartMinutes AI Process Error:', err);
    return NextResponse.json(
      { error: err.message || 'เกิดข้อผิดพลาดในการประมวลผล AI' },
      { status: 500 }
    );
  } finally {
    // ลบไฟล์เสียงชั่วคราวออกจากเซิร์ฟเวอร์ Gemini เพื่อความปลอดภัยของข้อมูลหน่วยงาน
    if (uploadedFileName) {
      await ai.files.delete({ name: uploadedFileName }).catch(() => {});
    }
  }
}