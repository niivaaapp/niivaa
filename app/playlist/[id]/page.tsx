'use client';

import PlaylistCombobox from '@/components/PlaylistCombobox';
import KaraokeSettingsModal, { type SearchDisplayMode } from '@/components/KaraokeSettingsModal';
import {
  getKaraokeTheme,
  DEFAULT_KARAOKE_THEME_ID,
  getQueueFontColorHex,
  type QueueFontColorId,
} from '@/lib/karaokeThemes';
import GuestQrModal from '@/components/smartmedia/GuestQrModal';
import FloatingSearchModal from '@/components/smartmedia/FloatingSearchModal';
import ManualDrawer from '@/components/ManualDrawer';
import Link from 'next/link';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  LayoutGrid,Play,Library,
  SlidersHorizontal,
  Disc3,
  Search,
  Info,
  Mic,
  Trash2,
  Maximize,
  Settings,
  Music,
  Zap,
  Plus,
  QrCode,
  CheckCircle2,
  X,
  Headphones,
  Mic2,
  Minimize,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';

// โหลด YouTube IFrame API ครั้งเดียว
if (typeof window !== 'undefined' && !document.getElementById('youtube-api')) {
  const tag = document.createElement('script');
  tag.id = 'youtube-api';
  tag.src = 'https://www.youtube.com/iframe_api';
  document.body.appendChild(tag);
}

export default function SmartKaraokePage({ params }: { params: any }) {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get('preview') === 'true';
  const isMutedRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const isTransitioningRef = useRef<boolean>(false);
  const currentRepeatRef = useRef<number>(1);
  const [, setRemainingRepeats] = useState<number>(0);
  const [, setCurrentRepeatRound] = useState<number>(1);
  const [isDjVoiceOn, setIsDjVoiceOn] = useState(true);

  if (typeof window !== 'undefined' && !hasInitializedRef.current) {
    const urlParams = new URLSearchParams(window.location.search);
    let forceAudio = urlParams.get('forceAudio') === 'true';

    if (forceAudio) {
      window.name = 'FORCE_AUDIO_ACTIVE';
    } else if (window.name === 'FORCE_AUDIO_ACTIVE') {
      forceAudio = true;
    }

    let preview = urlParams.get('preview') === 'true';
    if (window.self !== window.top) {
      preview = true;
    }

    isMutedRef.current = preview && !forceAudio;
    hasInitializedRef.current = true;
  }

  // 📱 ตรวจจับมือถือ & แท็บเล็ต (จอ < 1024px หรือจอสัมผัส < 1280px ให้แสดงผลค้นหาแบบมือถือเหมือนกัน)
  const [isMobileOrTablet, setIsMobileOrTablet] = useState(false);

  useEffect(() => {
    const checkDevice = () => {
      const w = window.innerWidth;
      const isTouch =
        window.matchMedia('(pointer: coarse)').matches ||
        navigator.maxTouchPoints > 0;
      setIsMobileOrTablet(w < 1024 || (isTouch && w < 1280));
    };
    checkDevice();
    window.addEventListener('resize', checkDevice);
    return () => window.removeEventListener('resize', checkDevice);
  }, []);

  // 🎨 ธีมสีกล่องคิวฝั่งขวา (แยกส่วนบน = เข้มเท่านั้น, คิวเพลง = เข้มหรือสว่าง + สีฟ้อนต์)
  const [queueThemeId, setQueueThemeId] = useState<string>(DEFAULT_KARAOKE_THEME_ID);
  const [lastDarkThemeId, setLastDarkThemeId] = useState<string>(DEFAULT_KARAOKE_THEME_ID);
  const [queueFontColorId, setQueueFontColorId] = useState<QueueFontColorId>('auto');
  const [searchDisplayMode, setSearchDisplayMode] =
    useState<SearchDisplayMode>('right-overlay');

  const activeQueueTheme = getKaraokeTheme(queueThemeId);
  const isLightQueue = activeQueueTheme.mode === 'light';

  const topSectionTheme =
    activeQueueTheme.mode === 'dark'
      ? activeQueueTheme
      : getKaraokeTheme(lastDarkThemeId);

  const customQueueFontHex = getQueueFontColorHex(queueFontColorId);
  const effectiveQueueTextColor =
    isLightQueue && customQueueFontHex
      ? customQueueFontHex
      : activeQueueTheme.swatchText;

  // 📐 สัดส่วนความกว้างคอลัมน์คิวเพลงฝั่งขวา (ค่าเริ่มต้น 35%, ลากหรือเลื่อนปรับได้ 22% - 50%)
  const [asideWidthPercent, setAsideWidthPercent] = useState<number>(35);
  const [isResizingAside, setIsResizingAside] = useState<boolean>(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem('niivaa_queue_theme_id');
    const savedDarkTheme = localStorage.getItem('niivaa_last_dark_theme_id');
    const savedFontColor = localStorage.getItem(
      'niivaa_queue_font_color'
    ) as QueueFontColorId | null;
    const savedSearchMode = localStorage.getItem(
      'niivaa_search_display_mode'
    ) as SearchDisplayMode | null;
    const savedWidth = Number(localStorage.getItem('niivaa_aside_width_pct'));

    if (savedDarkTheme) setLastDarkThemeId(savedDarkTheme);
    if (savedTheme) {
      setQueueThemeId(savedTheme);
      const parsed = getKaraokeTheme(savedTheme);
      if (parsed.mode === 'dark') setLastDarkThemeId(savedTheme);
    }
    if (savedFontColor && ['auto', 'black', 'navy', 'deep-blue'].includes(savedFontColor)) {
      setQueueFontColorId(savedFontColor);
    }
    if (
      savedSearchMode &&
      ['right-overlay', 'bottom-strip', 'below-search', 'floating'].includes(savedSearchMode)
    ) {
      setSearchDisplayMode(savedSearchMode);
    }
    if (!Number.isNaN(savedWidth) && savedWidth >= 22 && savedWidth <= 50) {
      setAsideWidthPercent(savedWidth);
    }
  }, []);

  const handleSelectQueueTheme = (nextThemeId: string) => {
    setQueueThemeId(nextThemeId);
    localStorage.setItem('niivaa_queue_theme_id', nextThemeId);
    const nextTheme = getKaraokeTheme(nextThemeId);
    if (nextTheme.mode === 'dark') {
      setLastDarkThemeId(nextThemeId);
      localStorage.setItem('niivaa_last_dark_theme_id', nextThemeId);
    }
  };

  const handleSelectQueueFontColor = (nextColorId: QueueFontColorId) => {
    setQueueFontColorId(nextColorId);
    localStorage.setItem('niivaa_queue_font_color', nextColorId);
  };

  const handleChangeSearchDisplayMode = (mode: SearchDisplayMode) => {
    setSearchDisplayMode(mode);
    localStorage.setItem('niivaa_search_display_mode', mode);
  };
  const SEARCH_MODE_CYCLE: { id: SearchDisplayMode; label: string; title: string }[] = [
    { id: 'right-overlay', label: 'คิวขวา', title: 'โหมด 1: แสดงทับคอลัมน์คิวฝั่งขวา' },
    { id: 'bottom-strip', label: 'แถบล่าง', title: 'โหมด 2: แถบแนวนอนใต้ช่องค้นหา' },
    { id: 'below-search', label: 'ใต้ค้นหา', title: 'โหมด 3: รายการ 2 แถวใต้ช่องค้นหา' },
    { id: 'floating', label: 'ลอยตัว', title: 'โหมด 4: หน้าต่างลอยอิสระ' },
  ];

  const currentSearchModeInfo =
    SEARCH_MODE_CYCLE.find((m) => m.id === searchDisplayMode) || SEARCH_MODE_CYCLE[0];

  const cycleSearchDisplayMode = () => {
    const idx = SEARCH_MODE_CYCLE.findIndex((m) => m.id === searchDisplayMode);
    const next = SEARCH_MODE_CYCLE[(idx + 1) % SEARCH_MODE_CYCLE.length];
    handleChangeSearchDisplayMode(next.id);
  };
  const handleChangeAsideWidth = useCallback((nextPct: number) => {
    const clamped = Math.min(50, Math.max(22, Math.round(nextPct)));
    setAsideWidthPercent(clamped);
    localStorage.setItem('niivaa_aside_width_pct', String(clamped));
  }, []);

  useEffect(() => {
    if (!isResizingAside) return;

    const handleMouseMove = (e: MouseEvent) => {
      const pct = ((window.innerWidth - e.clientX) / window.innerWidth) * 100;
      handleChangeAsideWidth(pct);
    };

    const handleMouseUp = () => {
      setIsResizingAside(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingAside, handleChangeAsideWidth]);

  // Compact mode สำหรับ Iframe จอลอย
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const compactFromUrl = searchParams.get('compact') === 'true';
    if (compactFromUrl) {
      setIsCompact(true);
      sessionStorage.setItem('niivaa_compact_mode', 'true');
    } else {
      const savedMode = sessionStorage.getItem('niivaa_compact_mode') === 'true';
      setIsCompact(savedMode);
    }
  }, [searchParams]);

  const { id: playlistId } = React.use(params) as any;
  const router = useRouter();
  const [isManualOpen, setIsManualOpen] = useState(false);

  // --- [STATES - ระบบเล่นเพลง] ---
  const [isAppStarted, setIsAppStarted] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(null);
  const [promoId, setPromoId] = useState<string | null>(null);
  const [tracks, setTracks] = useState<any[]>([]);
  const [playlistInfo, setPlaylistInfo] = useState<any>(null);
  // 🎬 ตรวจสอบว่ากำลังเปิดชม "ชุดสื่อตัวอย่าง" อยู่หรือไม่ (เช็กจาก is_global หรือพารามิเตอร์ ?sample=true)
  const isSamplePlaylist =
    Boolean(playlistInfo?.is_global) || searchParams.get('sample') === 'true';
  const [isSampleBarMinimized, setIsSampleBarMinimized] = useState(false);

  const [allPlaylists, setAllPlaylists] = useState<any[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNextQueue, setShowNextQueue] = useState(false);
  const playerRef = useRef<any>(null);
  const videoPlayerRef = useRef<HTMLVideoElement>(null);

  const PROMO_VIDEOS = [
    'https://[โปรดแก้เป็น URL ของพี่]/storage/v1/object/public/promo-videos/promo_v1.mp4',
    'https://[โปรดแก้เป็น URL ของพี่]/storage/v1/object/public/promo-videos/promo_v2.mp4',
  ];

  // --- [STATES - ระบบค้นหาและข้อมูลเพลง] ---
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [allMasterSongs, setAllMasterSongs] = useState<any[]>([]);
  const [selectedResults, setSelectedResults] = useState<any[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isSmartListening, setIsSmartListening] = useState(false);
  const [isInstantListening, setIsInstantListening] = useState(false);

  // --- [STATES - โหมดและประกาศ] ---
  const [isKaraokeMode, setKaraokeMode] = useState(false);
  const [isListeningMode, setListeningMode] = useState(false);
  const [showAnnouncement, setShowAnnouncement] = useState(true);
  const [announcement, setAnnouncement] = useState('ยินดีต้อนรับสู่ NiiVaa SmartKaraoke');
  const [isLooping, setIsLooping] = useState(true);
  const [editingTrack, setEditingTrack] = useState<any | null>(null);
  const [isAutoDJ, setIsAutoDJ] = useState(false);

  // Marquee แจ้งคิวถัดไป & ข้อความจากมือถือแขก
  const [isQueueMarquee, setIsQueueMarquee] = useState(false);
  const marqueeTriggerRef = useRef(false);
  const marqueeTimeoutRef = useRef<any>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [activeGuestMsg, setActiveGuestMsg] = useState<{
    id: string;
    sender_name: string;
    message: string;
  } | null>(null);
  const guestMsgQueueRef = useRef<
    Array<{ id: string; sender_name: string; message: string }>
  >([]);
  const isShowingGuestMsgRef = useRef(false);
  const guestMsgTimerRef = useRef<any>(null);

  // ตัวแปรคำนวณเวลาตัดต่อ SME
  const [vidDuration, setVidDuration] = useState(0);
  const [cutTail, setCutTail] = useState(0);
  const [skipS, setSkipS] = useState(0);
  const [skipE, setSkipE] = useState(0);

  // Modal นำเข้าลิงก์สำรอง
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [singerName, setSingerName] = useState('');

  // Modal ตั้งค่า & สีขอบพรีเมียม
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [theme, setTheme] = useState({
    bg: '#000a12',
    border: '#006666',
    text: '#22d3ee',
    glow: 15,
    pulse: 2,
  });
  const [promoLoopCount, setPromoLoopCount] = useState(0);

  // รีเซ็ตตอนเปิดหน้าเพื่อให้เล่น Promo Video ก่อนเสมอ
  useEffect(() => {
    setCurrentVideoId(null);
    setIsAppStarted(false);
    setPromoLoopCount(0);
  }, []);

const isValidMode = (title: string) => {
  if (!title) return false;
  const normalized = title.toLowerCase().replace(/smart\s*karaoke/g, '');
  const isK = /\bkaraoke\b/.test(normalized) || normalized.includes('คาราโอเกะ');

  if (isKaraokeMode && !isK) return false;
  if (isListeningMode && isK) return false;
  return true;
};

  useEffect(() => {
    marqueeTriggerRef.current = false;
  }, [currentVideoId]);

  // ดึงความยาววิดีโอเมื่อเปิด Modal ตั้งค่า SME
  useEffect(() => {
    if (!editingTrack) return;
    setSkipS(editingTrack.skip_start || 0);
    setSkipE(editingTrack.skip_end || 0);

    const fetchVideoDuration = async () => {
      try {
        const res = await fetch(
          `/api/youtube?type=duration&videoId=${encodeURIComponent(editingTrack.video_id)}`
        );
        const data = await res.json();

        if (data.items && data.items.length > 0) {
          const iso = data.items[0].contentDetails.duration;
          const match = iso.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
          const h = parseInt(match?.[1] || '0', 10) || 0;
          const m = parseInt(match?.[2] || '0', 10) || 0;
          const s = parseInt(match?.[3] || '0', 10) || 0;
          const totalSeconds = h * 3600 + m * 60 + s;

          setVidDuration(totalSeconds);
          if (editingTrack.end_time > 0 && editingTrack.end_time < totalSeconds) {
            setCutTail(totalSeconds - editingTrack.end_time);
          } else {
            setCutTail(0);
          }
        }
      } catch {
        setVidDuration(0);
        setCutTail(0);
      }
    };
    fetchVideoDuration();
  }, [editingTrack]);

  // --- [FETCH DATA] ---
  const fetchAllData = useCallback(async () => {
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) return;

      const { data: allP, error: pError } = await supabase
        .from('playlists')
        .select('*, tracks(count)')
        .eq('user_id', user.id)
        .eq('is_global', false)
        .order('created_at', { ascending: false });

      if (pError) throw pError;

      let currentPlay: any = null;
      if (allP) {
        const formattedPlaylists = allP.map((p) => ({
          ...p,
          tracks_count: p.tracks?.[0]?.count || 0,
        }));
        setAllPlaylists(formattedPlaylists);
        currentPlay = formattedPlaylists.find((p) => p.id === playlistId);
      }

      if (!currentPlay) {
        const { data: globalP } = await supabase
          .from('playlists')
          .select('*, tracks(count)')
          .eq('id', playlistId)
          .eq('is_global', true)
          .maybeSingle();

        if (globalP) {
          currentPlay = {
            ...globalP,
            tracks_count: globalP.tracks?.[0]?.count || 0,
          };
        }
      }

      if (!currentPlay) {
        alert('คุณไม่มีสิทธิ์เข้าถึงเพลย์ลิสต์นี้ หรือไม่มีข้อมูลในระบบ!');
        window.location.href = '/playlistdashboard';
        return;
      }

      setPlaylistInfo(currentPlay);

      if (currentPlay.type === 'karaoke') {
        setKaraokeMode(true);
        setListeningMode(false);
      } else {
        setKaraokeMode(false);
        setListeningMode(true);
      }

      const { data: mData } = await supabase.from('master_songs').select('*');
      if (mData) setAllMasterSongs(mData);

      const { data: tData } = await supabase
        .from('tracks')
        .select('*, master_songs(*)')
        .eq('playlist_id', playlistId)
        .order('order_index', { ascending: true });
      setTracks(tData || []);

      const { data: promoData } = await supabase.from('promo_videos').select('video_url');
      if (promoData && promoData.length > 0 && !currentVideoId && !promoId) {
        const globalUrls = promoData.map((v) => v.video_url);
        setPromoId(globalUrls[Math.floor(Math.random() * globalUrls.length)]);
      }
    } catch (err) {
      console.error('Fetch Error:', err);
    }
  }, [playlistId, currentVideoId, promoId]);

  // Realtime Sync คิวเพลง (ยุบรวมเหลือช่องทางเดียว ไม่ซ้ำซ้อน)
  useEffect(() => {
    fetchAllData();
    if (!playlistId) return;

    const channel = supabase
      .channel(`player_queue_changes_${playlistId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tracks',
          filter: `playlist_id=eq.${playlistId}`,
        },
        () => {
          fetchAllData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchAllData, playlistId]);

  // Sync สถานะเพลงที่กำลังเล่น
  useEffect(() => {
    if (!playlistId) return;

    if (!isPreview) {
      supabase
        .from('current_playing')
        .upsert(
          { playlist_id: playlistId, video_id: null, title: 'Standby' },
          { onConflict: 'playlist_id' }
        )
        .then();
    } else {
      const checkCurrentPlaying = async () => {
        const { data, error } = await supabase
          .from('current_playing')
          .select('video_id')
          .eq('playlist_id', playlistId)
          .maybeSingle();

        if (!error && data?.video_id) {
          startApp(data.video_id, true);
        }
      };
      checkCurrentPlaying();
    }
  }, [isPreview, playlistId]);

  useEffect(() => {
    if (!playlistId) return;

    const syncChannel = supabase
      .channel(`sync_playing_status_${playlistId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'current_playing',
          filter: `playlist_id=eq.${playlistId}`,
        },
        (payload) => {
          const newVid = (payload.new as { video_id?: string })?.video_id;
          if (newVid) {
            startApp(newVid, true);
          } else {
            setIsAppStarted(false);
            setCurrentVideoId(null);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(syncChannel);
    };
  }, [playlistId]);

  // Realtime ข้อความวิ่งจากมือถือแขก (ยุบรวมเหลือช่องทางเดียว ทยอยขึ้นทีละข้อความ 20 วินาที)
  useEffect(() => {
    if (!playlistId) return;

    const showNextGuestMessage = () => {
      if (guestMsgQueueRef.current.length === 0) {
        isShowingGuestMsgRef.current = false;
        setActiveGuestMsg(null);
        return;
      }

      isShowingGuestMsgRef.current = true;
      const nextMsg = guestMsgQueueRef.current.shift()!;
      setActiveGuestMsg(nextMsg);

      if (guestMsgTimerRef.current) clearTimeout(guestMsgTimerRef.current);
      guestMsgTimerRef.current = setTimeout(() => {
        showNextGuestMessage();
      }, 20000);
    };

    const guestMsgChannel = supabase
      .channel(`guest_marquee_${playlistId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'guest_marquee_messages',
          filter: `playlist_id=eq.${playlistId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, any>;
          const msgText = String(row.message || row.content || row.text || '').trim();
          if (!msgText) return;

          const item = {
            id: String(row.id || Date.now()),
            sender_name: String(row.sender_name || row.guest_name || row.sender || '').trim(),
            message: msgText,
          };

          guestMsgQueueRef.current.push(item);
          if (!isShowingGuestMsgRef.current) {
            showNextGuestMessage();
          }
        }
      )
      .subscribe();

    return () => {
      if (guestMsgTimerRef.current) clearTimeout(guestMsgTimerRef.current);
      supabase.removeChannel(guestMsgChannel);
    };
  }, [playlistId]);

  useEffect(() => {
    if (playlistInfo?.type) {
      if (playlistInfo.type === 'karaoke') {
        setKaraokeMode(true);
        setListeningMode(false);
      } else {
        setKaraokeMode(false);
        setListeningMode(true);
      }
    }
  }, [playlistInfo]);

  useEffect(() => {
    if (videoPlayerRef.current) {
      videoPlayerRef.current.muted = isMutedRef.current || promoLoopCount >= 1;
    }
  }, [promoLoopCount]);

  useEffect(() => {
    if (currentVideoId) setPromoLoopCount(0);
  }, [currentVideoId]);

  useEffect(() => {
    if (playlistInfo?.theme_config) setTheme(playlistInfo.theme_config);
  }, [playlistInfo]);

  // --- [AI VOICE RESPONSE] ---
  const speakResponse = useCallback(
    (text: string) => {
      if (!isDjVoiceOn) {
        setAnnouncement(text);
        setShowAnnouncement(true);
        setTimeout(() => setShowAnnouncement(false), 8000);
        return;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'th-TH';
        utterance.volume = 0.5;
        utterance.rate = 1.2;
        utterance.pitch = 1.1;
        window.speechSynthesis.speak(utterance);
      }
    },
    [isDjVoiceOn]
  );

  // --- [LOGIC - เล่นเพลง] ---
  const startApp = (videoId: string, isFast = false) => {
    setIsAppStarted(true);

    const updateLockScreenMetadata = (id: string) => {
      if ('mediaSession' in navigator) {
        const song = allMasterSongs?.find((s: any) => s.video_id === id);
        navigator.mediaSession.metadata = new MediaMetadata({
          title: song?.title || 'NiiVaa คาราโอเกะ',
          artist: 'NiiVaa Smart System',
          artwork: song?.thumbnail_url
            ? [{ src: song.thumbnail_url, sizes: '512x512', type: 'image/jpeg' }]
            : [],
        });
      }
    };

    if (marqueeTimeoutRef.current) clearTimeout(marqueeTimeoutRef.current);
    setIsQueueMarquee(false);

    if (isFast) {
      setIsTransitioning(false);
      setCurrentVideoId(videoId);
      updateLockScreenMetadata(videoId);
    } else {
      setCurrentVideoId(null);
      setIsTransitioning(true);
      setTimeout(() => {
        setIsTransitioning(false);
        setCurrentVideoId(videoId);
        updateLockScreenMetadata(videoId);
      }, 5000);
    }
  };

  const updateCurrentPlayingRoom = async (v_id: string, v_title: string) => {
    if (!playlistId || !v_id) return;
    try {
      const payload = {
        video_id: v_id,
        title: v_title || 'Unknown Title',
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from('current_playing')
        .update(payload)
        .eq('playlist_id', playlistId)
        .select();

      if (!error && (!data || data.length === 0)) {
        await supabase
          .from('current_playing')
          .insert([{ playlist_id: playlistId, ...payload }])
          .select();
      }
    } catch (err) {
      console.error('Update playing room error:', err);
    }
  };

  const handleAddToQueue = async (song: any) => {
    const { data } = await supabase
      .from('tracks')
      .insert([{ playlist_id: playlistId, video_id: song.video_id }])
      .select();
    if (data) fetchAllData();
  };

  const handleRemoveTrack = async (id: string) => {
    const { error } = await supabase.from('tracks').delete().eq('id', id);
    if (!error) setTracks((prev) => prev.filter((t) => t.id !== id));
  };

  // --- [AUTO DJ] ---
  const triggerAutoDJ = useCallback(async () => {
    if (!isAutoDJ || allMasterSongs.length === 0 || (window as any).isAutoDJLock) return;

    const foundIndex = tracks.findIndex((track) => track.video_id === currentVideoId);
    const activeIndex = foundIndex !== -1 ? foundIndex : 0;
    const remainingTracks = tracks.length > 0 ? tracks.length - 1 - activeIndex : 0;

    if (remainingTracks >= 5) return;

    if (remainingTracks < 3) {
      (window as any).isAutoDJLock = true;
      const referenceTrack = tracks.length > 0 ? tracks[tracks.length - 1] : null;
      const targetCategory =
        referenceTrack?.master_songs?.category ||
        referenceTrack?.category ||
        playlistInfo?.name ||
        'เพลงฮิต';

      const isMatchCurrentMode = (title: string) => {
        if (!title) return false;
        const lower = title.toLowerCase();
        const hasKaraoke = lower.includes('karaoke') || lower.includes('คาราโอเกะ');
        return isKaraokeMode ? hasKaraoke : !hasKaraoke;
      };

      const pool = [
        ...allMasterSongs.filter((s) => {
          if (!isMatchCurrentMode(s.title)) return false;
          if (targetCategory && s.category && s.category !== targetCategory) return false;
          return true;
        }),
      ];

      const newSongsToAdd: any[] = [];
      const TARGET_AMOUNT = 2;

      if (pool.length === 0 && targetCategory) {
        const searchQ = isKaraokeMode
          ? `เพลง ${targetCategory} คาราโอเกะ`
          : `เพลง ${targetCategory} Official Audio -karaoke -คาราโอเกะ`;
        try {
          const res = await fetch(
            `/api/youtube?type=search&q=${encodeURIComponent(searchQ)}&maxResults=${TARGET_AMOUNT}&categoryId=10`
          );
          const ytData = await res.json();
          if (ytData.items?.length) {
            for (const item of ytData.items) {
              const newSong = {
                video_id: item.id.videoId,
                title: item.snippet.title,
                thumbnail_url: item.snippet.thumbnails.default.url,
                category: targetCategory,
              };
              await supabase.from('master_songs').upsert(newSong, { onConflict: 'video_id' });
              newSongsToAdd.push(newSong);
            }
          }
        } catch (err) {
          console.error('Auto DJ YouTube Error:', err);
        }
      } else if (pool.length > 0) {
        const amountToAdd = Math.min(TARGET_AMOUNT, pool.length);
        for (let i = 0; i < amountToAdd; i++) {
          const randomIndex = Math.floor(Math.random() * pool.length);
          newSongsToAdd.push(pool[randomIndex]);
          pool.splice(randomIndex, 1);
        }
      } else {
        const backupPool = [...allMasterSongs.filter((s) => isMatchCurrentMode(s.title))];
        const amountToAdd = Math.min(TARGET_AMOUNT, backupPool.length);
        for (let i = 0; i < amountToAdd; i++) {
          const randomIndex = Math.floor(Math.random() * backupPool.length);
          newSongsToAdd.push(backupPool[randomIndex]);
          backupPool.splice(randomIndex, 1);
        }
      }

      if (newSongsToAdd.length > 0) {
        newSongsToAdd.forEach((song) => handleAddToQueue(song));
        const msg = targetCategory
          ? `นีว่าออโต้ดีเจ จัดเพลงแนว ${targetCategory} ล่วงหน้าให้ 2 เพลงรวดครับ`
          : 'นีว่าออโต้ดีเจ สุ่มเพลงให้ล่วงหน้า 2 เพลงครับ';

        if (isDjVoiceOn) {
          speakResponse(msg);
        } else {
          setAnnouncement(msg);
          setShowAnnouncement(true);
          setTimeout(() => setShowAnnouncement(false), 10000);
        }
      }

      setTimeout(() => {
        (window as any).isAutoDJLock = false;
      }, 3000);
    }
  }, [isAutoDJ, allMasterSongs, isKaraokeMode, tracks, currentVideoId, playlistInfo, isDjVoiceOn, speakResponse]);

  useEffect(() => {
    if (isAutoDJ) triggerAutoDJ();
  }, [tracks.length, currentVideoId, isAutoDJ, triggerAutoDJ]);

  // --- [PLAY NEXT SONG] ---
  const playNextSong = useCallback(async () => {
    const currentIndex = tracks.findIndex((t) => t.video_id === currentVideoId);

    if (currentIndex !== -1) {
      const currentTrack = tracks[currentIndex];
      if (currentTrack.repeat_count > 1) {
        const newRepeatCount = currentTrack.repeat_count - 1;
        try {
          await supabase
            .from('tracks')
            .update({ repeat_count: newRepeatCount })
            .eq('id', currentTrack.id);
          fetchAllData();
          startApp(currentTrack.video_id, true);
          return;
        } catch (err) {
          console.error('Error updating repeat count:', err);
        }
      }
    }

    if (currentIndex !== -1 && currentIndex < tracks.length - 1) {
      startApp(tracks[currentIndex + 1].video_id, true);
    } else if (isAutoDJ) {
      triggerAutoDJ();
    } else {
      setIsAppStarted(false);
      setCurrentVideoId(null);
      setPromoLoopCount(0);

      if (playlistId) {
        supabase
          .from('current_playing')
          .upsert(
            { playlist_id: playlistId, video_id: null, title: 'Standby' },
            { onConflict: 'playlist_id' }
          )
          .then();
      }
      speakResponse('จบการเล่นคิวเพลงแล้วครับ');
    }
  }, [tracks, currentVideoId, isAutoDJ, triggerAutoDJ, playlistId, fetchAllData, speakResponse]);

  // --- [SEARCH] ---
  const handleSearch = async (val: string) => {
    setQuery(val);
    if (!val) {
      setResults([]);
      return;
    }

    setIsListening(true);
    try {
      const { data: stockData, error: dbError } = await supabase
        .from('master_songs')
        .select('*')
        .ilike('title', `%${val}%`)
        .limit(15);

      if (dbError) console.error('Database Error:', dbError);

      const filteredStock = stockData ? stockData.filter((s) => isValidMode(s.title)) : [];

      if (filteredStock.length > 0) {
        setResults(filteredStock.map((s) => ({ ...s, source: 'stock' })));
        setIsListening(false);
        return;
      }

      const searchSuffix = isKaraokeMode ? ' คาราโอเกะ' : '';
      const res = await fetch(
        `/api/youtube?type=search&q=${encodeURIComponent(val + searchSuffix)}&maxResults=10`
      );
      if (!res.ok) return;

      const ytData = await res.json();
      const ytResults =
        ytData.items?.map((i: any) => ({
          video_id: i.id.videoId,
          title: i.snippet.title,
          thumbnail_url: i.snippet.thumbnails.default.url,
          source: 'youtube',
        })) || [];
      setResults(ytResults);
    } catch (err) {
      console.error('Search System Failed:', err);
    } finally {
      setIsListening(false);
    }
  };

  useEffect(() => {
    if (query) handleSearch(query);
  }, [isKaraokeMode, isListeningMode]);

  // --- [VOICE SEARCH] ---
  const recognitionRef = useRef<any>(null);

  const createThaiRecognition = () => {
    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost'
    ) {
      alert('การสั่งงานด้วยเสียงบนมือถือต้องเปิดผ่าน HTTPS (เช่น https://niivaa.com) ครับ');
      return null;
    }
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('เบราว์เซอร์นี้ไม่รองรับการสั่งงานด้วยเสียง (แนะนำ Chrome หรือ Safari ครับ)');
      return null;
    }
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'th-TH';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;
    return recognition;
  };

  const startSpeechRecognition = () => {
    const recognition = createThaiRecognition();
    if (!recognition) return;
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      setIsListening(false);
      if (transcript) handleSearch(transcript);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const processSmartCommand = async (transcript: string) => {
    const command = transcript.trim().toLowerCase();
    if (!command) return;

    let action: 'search' | 'queue' | 'play' = 'search';
    let songName = command;

    const queueWords = /(ขอเพลง|เอาเพลง|จองเพลง|เพลง|เข้าคิว|ต่อคิว|คิว)/;
    const playWords = /(ร้องเลย|เปิดเลย|จัดมา|เล่นเลย|เล่นเดี๋ยวนี้|เปิดโลด|ย่าว|จ้วด)/;

    if (queueWords.test(command)) {
      action = 'queue';
      songName = command.replace(queueWords, '').trim();
    } else if (playWords.test(command)) {
      action = 'play';
      songName = command.replace(playWords, '').trim();
    }

    if (!songName) {
      speakResponse('กรุณาระบุชื่อเพลงด้วยครับ');
      return;
    }

    if (action === 'search') {
      await handleSearch(songName);
      return;
    }

    setQuery(songName);

    let targetSong = allMasterSongs.find(
      (s) => (s.title || '').toLowerCase().includes(songName) && isValidMode(s.title)
    );

    if (!targetSong) {
      speakResponse(`กำลังค้นหา ${songName} จากยูทูปให้ครับ`);
      const searchSuffix = isKaraokeMode ? ' คาราโอเกะ' : '';
      try {
        const res = await fetch(
          `/api/youtube?type=search&q=${encodeURIComponent(songName + searchSuffix)}&maxResults=1`
        );
        const data = await res.json();
        if (data.items?.length) {
          const item = data.items[0];
          targetSong = {
            video_id: item.id.videoId,
            title: item.snippet.title,
            thumbnail_url: item.snippet.thumbnails.default.url,
          };
          await supabase.from('master_songs').upsert(targetSong, { onConflict: 'video_id' });
        }
      } catch (err) {
        console.error('YouTube Smart Search Error:', err);
      }
    }

    if (targetSong) {
      const nextOrderIndex = tracks.length;
      if (action === 'queue') {
        const { data } = await supabase
          .from('tracks')
          .insert({
            playlist_id: playlistId,
            video_id: targetSong.video_id,
            order_index: nextOrderIndex,
          })
          .select();
        if (data) {
          speakResponse(`เพิ่มเพลง ${targetSong.title} ลงคิวเรียบร้อยครับ`);
          fetchAllData();
        }
      } else {
        await supabase.from('tracks').insert({
          playlist_id: playlistId,
          video_id: targetSong.video_id,
          order_index: nextOrderIndex,
        });
        startApp(targetSong.video_id, true);
        await updateCurrentPlayingRoom(targetSong.video_id, targetSong.title);
        speakResponse(`จัดไปครับ เล่นเพลง ${targetSong.title} เลย`);
        fetchAllData();
      }
      setResults([]);
      setSelectedResults([]);
      setQuery('');
    } else {
      speakResponse(`หาเพลง ${songName} ไม่เจอครับ ลองเปลี่ยนชื่อเพลงดูนะ`);
    }
  };

  const startSmartVoiceSearch = () => {
    const recognition = createThaiRecognition();
    if (!recognition) return;
    recognition.onstart = () => setIsSmartListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      setIsSmartListening(false);
      if (transcript) processSmartCommand(transcript);
    };
    recognition.onerror = () => setIsSmartListening(false);
    recognition.onend = () => setIsSmartListening(false);
    recognition.start();
  };

  const startInstantVoiceSearch = () => {
    const recognition = createThaiRecognition();
    if (!recognition) return;
    recognition.onstart = () => setIsInstantListening(true);
    recognition.onresult = (event: any) => {
      const voiceText = event.results?.[0]?.[0]?.transcript?.trim();
      setIsInstantListening(false);
      if (voiceText) processSmartCommand(`${voiceText} เล่นเลย`);
    };
    recognition.onerror = () => setIsInstantListening(false);
    recognition.onend = () => setIsInstantListening(false);
    recognition.start();
  };

  // --- [TRACK SETTINGS, REORDER, BULK ADD] ---
  const updateTrackSettings = async (id: string, updates: any, videoId?: string) => {
    if (!id) return;
    try {
      const { data: updatedRows, error: trackError } = await supabase
        .from('tracks')
        .update(updates)
        .eq('id', id)
        .select('id');

      if (trackError) throw trackError;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้ หรือไม่พบข้อมูลในฐานข้อมูล');
      }

      if (updates.category !== undefined && videoId) {
        await supabase
          .from('master_songs')
          .update({ category: updates.category })
          .eq('video_id', videoId);
      }

      setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
      setEditingTrack((prev: any) => (prev && prev.id === id ? { ...prev, ...updates } : prev));
    } catch (err: any) {
      console.error('Update track error:', err.message);
      alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองอีกครั้งครับ');
    }
  };

  const handleReorder = async (oldIndex: number, newIndex: number) => {
    if (oldIndex === newIndex) return;
    const newTracks = [...tracks];
    const [movedItem] = newTracks.splice(oldIndex, 1);
    newTracks.splice(newIndex, 0, movedItem);
    setTracks(newTracks);

    const updates = newTracks.map((t, i) => ({
      id: t.id,
      playlist_id: t.playlist_id,
      video_id: t.video_id,
      order_index: i,
    }));

    try {
      const { error } = await supabase.from('tracks').upsert(updates);
      if (error) console.error('Reorder Error:', error);
    } catch (err) {
      console.error('System Error during reorder:', err);
    }
  };

  const handleToggleSelectResult = (song: any) => {
    const exists = selectedResults.some((r) => r.video_id === song.video_id);
    if (exists) {
      setSelectedResults(selectedResults.filter((r) => r.video_id !== song.video_id));
    } else {
      setSelectedResults([...selectedResults, song]);
    }
  };

  const handleBulkAction = async (playNow: boolean) => {
    if (selectedResults.length === 0 || !playlistId) return;
    try {
      const masters = selectedResults.map((s) => ({
        video_id: s.video_id,
        title: s.title,
        thumbnail_url: s.thumbnail_url,
      }));
      const { error: upsertError } = await supabase
        .from('master_songs')
        .upsert(masters, { onConflict: 'video_id' });
      if (upsertError) throw upsertError;

      const trackEntries = selectedResults.map((s) => ({
        playlist_id: playlistId,
        video_id: s.video_id,
      }));
      const { data: inserted, error: insertError } = await supabase
        .from('tracks')
        .insert(trackEntries)
        .select();
      if (insertError) throw insertError;

      if (playNow && inserted && inserted.length > 0) {
        startApp(inserted[0].video_id, true);
        speakResponse(`จัดไปครับ เริ่มเล่นเพลง ${selectedResults[0].title}`);
      } else {
        speakResponse(`เพิ่มเพลง ${selectedResults.length} รายการลงคิวแล้วครับ`);
      }

      setSelectedResults([]);
      setResults([]);
      setQuery('');
      fetchAllData();
    } catch (err) {
      console.error('Bulk Action Failed:', err);
      alert('ไม่สามารถเพิ่มเพลงได้ กรุณาตรวจสอบการเชื่อมต่อ Database');
    }
  };

  // --- [YOUTUBE PLAYER & TIME SENSORS] ---
  useEffect(() => {
    if (isTransitioning) return;
    const vidToPlay = currentVideoId;
    if (!vidToPlay || !(window as any).YT) return;

    if (!playerRef.current) {
      playerRef.current = new (window as any).YT.Player('main-player', {
        videoId: vidToPlay,
        playerVars: {
          autoplay: 1,
          rel: 0,
          controls: 1,
          modestbranding: 1,
          mute: isMutedRef.current ? 1 : 0,
        },
        events: {
          onStateChange: (e: any) => {
            if (e.data === 0) playNextSong();
            if (e.data === 1) {
              if (isMutedRef.current) e.target.mute();
              else {
                e.target.unMute();
                e.target.setVolume(100);
              }
            }
          },
          onReady: (e: any) => {
            if (isMutedRef.current) e.target.mute();
            else {
              e.target.unMute();
              e.target.setVolume(100);
            }
          },
        },
      });
    } else if (playerRef.current.loadVideoById) {
      playerRef.current.loadVideoById({
        videoId: vidToPlay,
        startSeconds: tracks.find((t) => t.video_id === vidToPlay)?.start_time || 0,
      });
      if (isMutedRef.current) playerRef.current.mute();
      else {
        playerRef.current.unMute();
        playerRef.current.setVolume(100);
      }
    }
  }, [currentVideoId, promoId, isTransitioning]);

  useEffect(() => {
    currentRepeatRef.current = 1;
    isTransitioningRef.current = false;
    marqueeTriggerRef.current = false;
    setCurrentRepeatRound(1);
  }, [currentVideoId]);

  useEffect(() => {
    const track =
      tracks.find((t) => t.video_id === currentVideoId && !t.is_played) ||
      tracks.find((t) => t.video_id === currentVideoId);
    const targetRepeat = Math.max(1, Number(track?.repeat_count) || 1);
    setRemainingRepeats(Math.max(0, targetRepeat - currentRepeatRef.current));
  }, [currentVideoId, tracks]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!playerRef.current?.getCurrentTime) return;
      const time = playerRef.current.getCurrentTime();
      const duration = playerRef.current.getDuration();

      const track =
        tracks.find((t) => t.video_id === currentVideoId && !t.is_played) ||
        tracks.find((t) => t.video_id === currentVideoId);
      if (!track || duration === 0) return;

      const startTime = Number(track.start_time) || 0;
      const skipStart = Number(track.skip_start) || 0;
      const skipEnd = Number(track.skip_end) || 0;
      const endTime = Number(track.end_time) > 0 ? Number(track.end_time) : duration;
      const targetRepeat = Math.max(1, Number(track.repeat_count) || 1);

      setShowNextQueue(endTime - time <= 20 && isAppStarted);

      if (time >= endTime - 30 && time < endTime - 1 && isAppStarted) {
        if (!marqueeTriggerRef.current) {
          marqueeTriggerRef.current = true;
          setIsQueueMarquee(true);
          if (marqueeTimeoutRef.current) clearTimeout(marqueeTimeoutRef.current);
          marqueeTimeoutRef.current = setTimeout(() => setIsQueueMarquee(false), 40000);
        }
      }

      if (skipStart > 0 && skipEnd > skipStart && time >= skipStart && time < skipEnd) {
        playerRef.current.seekTo(skipEnd, true);
        return;
      }

      if (time >= endTime - 0.5 && isAppStarted && !isTransitioningRef.current) {
        isTransitioningRef.current = true;
        if (currentRepeatRef.current < targetRepeat) {
          currentRepeatRef.current += 1;
          setCurrentRepeatRound(currentRepeatRef.current);
          setRemainingRepeats(Math.max(0, targetRepeat - currentRepeatRef.current));
          marqueeTriggerRef.current = false;
          playerRef.current.seekTo(startTime, true);
          playerRef.current.playVideo?.();
          setTimeout(() => {
            isTransitioningRef.current = false;
          }, 1500);
        } else {
          playNextSong();
          setTimeout(() => {
            isTransitioningRef.current = false;
          }, 2000);
        }
      }
    }, 500);

    return () => clearInterval(interval);
  }, [currentVideoId, tracks, isAppStarted, playNextSong]);

  // คีย์ลัดชุดเดียว (กันยิงเบิ้ล + ไม่รบกวนตอนพิมพ์ในช่อง input)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuery('');
        setResults([]);
        setSelectedResults([]);
        setEditingTrack(null);
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Home') {
        e.preventDefault();
        playerRef.current?.seekTo(
          tracks.find((t) => t.video_id === currentVideoId)?.start_time || 0
        );
      }
      if (e.key === 'End') {
        e.preventDefault();
        playNextSong();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tracks, currentVideoId, playNextSong]);

  // ซิงค์เพลงไปหน้า Lyrics
  useEffect(() => {
    const syncLyricsSignal = async () => {
      if (!currentVideoId || !playlistId) return;
      const currentTrack = tracks.find((t) => t.video_id === currentVideoId);
      await supabase.from('current_playing').upsert(
        {
          playlist_id: playlistId,
          video_id: currentVideoId,
          title: currentTrack?.master_songs?.title || 'Unknown Title',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'playlist_id' }
      );
    };
    syncLyricsSignal();
  }, [currentVideoId, playlistId]);

  const togglePiP = async () => {
    try {
      const iframe = document.querySelector('iframe');
      if (!iframe) {
        alert('ไม่พบตัวเล่นวิดีโอในหน้าจอขณะนี้ครับ');
        return;
      }
      if ('documentPictureInPicture' in window) {
        const pipWindow = await (window as any).documentPictureInPicture.requestWindow({
          width: 320,
          height: 180,
        });
        pipWindow.document.body.appendChild(iframe);
      } else {
        alert('เบราว์เซอร์นี้รองรับหน้าต่างลอยผ่านปุ่มย่อจอ YouTube หรือ Chrome/Safari เวอร์ชันล่าสุดครับ');
      }
    } catch (error) {
      console.error('PiP Error:', error);
    }
  };

  const extractYouTubeVideoId = (url: string) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return match && match[2].length === 11 ? match[2] : null;
  };

  const handleManualImport = async () => {
    const videoId = extractYouTubeVideoId(manualUrl);
    if (!videoId) {
      alert('กรุณากรอกลิงก์ YouTube ให้ถูกต้องครับ');
      return;
    }
    try {
      const oEmbedRes = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
      );
      const oEmbedData = oEmbedRes.ok
        ? await oEmbedRes.json()
        : {
          title: `YouTube Video (${videoId})`,
          thumbnail_url: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
        };

      await supabase.from('master_songs').upsert(
        {
          video_id: videoId,
          title: oEmbedData.title,
          thumbnail_url: oEmbedData.thumbnail_url,
        },
        { onConflict: 'video_id' }
      );

      const { error: trackError } = await supabase.from('tracks').insert({
        playlist_id: playlistId,
        video_id: videoId,
        singer_name: singerName.trim() || 'ทั่วไป',
      });

      if (trackError) {
        alert('ไม่สามารถเพิ่มเพลงลงคิวได้ กรุณาลองใหม่อีกครั้ง');
        return;
      }

      alert('นำเข้าเพลงสู่คิวเรียบร้อย!');
      setManualUrl('');
      setSingerName('');
      fetchAllData();
    } catch {
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อดึงข้อมูลเพลง');
    }
  };

  // --- [คำนวณข้อความ Marquee] ---
  let displayMarqueeText = announcement;
  let isMarqueeAmber = false;
  let isMarqueeGuest = false;

  if (activeGuestMsg) {
    const rawSender = String(activeGuestMsg.sender_name || '').trim();
    const senderLabel = rawSender ? `คุณ${rawSender.replace(/^คุณ/, '')}` : 'แขกร่วมงาน';
    displayMarqueeText = `💬 ข้อความจาก ${senderLabel} : "${activeGuestMsg.message}" 🎉`;
    isMarqueeGuest = true;
  } else if (isQueueMarquee) {
    const currentIndex = tracks.findIndex((t) => t.video_id === currentVideoId);
    if (currentIndex !== -1 && currentIndex < tracks.length - 1) {
      const nextTracks = tracks.slice(currentIndex + 1, currentIndex + 4);
      const queueString = nextTracks
        .map((t, idx) => {
          const singer = t.singer_name || 'ไม่ระบุผู้จอง';
          return `คิว ${idx + 1} ${singer} : ${t.master_songs?.title}`;
        })
        .join('   >   ');
      displayMarqueeText = `✨ 3 คิวถัดไป ✨   ${queueString}`;
      isMarqueeAmber = true;
    } else {
      displayMarqueeText = `✨ ขณะนี้เป็นคิวสุดท้ายแล้วครับ ✨   ${announcement}`;
      isMarqueeAmber = true;
    }
  }

  const hasSearchPanelData = results.length > 0 || selectedResults.length > 0;
  const showDesktopRightSearch =
    !isMobileOrTablet && searchDisplayMode === 'right-overlay' && hasSearchPanelData;
  const showDesktopBottomStrip =
    !isMobileOrTablet && searchDisplayMode === 'bottom-strip' && hasSearchPanelData;
  const showDesktopBelowSearch =
    !isMobileOrTablet && searchDisplayMode === 'below-search' && hasSearchPanelData;
  const showDesktopFloatingSearch =
    !isMobileOrTablet && searchDisplayMode === 'floating' && hasSearchPanelData;

  return (
    <main className="flex min-h-screen lg:h-screen lg:overflow-hidden bg-[var(--user-bg)] font-prompt">
      <style>{`
        :root {
          --user-bg: ${theme.bg};
          --user-border: ${theme.border};
          --user-neon: ${theme.text};
          --user-glow: 0 0 ${theme.glow}px ${theme.text};
          --user-pulse-speed: ${theme.pulse}s;
        }
        @media (min-width: 1024px) {
          .niivaa-queue-aside {
            width: var(--aside-w, 35%) !important;
            max-width: var(--aside-w, 35%) !important;
            flex: 0 0 var(--aside-w, 35%) !important;
          }
        }
        .premium-pulse {
          animation: premium-pulse-anim var(--user-pulse-speed) cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
        @keyframes premium-pulse-anim {
          0%, 100% { opacity: 1; filter: drop-shadow(0 0 ${theme.glow}px ${theme.text}); }
          50% { opacity: .5; filter: drop-shadow(0 0 ${theme.glow / 3}px ${theme.text}); }
        }
        @keyframes marquee { 0% { transform: translateX(100vw); } 100% { transform: translateX(-100%); } }
        @keyframes marquee-once { 0% { transform: translateX(100vw); } 100% { transform: translateX(-100%); } }
        .animate-marquee { animation: marquee 25s linear infinite; }
        .animate-marquee-once { animation: marquee-once 25s linear forwards; }

        .custom-scrollbar {
          scrollbar-width: auto;
          scrollbar-color: #06b6d4 #061326;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 10px;
          height: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #061326;
          border-radius: 10px;
          border-left: 1px solid rgba(34, 211, 238, 0.15);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #22d3ee 0%, #0284c7 100%);
          border-radius: 10px;
          border: 2px solid #061326;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, #67e8f9 0%, #38bdf8 100%);
        }
          @keyframes sample-glow-cyan {
          0%, 100% {
            box-shadow: 0 0 8px rgba(34, 211, 238, 0.45), 0 0 18px rgba(6, 182, 212, 0.35);
            border-color: #22d3ee;
          }
          50% {
            box-shadow: 0 0 16px rgba(103, 232, 249, 0.95), 0 0 30px rgba(34, 211, 238, 0.65);
            border-color: #a5f3fc;
          }
        }
        @keyframes sample-glow-amber {
          0%, 100% {
            box-shadow: 0 0 8px rgba(251, 191, 36, 0.5), 0 0 18px rgba(245, 158, 11, 0.35);
            border-color: #fbbf24;
          }
          50% {
            box-shadow: 0 0 18px rgba(253, 224, 71, 1), 0 0 32px rgba(251, 191, 36, 0.75);
            border-color: #fef08a;
          }
        }
        .animate-sample-glow-cyan {
          animation: sample-glow-cyan 1.6s ease-in-out infinite;
        }
        .animate-sample-glow-amber {
          animation: sample-glow-amber 1.6s ease-in-out infinite;
          animation-delay: 0.8s;
        }
      `}</style>

      {/* แผ่นใสกัน YouTube iframe ดูดเมาส์ระหว่างลากปรับสัดส่วนหน้าจอ */}
      {isResizingAside && (
        <div className="fixed inset-0 z-[9999] cursor-col-resize select-none bg-transparent" />
      )}

      <div className="flex-1 bg-[#000a12] text-white flex flex-col lg:overflow-hidden relative min-w-0">
        {/* 1. MARQUEE SECTION */}
        {(showAnnouncement || activeGuestMsg) && displayMarqueeText && (
          <div
            className={`z-[10002] transition-all duration-500 ${isFullscreen
                ? 'fixed left-0 right-0 top-4 bg-black/50 backdrop-blur-sm py-2'
                : 'relative shrink-0 bg-black/40 border-b border-white/5 py-1'
              }`}
          >
            <div className="overflow-hidden flex items-center">
              <div
                key={
                  activeGuestMsg
                    ? `guest-${activeGuestMsg.id}`
                    : isMarqueeAmber
                      ? 'queue-marquee'
                      : 'normal-marquee'
                }
                className={`whitespace-nowrap flex gap-10 ${isLooping && !isMarqueeGuest ? 'animate-marquee' : 'animate-marquee-once'
                  }`}
                style={{
                  animationDuration: isMarqueeGuest ? '18s' : isMarqueeAmber ? '50s' : '15s',
                }}
              >
                <span
                  className={`${isMarqueeGuest
                      ? 'text-emerald-300'
                      : isMarqueeAmber
                        ? 'text-yellow-100'
                        : 'text-cyan-400'
                    } font-bold uppercase tracking-widest flex items-center gap-4 text-base lg:text-lg`}
                >
                  <Music size={18} /> {displayMarqueeText}
                </span>

                {isLooping && !isMarqueeGuest && (
                  <span
                    className={`${isMarqueeAmber ? 'text-yellow-100' : 'text-cyan-400'
                      } font-bold uppercase tracking-widest flex items-center gap-4 text-base lg:text-lg`}
                  >
                    <Music size={18} /> {displayMarqueeText}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. MAIN SPLIT LAYOUT (ซ้าย: วิดีโอ + ค้นหา | เส้นลากปรับสัดส่วน | ขวา: คิวเพลงชิดขอบขวา) */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row w-full overflow-x-hidden lg:overflow-hidden">
          {/* --- [LEFT SIDE: VIDEO & SEARCH] --- */}
          <section
            className={`flex flex-col gap-2.5 transition-all duration-200 ${isFullscreen
                ? 'flex-1 h-screen w-full fixed inset-0 z-[9999] bg-black'
                : 'w-full lg:flex-1 min-w-0 p-2 lg:p-3 lg:pr-1.5 lg:h-full lg:overflow-hidden'
              }`}
          >
            {/* VIDEO CONTAINER (บนจอคอมยืดเต็มอัตโนมัติ และย่อหลบเมื่อเปิดผลค้นหาด้านล่าง) */}
            <div
              className={`relative bg-black overflow-hidden transition-all duration-300 ${isFullscreen
                  ? 'h-screen w-screen'
                  : 'h-[35vh] sm:h-[44vh] lg:h-auto lg:flex-1 lg:min-h-[220px] rounded-2xl lg:rounded-[1.75rem] border-2 border-[var(--user-border)] shadow-[var(--user-glow)] w-full'
                }`}
            >
              <div
                id="main-player"
                className={`w-full h-full ${currentVideoId ? 'block' : 'hidden'}`}
              />

              {!currentVideoId && (
                <video
                  ref={videoPlayerRef}
                  src={promoId || PROMO_VIDEOS[0]}
                  autoPlay
                  playsInline
                  muted={isMutedRef.current || promoLoopCount >= 1}
                  controls={false}
                  onEnded={() => {
                    setPromoLoopCount((prev) => prev + 1);
                    videoPlayerRef.current?.play();
                    if (isAutoDJ) triggerAutoDJ();
                  }}
                  className="w-full h-full object-cover absolute inset-0"
                />
              )}

              {/* Popup Next Tracks */}
              {showNextQueue && isAppStarted && tracks.length > 0 && (
                <div className="absolute top-12 left-1/2 -translate-x-1/2 z-[85] w-auto max-w-[85%] animate-in fade-in zoom-in slide-in-from-top-4 duration-500">
                  <div className="bg-blue-900/80 backdrop-blur-xl border border-blue-400/30 px-5 py-2 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex items-center gap-5 text-white">
                    <span className="text-[11px] font-black italic text-cyan-400 uppercase tracking-widest shrink-0 border-r border-white/10 pr-4">
                      NEXT TRACKS
                    </span>
                    <div className="flex gap-5 overflow-hidden">
                      {tracks
                        .slice(
                          tracks.findIndex((t) => t.video_id === currentVideoId) + 1,
                          tracks.findIndex((t) => t.video_id === currentVideoId) + 3
                        )
                        .map((t, idx) => (
                          <div key={t.id} className="flex items-center gap-2.5 whitespace-nowrap">
                            <span className="text-[10px] font-black bg-white/10 w-6 h-6 flex items-center justify-center rounded-full shrink-0">
                              {idx + 1}
                            </span>
                            <div className="flex flex-col justify-center">
                              {t.singer_name && (
                                <span className="text-[9px] text-amber-400 font-semibold mb-0.5">
                                  ผู้จองคิวขับร้อง : {t.singer_name}
                                </span>
                              )}
                              <span
                                className={`text-xs font-bold ${idx === 0 ? 'text-white' : 'text-white/50'
                                  }`}
                              >
                                {t.master_songs?.title}
                              </span>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="absolute bottom-5 right-5 p-3.5 bg-white/10 hover:bg-white/20 rounded-2xl z-[100] backdrop-blur-md border border-white/10"
              >
                {isFullscreen ? (
                  <Minimize size={22} className="text-[var(--user-neon)]" />
                ) : (
                  <Maximize size={22} />
                )}
              </button>
            </div>

            {/* [SEARCH & MODE SECTION] */}
            {!isFullscreen && (
              <div className="bg-[#001a33]/40 p-3 lg:px-2.5 lg:py-2 rounded-2xl border border-white/5 shadow-2xl shrink-0">
                <div className="flex flex-col gap-2.5 lg:gap-2">
                  {/* แถวหลัก: จอคอม 1 แถวสูง 40px | มือถือ & แท็บเล็ต แสดงกล่องค้นหาเต็มความกว้าง */}
                  <div id="playlist-search-bar" className="flex items-center gap-1.5 w-full">
                    {/* กลุ่มปุ่มโหมด (เฉพาะจอคอมที่ไม่ใช่แท็บเล็ต) */}
                    {!isMobileOrTablet && (
                      <>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAutoDJ(!isAutoDJ);
                              speakResponse(
                                isAutoDJ
                                  ? 'ปิดระบบออโต้ดีเจ'
                                  : 'เปิดระบบออโต้ดีเจ เตรียมสนุกต่อเนื่องครับ'
                              );
                            }}
                            className={`w-[42px] h-10 flex flex-col items-center justify-center rounded-xl border-2 transition-all shrink-0 ${isAutoDJ
                                ? 'border-amber-500 text-amber-400 shadow-[0_0_12px_#f59e0b]'
                                : 'border-white/10 text-white/30 hover:border-white/25 hover:text-white/60'
                              }`}
                            title={isAutoDJ ? 'ปิดระบบ Auto DJ' : 'เปิดระบบ Auto DJ'}
                          >
                            <Zap size={15} className="mb-0.5" />
                            <span className="text-[6.5px] font-black uppercase leading-none">
                              Auto DJ
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsDjVoiceOn(!isDjVoiceOn)}
                            className={`w-10 h-10 rounded-xl transition-all flex items-center justify-center shrink-0 ${isDjVoiceOn
                                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50 hover:bg-cyan-500/30'
                                : 'bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20'
                              }`}
                            title={isDjVoiceOn ? 'ปิดเสียงพูด AI' : 'เปิดเสียงพูด AI'}
                          >
                            {isDjVoiceOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (isKaraokeMode) {
                                setKaraokeMode(false);
                                setListeningMode(true);
                              } else {
                                setKaraokeMode(true);
                                setListeningMode(false);
                              }
                            }}
                            className={`w-10 h-10 flex items-center justify-center rounded-xl border-2 transition-all shrink-0 ${isKaraokeMode
                                ? 'border-purple-500 text-purple-400 shadow-[0_0_12px_#a855f7]'
                                : 'border-blue-500 text-blue-400 shadow-[0_0_12px_#3b82f6]'
                              }`}
                            title={
                              isKaraokeMode
                                ? 'โหมดคาราโอเกะ - คลิกสลับเป็นฟังเพลง'
                                : 'โหมดฟังเพลง - คลิกสลับเป็นร้องเพลง'
                            }
                          >
                            {isKaraokeMode ? (
                              <Mic2 size={18} strokeWidth={2.5} />
                            ) : (
                              <Headphones size={18} strokeWidth={2.5} />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={togglePiP}
                            className="w-10 h-10 flex items-center justify-center rounded-xl border-2 border-fuchsia-500 text-fuchsia-400 bg-fuchsia-950/40 hover:bg-fuchsia-900/60 transition-all shrink-0"
                            title="เปิดโหมดหน้าต่างลอย (Picture-in-Picture)"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="18"
                              height="18"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M8 4.5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V14" />
                              <rect
                                width="10"
                                height="7"
                                x="12"
                                y="3.5"
                                rx="1"
                                fill="currentColor"
                                className="opacity-30"
                              />
                            </svg>
                          </button>

                          {/* ปุ่ม QR Code ปรับความสูง h-10 เสมอกับปุ่มอื่นในแถว */}
                          <button
                            type="button"
                            onClick={() => setIsQrModalOpen(true)}
                            className="h-10 px-2.5 flex items-center justify-center gap-1.5 rounded-xl border-2 border-emerald-400/80 text-emerald-300 bg-emerald-950/30 hover:bg-emerald-900/50 transition-all shrink-0"
                            title="เปิด QR Code ให้มือถือสแกนขอเพลงและส่งข้อความขึ้นจอ"
                          >
                            <QrCode size={18} />
                            <span className="text-[9px] font-black uppercase leading-tight text-left hidden xl:inline">
                              QR
                              <br />
                              ขอเพลง
                            </span>
                          </button>
                        </div>

                        <div className="w-px h-6 bg-white/10 shrink-0" />

                        <button
                          type="button"
                          onClick={() => setIsManualModalOpen(true)}
                          className="flex h-10 px-2.5 bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400 rounded-xl text-cyan-400 transition-all items-center justify-center gap-1 shrink-0 whitespace-nowrap"
                          title="เพิ่มลิงก์ YouTube สำรอง"
                        >
                          <span className="text-[11px] font-bold">
                            <span className="xl:hidden">➕ ลิงก์</span>
                            <span className="hidden xl:inline">➕ เพิ่มลิงก์สำรอง</span>
                          </span>
                        </button>
                        {/* ปุ่มกดสลับตำแหน่งผลค้นหา 4 แบบใน 1 คลิก */}
                        <button
                          type="button"
                          onClick={cycleSearchDisplayMode}
                          className="flex h-10 px-2.5 bg-cyan-500/10 hover:bg-cyan-500/25 border border-cyan-400/40 rounded-xl text-cyan-300 transition-all items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                          title={`${currentSearchModeInfo.title} (คลิกเพื่อสลับโหมดถัดไป)`}
                        >
                          <LayoutGrid size={14} />
                          <span className="text-[11px] font-bold">
                            {currentSearchModeInfo.label}
                          </span>
                        </button>
                      </>
                    )}

                    {/* กล่องพิมพ์ค้นหา */}
                    <div className="flex-1 min-w-0 relative">
                      <Search
                        className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${isListening || isSmartListening || isInstantListening
                            ? 'text-cyan-400 animate-pulse'
                            : 'text-white/40'
                          }`}
                      />
                      <input
                        value={query}
                        onChange={(e) => handleSearch(e.target.value)}
                        placeholder="ค้นหาชื่อเพลง หรือ ศิลปิน..."
                        className={`w-full bg-black/45 rounded-xl outline-none focus:border-cyan-400/60 border border-cyan-500/35 text-white placeholder:text-white/40 font-bold transition-all ${isMobileOrTablet
                            ? 'py-3.5 pl-10 pr-10 text-sm'
                            : 'h-10 py-0 pl-9 pr-8 text-sm'
                          }`}
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuery('');
                            setResults([]);
                            setSelectedResults([]);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-white/40 hover:text-white hover:bg-white/10"
                          title="ล้างคำค้นหา"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>

                    {/* ไมค์ 3 สี (เฉพาะจอคอม) */}
                    {!isMobileOrTablet && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={startSpeechRecognition}
                          className={`w-10 h-10 rounded-xl border-2 transition-all flex items-center justify-center shrink-0 ${isListening
                              ? 'border-red-500 text-white bg-red-500 animate-bounce'
                              : 'border-red-500/70 text-red-400 bg-red-950/20 hover:bg-red-900/50'
                            }`}
                          title="ไมค์ 1: พูดชื่อเพลงเพื่อค้นหา"
                        >
                          <Mic size={17} strokeWidth={2.5} />
                        </button>
                        <button
                          type="button"
                          onClick={startSmartVoiceSearch}
                          className={`w-10 h-10 rounded-xl border-2 transition-all flex items-center justify-center shrink-0 ${isSmartListening
                              ? 'border-orange-500 text-white bg-orange-500 scale-105'
                              : 'border-orange-500/70 text-orange-400 bg-orange-950/20 hover:bg-orange-900/50'
                            }`}
                          title="ไมค์ 2: พูดสั่งเข้าคิว (ขอเพลง...) หรือเล่นเลย"
                        >
                          <Mic size={17} strokeWidth={2.5} />
                        </button>
                        <button
                          type="button"
                          onClick={startInstantVoiceSearch}
                          className={`w-10 h-10 rounded-xl border-2 transition-all flex items-center justify-center shrink-0 ${isInstantListening
                              ? 'border-green-500 text-white bg-green-500 scale-105'
                              : 'border-green-500/70 text-green-400 bg-green-950/20 hover:bg-green-900/50'
                            }`}
                          title="ไมค์ 3: พูดชื่อเพลงแล้วเล่นทันที"
                        >
                          <Mic size={17} strokeWidth={2.5} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 📱 แถบปุ่มเครื่องมือสำหรับมือถือ & แท็บเล็ต */}
                  {isMobileOrTablet && (
                    <div className="flex items-center justify-start gap-2 w-full overflow-x-auto pb-1 custom-scrollbar">
                      <button
                        type="button"
                        onClick={startSpeechRecognition}
                        className={`h-11 min-w-[44px] px-3 rounded-xl border-2 flex items-center justify-center shrink-0 ${isListening
                            ? 'border-red-500 text-white bg-red-500 animate-bounce'
                            : 'border-red-500/70 text-red-400 bg-red-950/20'
                          }`}
                        title="ไมค์ 1: พูดชื่อเพลงเพื่อค้นหา"
                      >
                        <Mic size={19} strokeWidth={2.5} />
                      </button>
                      <button
                        type="button"
                        onClick={startSmartVoiceSearch}
                        className={`h-11 min-w-[44px] px-3 rounded-xl border-2 flex items-center justify-center shrink-0 ${isSmartListening
                            ? 'border-orange-500 text-white bg-orange-500'
                            : 'border-orange-500/70 text-orange-400 bg-orange-950/20'
                          }`}
                        title="ไมค์ 2: สั่งเข้าคิว หรือเล่นเลย"
                      >
                        <Mic size={19} strokeWidth={2.5} />
                      </button>
                      <button
                        type="button"
                        onClick={startInstantVoiceSearch}
                        className={`h-11 min-w-[44px] px-3 rounded-xl border-2 flex items-center justify-center shrink-0 ${isInstantListening
                            ? 'border-green-500 text-white bg-green-500'
                            : 'border-green-500/70 text-green-400 bg-green-950/20'
                          }`}
                        title="ไมค์ 3: พูดชื่อเพลงแล้วเล่นทันที"
                      >
                        <Mic size={19} strokeWidth={2.5} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isKaraokeMode) {
                            setKaraokeMode(false);
                            setListeningMode(true);
                          } else {
                            setKaraokeMode(true);
                            setListeningMode(false);
                          }
                        }}
                        className={`relative h-11 min-w-[44px] px-3 rounded-xl border-2 flex items-center justify-center shrink-0 ${isKaraokeMode
                            ? 'border-cyan-400 text-cyan-300 bg-cyan-950/30'
                            : 'border-blue-500 text-blue-400 bg-blue-950/30'
                          }`}
                      >
                        {isKaraokeMode ? <Mic2 size={19} /> : <Headphones size={19} />}
                        <RefreshCw size={8} className="absolute top-1 right-1 opacity-60" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsQrModalOpen(true)}
                        className="h-11 px-3 rounded-xl border-2 border-emerald-400/70 text-emerald-300 bg-emerald-950/30 flex items-center gap-1 shrink-0"
                      >
                        <QrCode size={18} />
                        <span className="text-[10px] font-black">QR</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsManualModalOpen(true)}
                        className="h-11 px-3 rounded-xl border-2 border-cyan-500/50 text-cyan-400 bg-cyan-950/40 flex items-center shrink-0"
                      >
                        <span className="text-[10px] font-black whitespace-nowrap">➕ เพิ่มลิงก์</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsAutoDJ(!isAutoDJ);
                          speakResponse(
                            isAutoDJ
                              ? 'นีว่าปิดระบบออโต้ดีเจ'
                              : 'นีว่าเปิดระบบออโต้ดีเจ เตรียมสนุกต่อเนื่องครับ'
                          );
                        }}
                        className={`h-11 min-w-[46px] px-2 rounded-xl border-2 flex items-center justify-center shrink-0 ${isAutoDJ
                            ? 'border-amber-500 text-amber-400 bg-amber-950/50'
                            : 'border-amber-500/40 text-amber-400/50 bg-amber-950/20'
                          }`}
                      >
                        <span className="text-[8px] font-black leading-tight text-center">
                          AUTO
                          <br />
                          DJ
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsDjVoiceOn(!isDjVoiceOn)}
                        className={`h-11 min-w-[44px] px-2 rounded-xl flex items-center justify-center shrink-0 ${isDjVoiceOn
                            ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50'
                            : 'bg-red-500/10 text-red-400 border border-red-500/30'
                          }`}
                      >
                        {isDjVoiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
                      </button>

                      <button
                        type="button"
                        onClick={togglePiP}
                        className="h-11 min-w-[44px] px-2 rounded-xl border-2 border-fuchsia-500 text-fuchsia-400 bg-fuchsia-950/40 flex items-center justify-center shrink-0"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                        >
                          <rect width="18" height="14" x="3" y="8" rx="2" ry="2" />
                          <line x1="15" x2="21" y1="2" y2="8" />
                        </svg>
                      </button>
                    </div>
                  )}

                  {/* 🔍 ผลค้นหาใต้ช่องค้นหา (แสดงบนมือถือ/แท็บเล็ตเสมอ + จอคอมเมื่อเลือกโหมด 3: below-search) */}
                  {(isMobileOrTablet || showDesktopBelowSearch) && hasSearchPanelData && (
                    <div className="space-y-2 w-full">
                      {selectedResults.length > 0 && (
                        <div className="flex gap-2 w-full">
                          <button
                            type="button"
                            onClick={() => handleBulkAction(false)}
                            className="flex-1 bg-teal-600 hover:bg-teal-500 py-2.5 rounded-xl font-bold text-xs text-white"
                          >
                            แทรกเข้าคิว ({selectedResults.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBulkAction(true)}
                            className="flex-1 bg-blue-600 hover:bg-blue-500 py-2.5 rounded-xl font-bold text-xs text-white"
                          >
                            แทรกเล่นทันที
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedResults([])}
                            className="bg-red-600 hover:bg-red-500 px-3.5 py-2.5 rounded-xl text-white shrink-0"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      )}

                      {results.length > 0 && (
                        <div className="space-y-1.5 w-full">
                          <div className="flex items-center justify-between px-1">
                            <p className="text-[10px] text-amber-300/90">
                              ✨ แตะเลือกได้หลายเพลงพร้อมกัน ({results.length} รายการ)
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setResults([]);
                                setSelectedResults([]);
                              }}
                              className="text-[10px] text-red-400 font-bold px-2 py-0.5 rounded bg-red-500/15 hover:bg-red-500/25"
                            >
                              ปิดผลค้นหา
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[220px] overflow-y-auto custom-scrollbar p-2 bg-black/40 border border-cyan-500/25 rounded-2xl w-full">
                            {results.map((s) => {
                              const selectedIdx = selectedResults.findIndex(
                                (r) => r.video_id === s.video_id
                              );
                              const isSelected = selectedIdx !== -1;
                              return (
                                <div
                                  key={s.video_id}
                                  onClick={() => handleToggleSelectResult(s)}
                                  className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all cursor-pointer ${isSelected
                                      ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.25)]'
                                      : 'bg-white/5 border-transparent hover:bg-white/10'
                                    }`}
                                >
                                  <div className="relative shrink-0">
                                    <img
                                      src={s.thumbnail_url}
                                      className="w-10 h-10 rounded-lg object-cover"
                                      alt=""
                                    />
                                    <span
                                      className={`absolute -top-1.5 -right-1.5 px-1 rounded text-[8px] font-black ${s.source === 'stock'
                                          ? 'bg-amber-400 text-black'
                                          : 'bg-red-600 text-white'
                                        }`}
                                    >
                                      {s.source === 'stock' ? 'STK' : 'YT'}
                                    </span>
                                  </div>
                                  <div className="flex-1 overflow-hidden text-xs font-bold text-white line-clamp-2 leading-tight">
                                    {s.title}
                                  </div>
                                  {isSelected && (
                                    <div className="flex items-center gap-1 shrink-0 bg-cyan-400 text-black font-black text-[10px] px-2 py-0.5 rounded-full">
                                      <CheckCircle2 size={12} />
                                      <span>{selectedIdx + 1}</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 🎬 ทางเลือกแนะนำ (โหมด 2): แถบเลื่อนแนวนอน 1 แถวใต้ช่องค้นหา (ไม่บังวิดีโอ + เห็นคิวขวาพร้อมกัน) */}
                  {showDesktopBottomStrip && (
                    <div className="space-y-1.5 pt-1 border-t border-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-cyan-300 font-bold">
                          🎵 ผลค้นหา ({results.length}) — คลิกเลือกแล้วกดส่งเข้าคิว
                        </span>
                        <div className="flex items-center gap-1.5">
                          {selectedResults.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleBulkAction(false)}
                                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[10px] font-bold"
                              >
                                + เข้าคิว ({selectedResults.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBulkAction(true)}
                                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold"
                              >
                                ▶ เล่นทันที
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setResults([]);
                              setSelectedResults([]);
                            }}
                            className="px-2 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-300 text-[10px] font-bold"
                          >
                            ✕ ปิด
                          </button>
                        </div>
                      </div>

                      <div className="flex items-stretch gap-2 overflow-x-auto custom-scrollbar pb-1.5">
                        {results.map((s) => {
                          const selectedIdx = selectedResults.findIndex(
                            (r) => r.video_id === s.video_id
                          );
                          const isSelected = selectedIdx !== -1;
                          return (
                            <div
                              key={s.video_id}
                              onClick={() => handleToggleSelectResult(s)}
                              className={`w-[220px] shrink-0 flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition-all ${isSelected
                                  ? 'bg-cyan-500/25 border-cyan-400'
                                  : 'bg-black/45 border-white/10 hover:border-cyan-400/50'
                                }`}
                            >
                              <div className="relative shrink-0">
                                <img
                                  src={s.thumbnail_url}
                                  className="w-11 h-11 rounded-lg object-cover"
                                  alt=""
                                />
                                <span
                                  className={`absolute -top-1 -right-1 px-1 rounded text-[8px] font-black ${s.source === 'stock'
                                      ? 'bg-amber-400 text-black'
                                      : 'bg-red-600 text-white'
                                    }`}
                                >
                                  {s.source === 'stock' ? 'STK' : 'YT'}
                                </span>
                              </div>
                              <p className="flex-1 text-[11px] font-bold text-white line-clamp-2 leading-snug">
                                {s.title}
                              </p>
                              {isSelected && (
                                <span className="w-5 h-5 rounded-full bg-cyan-400 text-slate-950 font-black text-[10px] flex items-center justify-center shrink-0">
                                  {selectedIdx + 1}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* ↔️ เส้นแบ่งลากปรับสัดส่วนจอแนวตั้งระหว่าง Video Container กับคอลัมน์คิวเพลงฝั่งขวา */}
          {!isFullscreen && (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizingAside(true);
              }}
              onDoubleClick={() => handleChangeAsideWidth(35)}
              title="คลิกลากซ้าย-ขวา เพื่อปรับสัดส่วนหน้าจอวิดีโอกับคิวเพลง (ดับเบิลคลิกเพื่อรีเซ็ตเป็น 35%)"
              className={`hidden lg:flex items-center justify-center w-2 shrink-0 cursor-col-resize select-none group transition-colors ${isResizingAside ? 'bg-cyan-400/45' : 'bg-white/5 hover:bg-cyan-400/30'
                }`}
            >
              <div
                className={`w-0.5 h-16 rounded-full transition-colors ${isResizingAside ? 'bg-cyan-200' : 'bg-cyan-400/40 group-hover:bg-cyan-300'
                  }`}
              />
            </div>
          )}

          {/* --- [RIGHT SIDE: ASIDE] สัดส่วนปรับได้ (เริ่มต้น 35%) + ส่วนบนเข้มเสมอ + Scrollbar ชิดขวา --- */}
          {!isFullscreen && (
            <aside
              style={
                {
                  backgroundColor: topSectionTheme.swatchBg,
                  color: topSectionTheme.swatchText,
                  '--aside-w': `${asideWidthPercent}%`,
                } as React.CSSProperties
              }
              className={`niivaa-queue-aside w-full min-w-0 shrink-0 min-h-[500px] lg:h-full flex flex-col overflow-hidden border-t lg:border-t-0 lg:border-l relative transition-colors duration-300 rounded-t-3xl lg:rounded-none mt-4 lg:mt-0 ${topSectionTheme.panel}`}
            >
              {/* ป้ายบอก % สดๆ ขณะกำลังลากปรับขนาด */}
              {isResizingAside && (
                <div className="absolute top-3 left-3 z-[80] px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-black text-xs shadow-lg pointer-events-none">
                  คิวเพลงฝั่งขวา: {asideWidthPercent}%
                </div>
              )}

              {/* 1. แถบหัวด้านบน (คงธีมสีเข้ม topSectionTheme) */}
              <div
                style={{
                  backgroundColor: topSectionTheme.swatchHeader,
                  borderColor: topSectionTheme.swatchBorder,
                }}
                className={`px-3 py-2.5 border-b shrink-0 flex items-center justify-between gap-2 ${isCompact ? 'hidden' : 'flex'
                  }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {playlistInfo?.logo_url ? (
                    <img
                      src={playlistInfo.logo_url}
                      alt="Logo"
                      className="w-7 h-7 rounded-lg object-contain shrink-0"
                    />
                  ) : (
                    <div className="text-xs font-black tracking-tighter italic shrink-0 text-transparent bg-clip-text bg-gradient-to-r from-[#CCFFFF] to-[#38bdf8]">
                      NIIVAA
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <h1
                      style={{ color: topSectionTheme.swatchText }}
                      className="font-black tracking-wide italic text-[11px] uppercase truncate"
                    >
                      {playlistInfo?.custom_banner || 'SMARTKARAOKE'}
                    </h1>
                    {playlistInfo?.show_niivaa_badge !== false && (
                      <span
                        className={`text-[7px] px-1.5 py-0.5 rounded border uppercase tracking-widest font-bold w-fit ${topSectionTheme.badge}`}
                      >
                        NiiVaa Academy
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href={`/dj/${playlistId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-xl border text-[10px] font-black flex items-center gap-1 transition-all whitespace-nowrap bg-amber-500/15 hover:bg-amber-500/30 border-amber-500/40 text-amber-300"
                    title="เปิดหน้า DJ เบื้องหลังในแท็บใหม่"
                  >
                    <Disc3 size={14} className="animate-spin [animation-duration:6s]" />
                    <span>DJ</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setShowThemeModal(true)}
                    className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 transition-all whitespace-nowrap ${topSectionTheme.buttonSubtle}`}
                    title="ตั้งค่าธีมสี, สัดส่วนจอ, โหมดค้นหา, ข้อความวิ่ง"
                  >
                    <SlidersHorizontal size={14} />
                    <span>ตั้งค่า</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsManualOpen(true)}
                    className={`p-1.5 rounded-xl border transition-all ${topSectionTheme.buttonSubtle}`}
                    title="คู่มือการใช้งาน"
                  >
                    <Info size={15} />
                  </button>
                </div>
              </div>

              {/* 2. แถบเลือกเพลย์ลิสต์ (คงธีมสีเข้ม topSectionTheme) */}
              <div
                style={{
                  backgroundColor: topSectionTheme.swatchBg,
                  borderColor: topSectionTheme.swatchBorder,
                }}
                className="relative z-40 px-3 pt-2.5 pb-2.5 border-b shrink-0 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    style={{ color: topSectionTheme.swatchTextSecondary }}
                    className="text-[9px] font-black uppercase tracking-widest leading-none"
                  >
                    Select Playlist
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Link href="/smart-media-dashboard">
                      <button
                        type="button"
                        className={`flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg border transition-all whitespace-nowrap ${topSectionTheme.buttonSubtle}`}
                      >
                        <LayoutGrid size={12} strokeWidth={2.5} />
                        <span>ศูนย์กลาง</span>
                      </button>
                    </Link>
                    <Link href="/create-playlist">
                      <button
                        type="button"
                        className={`flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg border transition-all whitespace-nowrap ${topSectionTheme.buttonSubtle}`}
                      >
                        <Plus size={12} strokeWidth={3} />
                        <span>สร้างใหม่</span>
                      </button>
                    </Link>
                  </div>
                </div>

                <PlaylistCombobox
                  playlists={allPlaylists}
                  currentPlaylistId={playlistId}
                  onSelect={(nextId) => router.push(`/playlist/${nextId}`)}
                  theme={topSectionTheme}
                />
              </div>

              {/* 3. พื้นที่คิวเพลง + แผงผลค้นหาทับคอลัมน์ขวา (โหมด 1: right-overlay ไม่บังจอวิดีโอ) */}
              <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* แผงผลค้นหาแบบลอยทับคิวฝั่งขวา (เฉพาะจอคอม โหมด right-overlay) */}
                {showDesktopRightSearch && (
                  <div
                    style={{
                      backgroundColor: activeQueueTheme.swatchBg,
                      color: effectiveQueueTextColor,
                    }}
                    className="absolute inset-0 z-30 flex flex-col overflow-hidden animate-in fade-in duration-150"
                  >
                    <div
                      style={{
                        backgroundColor: activeQueueTheme.swatchHeader,
                        borderColor: activeQueueTheme.swatchBorder,
                      }}
                      className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black truncate">
                          🔍 ผลค้นหา: &ldquo;{query}&rdquo; ({results.length})
                        </p>
                        <p className="text-[10px] opacity-75">คลิกเลือกได้หลายเพลงพร้อมกัน</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setResults([]);
                          setSelectedResults([]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold shrink-0"
                      >
                        ✕ กลับไปคิวเพลง
                      </button>
                    </div>

                    {selectedResults.length > 0 && (
                      <div
                        style={{ borderColor: activeQueueTheme.swatchBorder }}
                        className="p-2 border-b flex gap-1.5 shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => handleBulkAction(false)}
                          className="flex-1 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black"
                        >
                          + เข้าคิว ({selectedResults.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkAction(true)}
                          className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black"
                        >
                          ▶ เล่นทันที
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedResults([])}
                          className="px-2.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white"
                          title="ล้างที่เลือก"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    )}

                    <div className="flex-1 overflow-y-auto custom-scrollbar pl-2 pr-0.5 py-2 space-y-1.5">
                      {results.map((s) => {
                        const selectedIdx = selectedResults.findIndex(
                          (r) => r.video_id === s.video_id
                        );
                        const isSelected = selectedIdx !== -1;
                        return (
                          <div
                            key={s.video_id}
                            onClick={() => handleToggleSelectResult(s)}
                            style={
                              !isSelected
                                ? {
                                  backgroundColor: activeQueueTheme.swatchCard,
                                  borderColor: activeQueueTheme.swatchBorder,
                                }
                                : undefined
                            }
                            className={`flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer transition-all ${isSelected
                                ? activeQueueTheme.cardActive
                                : activeQueueTheme.cardHover
                              }`}
                          >
                            <div className="relative shrink-0">
                              <img
                                src={s.thumbnail_url}
                                className="w-10 h-10 rounded-lg object-cover"
                                alt=""
                              />
                              <span
                                className={`absolute -top-1.5 -right-1.5 px-1 rounded text-[8px] font-black ${s.source === 'stock'
                                    ? 'bg-amber-400 text-black'
                                    : 'bg-red-600 text-white'
                                  }`}
                              >
                                {s.source === 'stock' ? 'STK' : 'YT'}
                              </span>
                            </div>
                            <p
                              style={{ color: effectiveQueueTextColor }}
                              className="flex-1 text-xs font-bold line-clamp-2 leading-snug"
                            >
                              {s.title}
                            </p>
                            {isSelected && (
                              <span className="px-2 py-0.5 rounded-full bg-cyan-500 text-slate-950 font-black text-[10px] shrink-0">
                                #{selectedIdx + 1}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* QUEUE LIST (ใช้ activeQueueTheme + สีฟ้อนต์ที่เลือก + Scrollbar ชิดขวาสุด) */}
                <div
                  style={{
                    backgroundColor: activeQueueTheme.swatchBg,
                    color: effectiveQueueTextColor,
                  }}
                  className="relative z-10 flex-1 overflow-y-auto custom-scrollbar pl-2 pr-0.5 pt-2 pb-20 space-y-1.5 transition-colors duration-300"
                >
                  {tracks.map((track, i) => {
                    const isPlaying = track.video_id === currentVideoId;
                    const displayTitle =
                      track.master_songs?.title || track.title || `YouTube (${track.video_id})`;
                    return (
                      <div
                        key={track.id}
                        draggable
                        style={
                          !isPlaying
                            ? {
                              backgroundColor: activeQueueTheme.swatchCard,
                              borderColor: activeQueueTheme.swatchBorder,
                            }
                            : undefined
                        }
                        onDoubleClick={async () => {
                          startApp(track.video_id, true);
                          await updateCurrentPlayingRoom(
                            track.video_id,
                            track.master_songs?.title
                          );
                        }}
                        onClick={async (e) => {
                          const currentTime = new Date().getTime();
                          const targetElement = e.currentTarget;
                          const lastTap = Number(targetElement.getAttribute('data-last-tap') || 0);
                          const tapLength = currentTime - lastTap;

                          if (tapLength > 0 && tapLength < 500) {
                            startApp(track.video_id, true);
                            await updateCurrentPlayingRoom(
                              track.video_id,
                              track.master_songs?.title
                            );
                            targetElement.setAttribute('data-last-tap', '0');
                          } else {
                            targetElement.setAttribute('data-last-tap', currentTime.toString());
                          }
                        }}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('trackId', track.id);
                          e.dataTransfer.setData('draggedIndex', i.toString());
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleReorder(parseInt(e.dataTransfer.getData('draggedIndex')), i);
                        }}
                        className={`flex items-center gap-2 p-2 rounded-2xl border transition-all duration-200 cursor-pointer min-w-0 ${isPlaying
                            ? isLightQueue
                              ? 'bg-emerald-200 border-emerald-600 shadow-md sticky top-0 z-20 scale-[1.01]'
                              : 'bg-green-900/70 border-green-400 shadow-[0_0_20px_rgba(74,222,128,0.6)] sticky top-0 z-20 scale-[1.01]'
                            : `${activeQueueTheme.cardHover}`
                          }`}
                      >
                        {/* เลขคิว */}
                        <div className="shrink-0 flex items-center justify-center">
                          {isPlaying ? (
                            <div className="w-7 text-center font-black text-[11px]">▶️</div>
                          ) : (
                            <input
                              type="number"
                              min="1"
                              max={tracks.length}
                              defaultValue={i + 1}
                              key={`queue-input-${track.id}-${i}`}
                              title="พิมพ์เลขใหม่แล้วกด Enter เพื่อย้ายคิว"
                              style={{ color: effectiveQueueTextColor }}
                              className={`w-7 sm:w-8 border text-center font-black text-[10px] sm:text-[11px] rounded-md outline-none transition-all py-1 custom-number-input ${activeQueueTheme.badge}`}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') e.currentTarget.blur();
                              }}
                              onBlur={(e) => {
                                const newVal = parseInt(e.target.value, 10);
                                if (!Number.isNaN(newVal) && newVal !== i + 1) {
                                  const newIndex = Math.min(
                                    tracks.length - 1,
                                    Math.max(0, newVal - 1)
                                  );
                                  handleReorder(i, newIndex);
                                } else {
                                  e.target.value = (i + 1).toString();
                                }
                              }}
                            />
                          )}
                        </div>

                        {/* รูปหน้าปก */}
                        <img
                          src={track.master_songs?.thumbnail_url}
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover shrink-0 pointer-events-none"
                          alt=""
                        />

                        {/* ชื่อเพลง + ป้ายประกอบ */}
                        <div className="flex-1 min-w-0 overflow-hidden pointer-events-none">
                          <p
                            style={{
                              color:
                                isPlaying && !isLightQueue
                                  ? '#FFFFFF'
                                  : effectiveQueueTextColor,
                            }}
                            className="text-[11px] sm:text-xs font-bold truncate"
                          >
                            {track.master_songs?.title}
                          </p>

                          <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                            {track.alias_name && (
                              <span
                                className={`text-[8px] px-1.5 py-0.2 rounded uppercase font-black truncate max-w-[80px] ${isLightQueue
                                    ? 'bg-teal-700/15 text-teal-950'
                                    : 'bg-cyan-500/25 text-cyan-300'
                                  }`}
                              >
                                {track.alias_name}
                              </span>
                            )}
                            {track.singer_name && (
                              <span
                                className={`text-[8px] border px-1.5 py-0.5 rounded font-bold truncate max-w-[100px] ${isLightQueue
                                    ? 'bg-amber-900/10 text-amber-950 border-amber-700/35'
                                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                  }`}
                              >
                                🎤 {track.singer_name}
                              </span>
                            )}
                            {track.category && (
                              <span
                                className={`text-[8px] px-1 py-0.5 rounded uppercase font-black ${isLightQueue
                                    ? 'bg-black/10 text-slate-900'
                                    : 'bg-white/10 text-slate-300'
                                  }`}
                              >
                                {track.category}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* SME Status + ปุ่มตั้งค่า + ปุ่มลบ */}
                        <div className="flex items-center gap-0.5 shrink-0 ml-auto">
                          <div className="flex items-center gap-0.5 pointer-events-none">
                            {track.start_time > 0 && (
                              <span className="bg-green-600 text-[7px] px-1 rounded text-white font-black">
                                S
                              </span>
                            )}
                            {track.skip_start > 0 && (
                              <span className="bg-yellow-500 text-black text-[7px] px-1 rounded font-black">
                                M
                              </span>
                            )}
                            {track.end_time > 0 && (
                              <span className="bg-red-600 text-[7px] px-1 rounded text-white font-black">
                                E
                              </span>
                            )}
                            {Number(track.repeat_count) > 1 && (
                              <span className="bg-amber-600 text-[7px] px-1 rounded text-white font-black">
                                x{track.repeat_count}
                              </span>
                            )}
                          </div>
                          {/* 👇 วางปุ่มสามเหลี่ยมเล่นเพลงตรงนี้ (เหนือปุ่มตั้งค่า Settings) */}
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const songTitle =
                                track.master_songs?.title || track.title || '';
                              startApp(track.video_id, true);
                              await updateCurrentPlayingRoom(track.video_id, songTitle);
                            }}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all active:scale-90 shrink-0 ${
                              isPlaying
                                ? 'bg-emerald-500 text-slate-950 shadow-[0_0_10px_rgba(16,185,129,0.6)]'
                                : isLightQueue
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                                : 'bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-300'
                            }`}
                            title={isPlaying ? 'กำลังเล่นเพลงนี้ (แตะเพื่อเริ่มใหม่)' : 'แตะเพื่อเล่นเพลงนี้ทันที'}
                          >
                            <Play size={13} className="fill-current ml-0.5" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTrack(track);
                            }}
                            className={`p-1 rounded-md transition-colors shrink-0 ${isLightQueue
                                ? 'text-slate-700 hover:text-black hover:bg-black/10'
                                : 'text-white/60 hover:text-cyan-300 hover:bg-white/10'
                              }`}
                            title="ตั้งค่า SME, จำนวนรอบ และชื่อเวอร์ชัน"
                          >
                            <Settings size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (
                                window.confirm(
                                  `ต้องการลบ "${track.master_songs?.title || 'เพลงนี้'}" ออกจากคิวใช่หรือไม่?`
                                )
                              ) {
                                handleRemoveTrack(track.id);
                              }
                            }}
                            className={`p-1 rounded-md transition-colors shrink-0 ${isLightQueue
                                ? 'text-red-700 hover:text-red-900 hover:bg-red-500/15'
                                : 'text-red-400/75 hover:text-red-300 hover:bg-red-500/15'
                              }`}
                            title="ลบเพลงนี้ออกจากคิว"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* 🎛️ แผงตั้งค่ารวม */}
        <KaraokeSettingsModal
          isOpen={showThemeModal}
          onClose={() => setShowThemeModal(false)}
          asideWidthPercent={asideWidthPercent}
          onChangeAsideWidth={handleChangeAsideWidth}
          searchDisplayMode={searchDisplayMode}
          onChangeSearchDisplayMode={handleChangeSearchDisplayMode}
          showAnnouncement={showAnnouncement}
          setShowAnnouncement={setShowAnnouncement}
          isLooping={isLooping}
          setIsLooping={setIsLooping}
          queueThemeId={queueThemeId}
          onSelectQueueTheme={handleSelectQueueTheme}
          queueFontColorId={queueFontColorId}
          onSelectQueueFontColor={handleSelectQueueFontColor}
          boardTheme={theme}
          setBoardTheme={setTheme}
          onSaveBoardTheme={async () => {
            await supabase.from('playlists').update({ theme_config: theme }).eq('id', playlistId);
            setShowThemeModal(false);
            alert('บันทึกสีขอบพรีเมียมเรียบร้อยแล้ว!');
          }}
          onResetBoardTheme={async () => {
            const defaultTheme = {
              bg: '#000a12',
              border: '#006666',
              text: '#22d3ee',
              glow: 15,
              pulse: 2,
            };
            if (window.confirm('ต้องการรีเซ็ตสีขอบพรีเมียมกลับค่าเริ่มต้นใช่หรือไม่?')) {
              setTheme(defaultTheme);
              await supabase
                .from('playlists')
                .update({ theme_config: defaultTheme })
                .eq('id', playlistId);
              setShowThemeModal(false);
              alert('รีเซ็ตสีขอบเรียบร้อยแล้ว!');
            }
          }}
        />

        {/* ⚙️ MODAL ตั้งค่า SME (เวอร์ชัน Form Submit ที่สมบูรณ์) */}
        {editingTrack && (
          <div
            className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setEditingTrack(null)}
          >
            <div
              className="bg-[#1a1a1a] border border-white/10 w-full max-w-sm rounded-[2.5rem] p-7 shadow-2xl animate-in zoom-in duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-cyan-400 font-black text-center mb-5 text-sm italic uppercase tracking-wider">
                ⚙️ ตั้งค่า: {editingTrack?.master_songs?.title || 'ไม่ทราบชื่อเพลง'}
              </h3>

              <form
                key={editingTrack.id}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  const finalEndTime = parseInt(formData.get('end_time')?.toString() || '0', 10) || 0;
                  const categoryVal = formData.get('category')?.toString();

                  const updates: any = {
                    alias_name: formData.get('alias_name')?.toString() || '',
                    start_time: parseInt(formData.get('start_time')?.toString() || '0', 10) || 0,
                    end_time: finalEndTime,
                    repeat_count: parseInt(formData.get('repeat_count')?.toString() || '1', 10) || 1,
                    skip_start: parseInt(formData.get('skip_start')?.toString() || '0', 10) || 0,
                    skip_end: parseInt(formData.get('skip_end')?.toString() || '0', 10) || 0,
                  };
                  if (categoryVal !== undefined) updates.category = categoryVal;

                  await updateTrackSettings(editingTrack.id, updates, editingTrack.video_id);
                  setEditingTrack(null);
                }}
                className="space-y-5"
              >
                <div className="bg-cyan-950/30 border border-cyan-900/50 p-3 rounded-xl flex items-center justify-between">
                  <div>
                    <label className="text-[10px] text-cyan-400 block uppercase font-bold tracking-widest">
                      ความยาวคลิปรวม (Total)
                    </label>
                    <p className="text-[9px] text-cyan-600/80">ดึงอัตโนมัติ / แก้ไขได้</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={vidDuration || ''}
                      placeholder="0"
                      onChange={(e) => {
                        setVidDuration(Math.max(0, parseInt(e.target.value, 10) || 0));
                        setCutTail(0);
                      }}
                      className="w-16 bg-black/60 border border-cyan-800 p-2 rounded-lg text-emerald-400 outline-none text-center font-bold"
                    />
                    <span className="text-[10px] text-cyan-500 font-bold">วินาที</span>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] text-cyan-400 block mb-1.5 uppercase font-bold tracking-widest">
                    ชื่อเฉพาะ (ALIAS NAME)
                  </label>
                  <input
                    type="text"
                    name="alias_name"
                    placeholder="เช่น บทนำ, ฝึกร้อง, ตัดท่อนแรก..."
                    defaultValue={editingTrack?.alias_name || ''}
                    className="w-full bg-black/40 border border-white/10 p-3 rounded-xl text-white outline-none focus:border-cyan-500 text-sm"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[10px] text-white/50 block mb-1.5 uppercase font-bold">
                      ตัดเริ่ม (วิฯ)
                    </label>
                    <input
                      type="number"
                      name="start_time"
                      defaultValue={editingTrack?.start_time || 0}
                      className="w-full bg-black/40 border border-white/10 p-2.5 rounded-xl text-white outline-none focus:border-cyan-500 text-center"
                    />
                  </div>

                  <div className="relative">
                    <label className="text-[10px] text-emerald-400 block mb-1.5 uppercase font-bold">
                      ตัดท้ายออก
                    </label>
                    <input
                      type="number"
                      value={cutTail}
                      onChange={(e) => setCutTail(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-emerald-950/20 border border-emerald-500/30 p-2.5 rounded-xl text-emerald-300 outline-none focus:border-emerald-500 text-center"
                    />
                    {vidDuration > 0 && cutTail > 0 && (
                      <p className="text-[9px] text-emerald-400 mt-1 text-center font-bold">
                        จบที่ {Math.max(0, vidDuration - cutTail)} วิฯ
                      </p>
                    )}
                    <input
                      type="hidden"
                      name="end_time"
                      value={
                        cutTail > 0 && vidDuration > 0
                          ? Math.max(0, vidDuration - cutTail)
                          : editingTrack?.end_time || 0
                      }
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-amber-400 block mb-1.5 uppercase font-bold">
                      🔁 เล่นซ้ำ
                    </label>
                    <input
                      type="number"
                      name="repeat_count"
                      min="1"
                      defaultValue={editingTrack?.repeat_count || 1}
                      className="w-full bg-amber-900/20 border border-amber-500/30 p-2.5 rounded-xl text-amber-300 outline-none focus:border-amber-500 text-center font-black"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-white/5">
                  <div className="flex justify-between items-end mb-1.5">
                    <label className="text-[10px] text-yellow-500 uppercase font-bold">
                      ⏭️ ข้ามท่อนกลาง (SKIP)
                    </label>
                    {skipE > 0 && skipS > 0 && skipE > skipS && (
                      <span className="text-[9px] text-yellow-400 font-bold bg-yellow-500/10 px-2 py-0.5 rounded-full">
                        ข้าม {skipE - skipS} วิฯ
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      name="skip_start"
                      placeholder="เริ่ม"
                      type="number"
                      value={skipS}
                      onChange={(e) => setSkipS(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-black/40 border border-white/10 p-2.5 rounded-xl text-white outline-none focus:border-yellow-500/50 text-center"
                    />
                    <div className="flex items-center text-white/30">-</div>
                    <input
                      name="skip_end"
                      placeholder="จบ"
                      type="number"
                      value={skipE}
                      onChange={(e) => setSkipE(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-black/40 border border-white/10 p-2.5 rounded-xl text-white outline-none focus:border-yellow-500/50 text-center"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-white/5">
                  <label className="text-[10px] text-cyan-400 block mb-1.5 uppercase font-bold">
                    🏷️ หมวดหมู่ (CATEGORY)
                  </label>
                  <input
                    type="text"
                    name="category"
                    list="category-options"
                    placeholder="เลือกหรือพิมพ์หมวดหมู่..."
                    defaultValue={
                      editingTrack?.category || editingTrack?.master_songs?.category || ''
                    }
                    className="w-full bg-black/40 border border-white/10 p-2.5 rounded-xl text-white outline-none focus:border-cyan-500 text-sm"
                  />
                  <datalist id="category-options">
                    <option value="ลูกทุ่ง" />
                    <option value="ลูกทุ่งเพลงคู่" />
                    <option value="ลูกทุ่งเพลงแหล่" />
                    <option value="ลูกทุ่งอีสาน" />
                    <option value="หมอลำ" />
                    <option value="กันตรึม" />
                    <option value="เพื่อชีวิต" />
                    <option value="เพื่อชีวิตเพลงคู่" />
                    <option value="สตริง" />
                    <option value="พื้นเมือง" />
                    <option value="ไทยสากล" />
                    <option value="สากล" />
                    <option value="จีน" />
                    <option value="บทสวด" />
                    <option value="งานช่าง" />
                    <option value="บทเรียน" />
                  </datalist>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 bg-cyan-500 text-slate-950 font-black rounded-2xl hover:bg-cyan-400 transition-colors uppercase text-xs tracking-widest shadow-lg"
                >
                  บันทึกและปิดหน้าต่าง
                </button>
              </form>
            </div>
          </div>
        )}

        {/* --- MANUAL IMPORT MODAL --- */}
        {isManualModalOpen && (
          <div
            className="fixed inset-0 z-[10005] bg-black/40 backdrop-blur-sm flex items-end justify-center p-2 sm:p-4"
            onClick={() => setIsManualModalOpen(false)}
          >
            <div
              className="bg-[#121212]/95 backdrop-blur-xl border border-cyan-500/40 w-full max-w-lg rounded-t-[2.5rem] rounded-b-2xl p-6 shadow-2xl space-y-4 mb-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center border-b border-white/10 pb-3">
                <h3 className="text-cyan-400 font-black text-xs uppercase tracking-wider">
                  📥 นำเข้าลิงก์ YouTube สำรอง
                </h3>
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="text-gray-400 hover:text-white text-sm font-bold px-2 py-1"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[10px] text-cyan-400 font-bold block mb-1">
                    YouTube URL
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น https://youtu.be/xxxx"
                    value={manualUrl}
                    onChange={(e) => setManualUrl(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 p-3 rounded-xl text-white text-xs outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-cyan-400 font-bold block mb-1">
                    ชื่อผู้จอง / ผู้ขับร้อง
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น ทีม A, คุณสมชาย"
                    value={singerName}
                    onChange={(e) => setSingerName(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 p-3 rounded-xl text-white text-xs outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    await handleManualImport();
                    setIsManualModalOpen(false);
                  }}
                  className="flex-1 py-3.5 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs uppercase tracking-wider rounded-xl transition-all"
                >
                  ยืนยันนำเข้าคิวเพลง
                </button>
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="px-4 py-3.5 bg-white/5 hover:bg-white/10 text-gray-300 font-bold text-xs rounded-xl border border-white/10"
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Drawer คู่มือ & QR Code */}
        <ManualDrawer isOpen={isManualOpen} onClose={() => setIsManualOpen(false)} />

        <GuestQrModal
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
          playlistId={playlistId}
          playlistName={playlistInfo?.name}
        />

        {/* หน้าต่างผลค้นหาลอยตัวอิสระ (ทำงานเฉพาะจอคอมเมื่อเลือกโหมด 4: floating) */}
        {showDesktopFloatingSearch && (
          <FloatingSearchModal
            query={query}
            results={results}
            selectedResults={selectedResults}
            onToggleSelect={handleToggleSelectResult}
            onClearSelection={() => setSelectedResults([])}
            onBulkAction={(playNow) => handleBulkAction(playNow)}
            onClose={() => {
              setResults([]);
              setSelectedResults([]);
              setQuery('');
            }}
          />
        )}
        {/* ✨ แถบปุ่มลอยเรืองแสงเตือนขณะชมชุดสื่อตัวอย่าง (กันผู้ใช้เผลอเพิ่มเพลงลงคิวตัวอย่าง) */}
        {isSamplePlaylist && !isFullscreen && (
          isSampleBarMinimized ? (
            <button
              type="button"
              onClick={() => setIsSampleBarMinimized(false)}
              className="fixed bottom-4 left-4 z-[10004] px-3.5 py-2 rounded-full bg-[#0a1128]/95 border-2 border-amber-400 text-amber-200 font-black text-xs shadow-2xl animate-sample-glow-amber flex items-center gap-2 hover:scale-105 transition-transform"
              title="เปิดแถบทางลัดชุดสื่อตัวอย่าง"
            >
              <span>🎬 โหมดชุดสื่อตัวอย่าง</span>
            </button>
          ) : (
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[10004] w-[95vw] sm:w-auto max-w-2xl">
              <div className="bg-[#0a1128]/92 backdrop-blur-xl border border-cyan-400/40 rounded-2xl sm:rounded-full px-3 py-2.5 sm:px-4 shadow-[0_14px_40px_rgba(0,0,0,0.85)] flex flex-col sm:flex-row items-center gap-2.5">
                {/* ป้ายแจ้งเตือนสถานะ */}
                <div className="flex items-center justify-between w-full sm:w-auto gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-white bg-white/10 border border-white/15 px-2.5 py-1 rounded-full whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                    กำลังชมชุดสื่อตัวอย่าง
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSampleBarMinimized(true)}
                    className="sm:hidden p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                    title="ย่อแถบนี้"
                  >
                    <X size={15} />
                  </button>
                </div>

                {/* ปุ่มทางเลือก 2 สีเรืองแสงสลับจังหวะ */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {/* ปุ่ม 1: สีฟ้าไซอัน -> กลับหน้าชุดสื่อตัวอย่าง */}
                  <Link
                    href="/playlistdashboard"
                    className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl sm:rounded-full bg-[#062c43] hover:bg-cyan-400 text-cyan-200 hover:text-slate-950 border-2 border-cyan-400 font-black text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap animate-sample-glow-cyan"
                  >
                    <Library size={15} />
                    <span>กลับหน้าชุดสื่อตัวอย่าง</span>
                  </Link>

                  {/* ปุ่ม 2: สีเหลืองทอง -> ไปสร้างชุดสื่อส่วนตัว */}
                  <Link
                    href="/create-playlist"
                    className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl sm:rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 border-2 border-amber-300 font-black text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap animate-sample-glow-amber"
                  >
                    <Plus size={15} strokeWidth={3} />
                    <span>ไปสร้างชุดสื่อส่วนตัว</span>
                  </Link>
                </div>

                {/* ปุ่มย่อเก็บบนจอคอม */}
                <button
                  type="button"
                  onClick={() => setIsSampleBarMinimized(true)}
                  className="hidden sm:flex p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                  title="ย่อแถบนี้ไว้ที่มุมล่างซ้าย"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )
        )}
      </div>
    </main>
  );
}