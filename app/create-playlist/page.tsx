'use client'

import { useEffect, useState, useMemo, useRef } from 'react'
import ShareSettingsModal, { PlaylistShareTarget } from '@/components/ShareSettingsModal'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowUpDown, Copy, Disc, Disc3, Mic2, Headphones, Plus, Music, ArrowRight,
  Pencil, Trash2, Image, Library, Search, LayoutDashboard, SlidersHorizontal,
  BookOpen, X, ChevronDown, Filter, HelpCircle, AlertCircle, CheckCircle,
  ArrowDown, Edit3, Share2, Play, PlayCircle, Maximize2, Minimize2, Sparkles,
  ExternalLink, Check
} from 'lucide-react'

// 🎬 รหัสอัลบั้มวิดีโอแนะนำสาธิตการใช้งานแอป (ระบบจะดึงคลิปจากอัลบั้มนี้มาเล่นในจอลอยอัตโนมัติ)
const DEMO_PLAYLIST_ID = '6060a439-eaa7-489e-93b7-92111a3c5c5e'

interface DemoVideoItem {
  video_id: string
  title: string
  thumbnail_url?: string
}

export default function CreatePlaylistPage() {
  const [playlists, setPlaylists] = useState<any[]>([])
  const [hasFetchedInitially, setHasFetchedInitially] = useState(false)

  // 🎯 เก็บ ID อัลบั้มที่ผู้ใช้คลิกเลือก (หากเป็น null ระบบจะใช้รายการแรกอัตโนมัติ)
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [isGuideOpen, setIsGuideOpen] = useState(false)

  // 🎬 States สำหรับจอลอยตัวชมวิดีโอแนะนำสาธิตการใช้งาน
  const [isDemoOpen, setIsDemoOpen] = useState(false)
  const [isDemoCompact, setIsDemoCompact] = useState(false)
  const [demoVideos, setDemoVideos] = useState<DemoVideoItem[]>([])
  const [activeDemoVideo, setActiveDemoVideo] = useState<DemoVideoItem | null>(null)
  const [demoPlaylistTargetId, setDemoPlaylistTargetId] = useState<string>(DEMO_PLAYLIST_ID)
  const [isLoadingDemo, setIsLoadingDemo] = useState(false)
  // ✨ States สำหรับหน้าต่าง "ชุดสื่อตัวอย่าง" (ดึงเทมเพลตระบบ is_global = true)
  const [isSampleOpen, setIsSampleOpen] = useState(false)
  const [samplePlaylists, setSamplePlaylists] = useState<any[]>([])
  const [isLoadingSamples, setIsLoadingSamples] = useState(false)

  const handleOpenSampleModal = async () => {
    setIsSampleOpen(true)
    if (samplePlaylists.length > 0) return

    setIsLoadingSamples(true)
    try {
      const { data, error } = await supabase
        .from('playlists')
        .select('*, tracks(count)')
        .eq('is_global', true) // หากต้องการดึงอัลบั้มแชร์สาธารณะทั้งหมด เปลี่ยนเป็น .eq('is_public', true)
        .order('created_at', { ascending: false })

      if (error) throw error
      if (data) {
        setSamplePlaylists(
          data.map((p) => ({
            ...p,
            song_count: p.tracks?.[0]?.count || 0,
          }))
        )
      }
    } catch (err: any) {
      console.error('Sample playlists load error:', err.message)
    } finally {
      setIsLoadingSamples(false)
    }
  }
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState('music')
  const [isSaving, setIsSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [customBanner, setCustomBanner] = useState('')
  const [showNiivaaBadge, setShowNiivaaBadge] = useState(true)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoUrl, setLogoUrl] = useState('')

  const [userId, setUserId] = useState<string | null>(null)
  const router = useRouter()

  const [userEmail, setUserEmail] = useState<string>('')
  const [shareModalPlaylist, setShareModalPlaylist] = useState<PlaylistShareTarget | null>(null)

  // 🌟 States สำหรับจัดการ Pop-up UI/UX
  const [showEmptyPopup, setShowEmptyPopup] = useState(false)
  const [successPopupName, setSuccessPopupName] = useState<string | null>(null)
  const [editPopupData, setEditPopupData] = useState<any | null>(null)
  // ✨ เช็กว่าโหลดข้อมูลแล้วและยังไม่มีเพลย์ลิสต์เลย -> ให้ขอบช่องตั้งชื่อกะพริบสีเหลืองสว่าง
  const nameInputRef = useRef<HTMLInputElement>(null)
  const shouldBlinkNameInput = hasFetchedInitially && playlists.length === 0 && !editingId
  const fetchPlaylists = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/smart-media-dashboard')
        return
      }
      setUserId(user.id)
      setUserEmail(user.email || 'ไม่พบอีเมล')

      const { data, error } = await supabase
        .from('playlists')
        .select('*, tracks(count)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error
      if (data) {
        const formattedPlaylists = data.map(p => ({
          ...p,
          song_count: p.tracks?.[0]?.count || 0
        }))
        setPlaylists(formattedPlaylists)

        if (formattedPlaylists.length === 0 && !hasFetchedInitially) {
          setShowEmptyPopup(true)
        }
        setHasFetchedInitially(true)
      }
    } catch (err: any) {
      console.error('Error:', err.message)
    }
  }

  useEffect(() => {
    fetchPlaylists()
  }, [])

  const filteredPlaylists = useMemo(() => {
    const result = playlists.filter(playlist => {
      const matchesSearch =
        playlist.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (playlist.description && playlist.description.toLowerCase().includes(searchQuery.toLowerCase()))
      const matchesType = filterType === 'all' || playlist.type === filterType
      return matchesSearch && matchesType
    })

    result.sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      if (sortBy === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name, 'th')
      if (sortBy === 'name-desc') return b.name.localeCompare(a.name, 'th')
      if (sortBy === 'tracks-desc') return (b.song_count || 0) - (a.song_count || 0)
      return 0
    })

    return result
  }, [playlists, searchQuery, filterType, sortBy])

  // 🎯 อัลบั้มเป้าหมายสำหรับปุ่ม Play และปุ่ม DJ (หากไม่ได้คลิกเลือก จะใช้รายการแรกอัตโนมัติ)
  const activeTargetPlaylist = useMemo(() => {
    if (selectedPlaylistId) {
      const found = filteredPlaylists.find(p => p.id === selectedPlaylistId) ||
        playlists.find(p => p.id === selectedPlaylistId)
      if (found) return found
    }
    return filteredPlaylists[0] || playlists[0] || null
  }, [selectedPlaylistId, filteredPlaylists, playlists])

  const isAutoSelectedFirst = Boolean(activeTargetPlaylist && selectedPlaylistId !== activeTargetPlaylist.id)

  // 🎬 โหลดคลิปวิดีโอสาธิตเมื่อกดปุ่มเปิดจอลอย
  const handleOpenDemoModal = async () => {
    setIsDemoOpen(true)
    if (demoVideos.length > 0) return

    setIsLoadingDemo(true)
    try {
      // หาอัลบั้มสาธิตจากรหัสหลักก่อน หากไม่พบให้ค้นจากชื่อที่มีคำว่า "แนะนำการใช้"
      const matchedInOwn = playlists.find(
        p => p.id === DEMO_PLAYLIST_ID || p.name?.includes('แนะนำการใช้')
      )
      const targetId = matchedInOwn?.id || DEMO_PLAYLIST_ID
      setDemoPlaylistTargetId(targetId)

      const { data: trackRows, error } = await supabase
        .from('tracks')
        .select('video_id, order_index, master_songs(title, thumbnail_url)')
        .eq('playlist_id', targetId)
        .order('order_index', { ascending: true })

      if (!error && trackRows && trackRows.length > 0) {
        const formatted: DemoVideoItem[] = trackRows.map((row: any, idx: number) => ({
          video_id: row.video_id,
          title: row.master_songs?.title || `วิดีโอแนะนำตอนที่ ${idx + 1}`,
          thumbnail_url:
            row.master_songs?.thumbnail_url ||
            `https://img.youtube.com/vi/${row.video_id}/hqdefault.jpg`
        }))
        setDemoVideos(formatted)
        setActiveDemoVideo(formatted[0])
      }
    } catch (err) {
      console.error('Demo video load error:', err)
    } finally {
      setIsLoadingDemo(false)
    }
  }

  const handlePlaySelected = () => {
    if (!activeTargetPlaylist) {
      alert('ยังไม่มีชุดสื่อในคลัง กรุณาสร้างชุดสื่อใหม่ก่อนครับ')
      return
    }
    router.push(`/playlist/${activeTargetPlaylist.id}?type=${activeTargetPlaylist.type || 'music'}`)
  }

  const handleOpenDjSelected = () => {
    if (!activeTargetPlaylist) {
      alert('ยังไม่มีชุดสื่อในคลัง กรุณาสร้างชุดสื่อใหม่ก่อนครับ')
      return
    }
    router.push(`/dj/${activeTargetPlaylist.id}`)
  }

  const uploadLogoProcess = async (file: File): Promise<string> => {
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
    const { error } = await supabase.storage.from('playlist-logos').upload(fileName, file)
    if (error) throw error
    const { data } = supabase.storage.from('playlist-logos').getPublicUrl(fileName)
    return data.publicUrl
  }

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name) return alert('กรุณาระบุชื่อชุดสื่อ')
    if (!userId) return alert('กรุณาล็อกอินก่อนสร้างชุดสื่อ')
    setIsSaving(true)

    try {
      let finalLogoUrl = logoUrl
      if (logoFile) finalLogoUrl = await uploadLogoProcess(logoFile)

      const payload = {
        name,
        description,
        type,
        custom_banner: customBanner,
        show_niivaa_badge: showNiivaaBadge,
        logo_url: finalLogoUrl,
        user_id: userId
      }

      if (editingId) {
        await supabase.from('playlists').update(payload).eq('id', editingId)
        alert('บันทึกการแก้ไขสำเร็จ')
      } else {
        await supabase.from('playlists').insert([payload])
        setSuccessPopupName(name)
      }
      handleCancelEdit()
      fetchPlaylists()
    } catch (err: any) {
      alert('Error: ' + err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleEditClick = (item: any) => {
    setEditPopupData(item)
  }

  const confirmEdit = () => {
    if (!editPopupData) return
    setEditingId(editPopupData.id)
    setName(editPopupData.name)
    setDescription(editPopupData.description || '')
    setType(editPopupData.type || 'music')
    setCustomBanner(editPopupData.custom_banner || '')
    setShowNiivaaBadge(editPopupData.show_niivaa_badge ?? true)
    setLogoUrl(editPopupData.logo_url || '')
    setLogoFile(null)
    setEditPopupData(null)

    setTimeout(() => {
      document.getElementById('playlist-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 100)
  }


  const handleCancelEdit = () => {
    setEditingId(null)
    setName('')
    setDescription('')
    setType('music')
    setCustomBanner('')
    setShowNiivaaBadge(true)
    setLogoFile(null)
    setLogoUrl('')
  }

  const handleDeletePlaylist = async (id: string, playlistName: string) => {
    if (!window.confirm(`คุณแน่ใจหรือไม่ที่จะลบอัลบั้ม "${playlistName}" อย่างถาวร?`)) return
    await supabase.from('playlists').delete().eq('id', id)
    if (selectedPlaylistId === id) setSelectedPlaylistId(null)
    fetchPlaylists()
  }

  const handleClonePlaylist = async (playlist: any) => {
    const newName = window.prompt(`ตั้งชื่อชุดสื่อใหม่ (สำเนาจาก: ${playlist.name})`, `${playlist.name} (Copy)`)
    if (!newName) return
    if (!userId) return alert('กรุณาล็อกอินก่อนทำสำเนา')
    try {
      const payload = {
        name: newName,
        description: playlist.description,
        type: playlist.type,
        custom_banner: playlist.custom_banner,
        show_niivaa_badge: playlist.show_niivaa_badge,
        logo_url: playlist.logo_url,
        user_id: userId
      }

      const { data: newPlaylist, error: pError } = await supabase
        .from('playlists')
        .insert([payload])
        .select()
        .single()

      if (pError) throw pError

      const { data: oldTracks, error: fetchError } = await supabase
        .from('tracks')
        .select('*')
        .eq('playlist_id', playlist.id)

      if (fetchError) throw fetchError

      if (oldTracks && oldTracks.length > 0) {
        const newTracks = oldTracks.map(track => {
          const { id, created_at, ...restTrackData } = track
          return {
            ...restTrackData,
            playlist_id: newPlaylist.id
          }
        })

        const { error: insertError } = await supabase.from('tracks').insert(newTracks)
        if (insertError) throw insertError
      }

      alert('ทำสำเนาชุดสื่อ และคัดลอกคิวเพลงเรียบร้อยแล้ว!')
      fetchPlaylists()
    } catch (err: any) {
      alert('เกิดข้อผิดพลาดในการทำสำเนา: ' + err.message)
    }
  }

  const scrollToForm = () => {
    setShowEmptyPopup(false)
    setTimeout(() => {
      document.getElementById('playlist-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      nameInputRef.current?.focus()
    }, 150)
  }

  return (
    <div className="min-h-screen bg-[#001122] text-white flex flex-col font-sans relative">
      <style>{`
        @keyframes yellow-border-blink {
          0%, 100% {
            border-color: #fde047;
            box-shadow: 0 0 0 2px rgba(253, 224, 71, 0.4), 0 0 18px rgba(250, 204, 21, 0.9);
          }
          50% {
            border-color: rgba(250, 204, 21, 0.25);
            box-shadow: 0 0 0 0 rgba(253, 224, 71, 0), 0 0 4px rgba(250, 204, 21, 0.2);
          }
        }
        .animate-yellow-border-blink {
          animation: yellow-border-blink 1.1s ease-in-out infinite;
        }
      `}</style>

      {/* ========================================== */}
      {/* 🌟 1. Pop-up กรณีที่ยังไม่มี Playlist เลย */}
      {/* ========================================== */}
      {showEmptyPopup && (
        <div className="fixed inset-0 z-[2000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-black p-8 rounded-[2rem] max-w-sm w-full text-center space-y-6 animate-in zoom-in-95 duration-300 shadow-2xl border-4 border-cyan-400">
            <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto shadow-inner border border-blue-100">
              <AlertCircle size={40} />
            </div>
            <div className="space-y-3">
              <h3 className="text-2xl font-black text-gray-800 tracking-tight">คุณยังไม่มีอัลบัมเลย</h3>
              <p className="text-sm font-bold text-gray-600 leading-relaxed bg-gray-50 p-3 rounded-xl">
                แตะปุ่มตกลง แล้ว <span className="text-blue-600 font-black inline-flex items-center justify-center gap-1 mx-1"><ArrowDown size={14} /> เลื่อนลงไปด้านล่างสุด</span> <br />เพื่อเริ่มสร้างอัลบัมใหม่ของคุณครับ
              </p>
            </div>
            <button onClick={scrollToForm} className="w-full bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 text-white font-black text-lg py-4 rounded-2xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2">
              <CheckCircle size={20} /> ตกลง / รับทราบ
            </button>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* 🌟 2. Pop-up แจ้งเตือนเมื่อสร้าง Playlist สำเร็จ */}
      {/* ========================================== */}
      {successPopupName && (
        <div className="fixed inset-0 z-[2000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-black p-8 rounded-[2rem] max-w-sm w-full text-center space-y-6 animate-in zoom-in-95 duration-300 shadow-2xl border-4 border-emerald-400">
            <div className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-inner border border-emerald-100">
              <CheckCircle size={44} />
            </div>
            <div className="space-y-4">
              <h3 className="text-2xl font-black text-gray-800 tracking-tight">สร้างอัลบัมสำเร็จ!</h3>
              <p className="text-[13px] font-bold text-gray-600 leading-relaxed bg-gray-50 p-4 rounded-xl border border-gray-100 text-left">
                สร้างอัลบัม <span className="text-emerald-600 font-black text-base">&ldquo;{successPopupName}&rdquo;</span> เรียบร้อยแล้ว <br /><br />
                <span className="flex items-start gap-2">
                  <span className="bg-blue-100 text-blue-600 p-1 rounded-md shrink-0"><ArrowRight size={16} /></span>
                  <span>แตะปุ่ม <b>Play เล่นชุดสื่อที่เลือก</b> หรือ <b>ปุ่มลูกศรสีฟ้า</b> ด้านขวาของชื่ออัลบัม เพื่อไปค้นหาและเพิ่มสื่อ/เพลงเข้าอัลบัมนั้นได้เลยครับ</span>
                </span>
              </p>
            </div>
            <button onClick={() => {
              setSuccessPopupName(null)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }} className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-black text-lg py-4 rounded-2xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2">
              ตกลง / เข้าใจแล้ว
            </button>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* 🌟 3. Pop-up ยืนยันการแก้ไข */}
      {/* ========================================== */}
      {editPopupData && (
        <div className="fixed inset-0 z-[2000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-black p-8 rounded-[2rem] max-w-sm w-full text-center space-y-6 animate-in zoom-in-95 duration-300 shadow-2xl border-4 border-amber-400">
            <div className="w-20 h-20 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto shadow-inner border border-amber-100">
              <Edit3 size={40} />
            </div>
            <div className="space-y-3">
              <h3 className="text-2xl font-black text-gray-800 tracking-tight">ต้องการแก้ไขชุดสื่อ?</h3>
              <p className="text-sm font-bold text-gray-600 leading-relaxed bg-amber-50/50 p-4 rounded-xl border border-amber-100/50">
                คุณต้องการแก้ไขอัลบัม <span className="text-amber-600 font-black text-base block mt-1">&ldquo;{editPopupData.name}&rdquo;</span> ใช่หรือไม่?<br /><br />
                แตะ <b className="text-amber-600">ตกลง</b> เพื่อให้ระบบพาเลื่อนหน้าจอไปยังฟอร์มแก้ไข และพิมพ์แก้ไขข้อมูลได้เลยครับ
              </p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setEditPopupData(null)} className="flex-1 bg-gray-100 text-gray-600 font-black py-4 rounded-2xl hover:bg-gray-200 transition-colors">
                ยกเลิก
              </button>
              <button onClick={confirmEdit} className="flex-1 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-500 hover:to-orange-600 text-white font-black py-4 rounded-2xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2">
                <CheckCircle size={18} /> ตกลง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* 🎬 4. จอลอยตัวชมวิดีโอสาธิตการใช้งาน (สลับโหมดใหญ่กลางจอ / จอจิ๋วมุมขวาได้) */}
      {/* ========================================== */}
      {isDemoOpen && (
        <div
          className={
            isDemoCompact
              ? 'fixed bottom-4 right-4 z-[1500] w-[92vw] sm:w-[440px] shadow-[0_20px_50px_rgba(0,0,0,0.85)]'
              : 'fixed inset-0 z-[1500] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6'
          }
          onClick={() => {
            if (!isDemoCompact) setIsDemoOpen(false)
          }}
        >
          <div
            className={`bg-[#061529] border-2 border-cyan-400/60 rounded-3xl overflow-hidden flex flex-col shadow-[0_0_35px_rgba(34,211,238,0.28)] ${isDemoCompact ? 'w-full' : 'w-full max-w-3xl max-h-[90vh]'
              }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header จอลอย */}
            <div className="px-4 py-3 bg-[#0a1f3d] border-b border-cyan-500/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <PlayCircle size={18} className="text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black text-white truncate">
                    วิดีโอแนะนำสาธิตการใช้งาน NiiVaa
                  </h3>
                  {activeDemoVideo && (
                    <p className="text-[11px] text-cyan-200 truncate">{activeDemoVideo.title}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  href={`/playlist/${demoPlaylistTargetId}?type=music`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold flex items-center gap-1 transition-all"
                  title="เปิดชมแบบเต็มหน้าจอในหน้า Playlist (แท็บใหม่)"
                >
                  <ExternalLink size={12} />
                  <span className="hidden sm:inline">เปิดหน้า Playlist</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setIsDemoCompact(!isDemoCompact)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-100 transition-colors"
                  title={isDemoCompact ? 'ขยายจอกลางหน้าจอ' : 'ย่อเป็นจอลอยมุมขวา (ดูไปสร้างอัลบั้มไป)'}
                >
                  {isDemoCompact ? <Maximize2 size={15} /> : <Minimize2 size={15} />}
                </button>

                <button
                  type="button"
                  onClick={() => setIsDemoOpen(false)}
                  className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-200 transition-colors"
                  title="ปิดหน้าต่างวิดีโอ"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* พื้นที่เล่นวิดีโอ 16:9 */}
            <div className="relative w-full aspect-video bg-black shrink-0">
              {isLoadingDemo ? (
                <div className="absolute inset-0 flex items-center justify-center text-cyan-200 text-xs font-bold">
                  กำลังโหลดวิดีโอสาธิต...
                </div>
              ) : activeDemoVideo ? (
                <iframe
                  key={activeDemoVideo.video_id}
                  src={`https://www.youtube.com/embed/${activeDemoVideo.video_id}?autoplay=1&rel=0`}
                  title={activeDemoVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-sm font-bold text-slate-200">
                    ไม่พบรายการวิดีโอในอัลบั้มแนะนำการใช้งาน
                  </p>
                  <Link
                    href={`/playlist/${demoPlaylistTargetId}?type=music`}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs"
                  >
                    เปิดหน้าอัลบั้มวิดีโอแนะนำ
                  </Link>
                </div>
              )}
            </div>

            {/* รายการตอนของคลิปสาธิต */}
            {demoVideos.length > 0 && (
              <div className="p-3 bg-[#040f1e] border-t border-cyan-500/20 overflow-y-auto max-h-44 custom-scrollbar space-y-1.5">
                <div className="flex items-center justify-between px-1 mb-1">
                  <span className="text-[11px] font-bold text-cyan-200">
                    เลือกตอนวิดีโอแนะนำ ({demoVideos.length} คลิป)
                  </span>
                  {!isDemoCompact && (
                    <span className="text-[10px] text-amber-200">
                      เคล็ดลับ: กดปุ่มย่อมุมขวาบน เพื่อดูคลิปไปพร้อมกรอกฟอร์มสร้างอัลบั้มได้
                    </span>
                  )}
                </div>
                {demoVideos.map((vid, idx) => {
                  const isCurrent = activeDemoVideo?.video_id === vid.video_id
                  return (
                    <button
                      key={`${vid.video_id}-${idx}`}
                      type="button"
                      onClick={() => setActiveDemoVideo(vid)}
                      className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all ${isCurrent
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                        }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${isCurrent ? 'bg-cyan-400 text-slate-950' : 'bg-white/10 text-cyan-200'
                          }`}
                      >
                        {idx + 1}
                      </span>
                      {vid.thumbnail_url && (
                        <img
                          src={vid.thumbnail_url}
                          alt=""
                          className="w-12 h-8 rounded-md object-cover shrink-0"
                        />
                      )}
                      <span className="text-xs font-bold truncate flex-1">{vid.title}</span>
                      {isCurrent && (
                        <span className="text-[10px] font-black text-emerald-300 shrink-0">
                          กำลังเล่น
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
      {/* ========================================== */}
      {/* ✨ 5. Modal แสดงชุดสื่อตัวอย่าง (เล่นทันที / คัดลอกไปใช้) */}
      {/* ========================================== */}
      {isSampleOpen && (
        <div
          className="fixed inset-0 z-[1500] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setIsSampleOpen(false)}
        >
          <div
            className="bg-[#061529] border-2 border-emerald-400/60 rounded-3xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col shadow-[0_0_35px_rgba(16,185,129,0.25)] animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 bg-[#0a1f3d] border-b border-emerald-500/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={18} className="text-emerald-300 shrink-0" />
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    ชุดสื่อตัวอย่างพร้อมใช้งาน
                  </h3>
                  <p className="text-[11px] text-emerald-200">
                    เปิดลองเล่นได้ทันที หรือกด &ldquo;คัดลอกเข้าคลัง&rdquo; เพื่อนำไปปรับแต่งต่อ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSampleOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/30 text-slate-200 hover:text-rose-200 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* List */}
            <div className="p-4 overflow-y-auto flex-1 custom-scrollbar space-y-2.5">
              {isLoadingSamples ? (
                <div className="py-12 text-center text-cyan-200 text-xs font-bold">
                  กำลังโหลดชุดสื่อตัวอย่าง...
                </div>
              ) : samplePlaylists.length === 0 ? (
                <div className="py-12 text-center text-slate-300 text-xs font-bold">
                  ยังไม่มีชุดสื่อตัวอย่างในระบบ (ตั้งค่า is_global = true ในตาราง playlists)
                </div>
              ) : (
                samplePlaylists.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#003366]/25 hover:bg-[#003366]/45 border border-cyan-500/30 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${item.type === 'karaoke'
                            ? 'bg-[#002222] border-cyan-400/60'
                            : 'bg-[#001133] border-sky-400/50'
                          }`}
                      >
                        {item.type === 'karaoke' ? (
                          <Mic2 size={16} className="text-cyan-300" />
                        ) : (
                          <Headphones size={16} className="text-sky-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-white truncate">{item.name}</h4>
                        <p className="text-[11px] text-slate-300 truncate mt-0.5">
                          {item.description || 'ชุดสื่อตัวอย่างจากระบบ NiiVaa'}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-400/30">
                            {item.type === 'karaoke' ? 'คาราโอเกะ' : 'สื่อ/เพลงฟัง'}
                          </span>
                          <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-1">
                            <Music size={11} /> {item.song_count || 0} รายการ
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await handleClonePlaylist(item)
                          setIsSampleOpen(false)
                        }}
                        className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-bold text-xs flex items-center gap-1.5 transition-all"
                        title="คัดลอกชุดสื่อและรายการเพลงทั้งหมดมาเป็นของคุณ"
                      >
                        <Copy size={13} />
                        <span>คัดลอกเข้าคลัง</span>
                      </button>

                      <Link href={`/playlist/${item.id}?type=${item.type || 'music'}`}>
                        <button
                          type="button"
                          className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-all"
                        >
                          <Play size={13} className="fill-slate-950" />
                          <span>เปิดเล่น</span>
                        </button>
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* 🌟 คู่มือ Slide-over Drawer (Accordion) */}
      {/* ========================================== */}
      <div className={`fixed inset-0 z-[1000] transition-opacity duration-300 ${isGuideOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsGuideOpen(false)}></div>
        <div className={`absolute top-0 right-0 w-full max-w-md h-full bg-[#001122] border-l border-[#006666]/60 shadow-[-20px_0_50px_rgba(0,0,0,0.8)] transform transition-transform duration-500 ease-in-out flex flex-col ${isGuideOpen ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="p-6 border-b border-[#006666]/50 flex justify-between items-center bg-[#003366]/25 shrink-0">
            <h2 className="text-xl font-black text-cyan-300 flex items-center gap-2"><BookOpen size={20} /> คู่มือสร้างชุดสื่อ</h2>
            <button onClick={() => setIsGuideOpen(false)} className="p-2 bg-white/10 hover:bg-rose-500/25 text-slate-200 hover:text-rose-300 rounded-xl transition-colors"><X size={20} /></button>
          </div>

          <div className="p-6 overflow-y-auto flex-1 space-y-4 custom-scrollbar text-sm">
            <details className="group bg-[#003366]/20 rounded-xl border border-[#006666]/40 overflow-hidden" open>
              <summary className="flex justify-between items-center p-4 font-bold cursor-pointer outline-none text-[#CCFFFF] hover:bg-[#003366]/40 transition-colors">
                <span className="flex items-center gap-2"><Library size={16} className="text-cyan-300" /> ภาพรวมของระบบ</span>
                <ChevronDown className="w-4 h-4 text-cyan-300 group-open:-rotate-180 transition-transform" />
              </summary>
              <div className="p-4 pt-3 text-slate-100 border-t border-[#006666]/30 bg-[#001122]/60 space-y-3 text-xs leading-relaxed">
                <div className="flex items-start gap-3 bg-[#006666]/15 p-3 rounded-lg border border-[#006666]/40">
                  <span className="text-xl bg-white/10 p-1.5 rounded-lg shadow-sm">📺</span>
                  <p>หน้านี้เป็นส่วนควบคุมหลักในการสร้าง <b>&ldquo;ชุดสื่อ&rdquo;</b> หรือ <b>&ldquo;อัลบั้ม&rdquo;</b> เพื่อใช้สำหรับจัดหมวดหมู่สื่อ และ เพลงต่างๆ ที่ดึงมาจาก <span className="text-red-300 font-bold bg-red-400/15 px-1.5 py-0.5 rounded">YouTube</span> ให้เป็นระเบียบตามหมวดหมู่งาน</p>
                </div>
              </div>
            </details>

            <details className="group bg-[#003366]/20 rounded-xl border border-[#006666]/40 overflow-hidden">
              <summary className="flex justify-between items-center p-4 font-bold cursor-pointer outline-none text-[#CCFFFF] hover:bg-[#003366]/40 transition-colors">
                <span className="flex items-center gap-2"><Plus size={16} className="text-emerald-300" /> การสร้างและการตั้งค่าอัลบั้ม</span>
                <ChevronDown className="w-4 h-4 text-cyan-300 group-open:-rotate-180 transition-transform" />
              </summary>
              <div className="p-4 pt-3 text-slate-100 border-t border-[#006666]/30 bg-[#001122]/60 space-y-3 text-xs leading-relaxed">
                <ul className="space-y-4">
                  <li className="flex items-start gap-2.5">
                    <Image size={16} className="text-cyan-300 shrink-0 mt-0.5" />
                    <div>
                      <b className="text-cyan-200 block mb-1">การแสดงผลหน่วยงาน (Branding)</b>
                      กรณีเป็นหน่วยงาน สามารถอัปโหลด <b>รูปโลโก้</b> และเพิ่ม <b>ชื่อหน่วยงาน</b> ลงในช่องป้ายแสดงบนบอร์ด เพื่อให้ข้อมูลไปแสดงผลอย่างสวยงามบนจอเครื่องเล่นได้ <br /><span className="text-slate-300 italic">*ส่วนนี้ไม่ระบุให้ข้ามได้</span>
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Pencil size={16} className="text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <b className="text-amber-200 block mb-1">คำอธิบายเพิ่มเติม</b>
                      เพิ่มข้อความช่วยจำลักษณะเด่นของอัลบั้ม เช่น &ldquo;ใช้สำหรับงานสัมมนาเช้า&rdquo; หรือ &ldquo;รวมเพลงฮิตปี 2026&rdquo;
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5 bg-[#001122] p-3 rounded-xl border border-white/10 shadow-inner">
                    <div className="flex flex-col gap-2 w-full">
                      <b className="text-cyan-200">เลือกโหมดของอัลบั้ม:</b>
                      <div className="flex items-center gap-2 text-sky-200"><span className="bg-blue-900/50 p-1.5 rounded-lg border border-blue-400/40"><Headphones size={14} /></span> <b>สื่อ/ฟังเพลง:</b> โหมดสำหรับสื่อบทเรียน ความรู้ ข่าว ประชาสัมพันธ์ ฟังเพลง ต่างๆ</div>
                      <div className="flex items-center gap-2 text-teal-200"><span className="bg-teal-900/50 p-1.5 rounded-lg border border-teal-400/40"><Mic2 size={14} /></span> <b>คาราโอเกะ:</b> โหมดสำหรับร้องเพลงที่มีระบบเนื้อร้อง</div>
                    </div>
                  </li>
                  <li className="bg-gradient-to-r from-[#006666]/40 to-[#3333FF]/40 p-3 rounded-xl border border-cyan-400/50 text-center font-black text-white shadow-md">
                    เมื่อกรอกข้อมูลเสร็จแล้ว ให้กดปุ่ม &ldquo;สร้างอัลบั้ม&rdquo;
                  </li>
                </ul>
              </div>
            </details>

            <details className="group bg-[#003366]/20 rounded-xl border border-[#006666]/40 overflow-hidden">
              <summary className="flex justify-between items-center p-4 font-bold cursor-pointer outline-none text-[#CCFFFF] hover:bg-[#003366]/40 transition-colors">
                <span className="flex items-center gap-2"><SlidersHorizontal size={16} className="text-amber-300" /> การจัดการ และ การเปิดจอเล่น</span>
                <ChevronDown className="w-4 h-4 text-cyan-300 group-open:-rotate-180 transition-transform" />
              </summary>
              <div className="p-4 pt-3 text-slate-100 border-t border-[#006666]/30 bg-[#001122]/60 space-y-3 text-xs leading-relaxed">
                <p className="mb-2 text-cyan-200">เมื่อสร้างอัลบั้มเสร็จแล้ว ข้อมูลจะมาปรากฏที่รายการทางด้านขวามือ:</p>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3 bg-emerald-900/15 p-2.5 rounded-xl border border-emerald-400/30">
                    <span className="bg-emerald-500/25 text-emerald-300 border border-emerald-400/40 w-8 h-8 flex items-center justify-center rounded-lg shrink-0"><Play size={14} /></span>
                    <span className="flex-1">
                      <b className="text-emerald-200">ปุ่ม Play เล่นชุดสื่อที่เลือก:</b><br />
                      คลิกเลือกชุดสื่อในรายการแล้วกดเปิดหน้าจอเล่นสื่อได้ทันที หากไม่ได้คลิกเลือก ระบบจะเปิดเล่นรายการแรกให้อัตโนมัติ
                    </span>
                  </li>
                  <li className="flex items-start gap-3 bg-amber-900/15 p-2.5 rounded-xl border border-amber-400/30">
                    <span className="bg-amber-500/25 text-amber-300 border border-amber-400/40 w-8 h-8 flex items-center justify-center rounded-lg shrink-0"><SlidersHorizontal size={14} /></span>
                    <span className="flex-1">
                      <b className="text-amber-200">ปุ่ม DJ (จัดการคิว):</b><br />
                      เปิดหน้าวาง URL YouTube เพิ่มสื่อเข้าคิว จัดลำดับคิว ตั้งค่าข้ามส่วนต้นคลิป กลางคลิป ท้ายคลิป ระบุชื่อเฉพาะ และผู้จองคิวร้องเพลง
                    </span>
                  </li>
                  <li className="flex items-start gap-3 bg-cyan-900/15 p-2.5 rounded-xl border border-cyan-400/30">
                    <span className="bg-cyan-500/25 text-cyan-300 border border-cyan-400/40 w-8 h-8 flex items-center justify-center rounded-lg shrink-0"><Share2 size={14} /></span>
                    <span className="flex-1">
                      <b className="text-cyan-200">ปุ่มแชร์ (แชร์ชุดสื่อสาธารณะ):</b><br />
                      เปิด/ปิดการแชร์อัลบั้มให้บุคคลภายนอกรับชมได้ทันทีโดยไม่ต้องสมัครสมาชิก และคัดลอกลิงก์ส่งต่อทาง LINE ได้
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="bg-gradient-to-tr from-[#006666] to-[#3333FF] text-white w-8 h-8 flex items-center justify-center rounded-lg shadow-md shrink-0 border border-cyan-400/40"><ArrowRight size={16} /></span>
                    <span className="flex-1"><b>ปุ่มลูกศรสีฟ้า (ท้ายชื่ออัลบั้ม):</b> กดเพื่อเปิดจอเล่นสื่อ/เพลงในอัลบั้มนั้นๆ</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 w-8 h-8 flex items-center justify-center rounded-lg shrink-0"><Copy size={14} /></span>
                    <span><b>การทำสำเนา (Clone):</b> คัดลอกชุดสื่อและรายการเพลงทั้งหมดไปสร้างเป็นอัลบั้มใหม่</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="bg-yellow-500/20 text-yellow-300 border border-yellow-400/40 w-8 h-8 flex items-center justify-center rounded-lg shrink-0"><Pencil size={14} /></span>
                    <span><b>การแก้ไข:</b> นำข้อมูลของอัลบั้มนั้นกลับมาแก้ไขในฟอร์ม</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="bg-red-500/20 text-red-300 border border-red-400/40 w-8 h-8 flex items-center justify-center rounded-lg shrink-0"><Trash2 size={14} /></span>
                    <span><b>การลบ:</b> ลบชุดสื่อนั้นทิ้งออกจากระบบ</span>
                  </li>
                </ul>
              </div>
            </details>
          </div>
        </div>
      </div>

      {/* Background Neon Glow */}
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none -z-10">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-[#006666] blur-[120px] opacity-20"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-[#3333FF] blur-[120px] opacity-20"></div>
      </div>

      {/* ========================================== */}
      {/* 🌟 Sticky Header (ปรับระยะกะทัดรัด + เพิ่มความสว่างฟ้อนต์ + ปุ่มวิดีโอสาธิต) */}
      {/* ========================================== */}
      <header className="sticky top-0 z-50 bg-[#001122]/92 backdrop-blur-xl border-b border-[#006666]/40 px-4 sm:px-6 py-3 flex flex-col gap-2.5 shadow-[0_10px_30px_rgba(0,17,34,0.85)]">

        <div className="flex items-center justify-between w-full border-b border-[#006666]/25 pb-2.5 gap-2">
          <div className="h-9 sm:h-11 flex items-center shrink-0">
            <img src="/SMK.png" alt="NiiVaa SMK" className="h-full w-auto object-contain drop-shadow-[0_0_12px_rgba(204,255,255,0.45)]" />
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 flex-wrap justify-end">
            {userEmail && (
              <div className="hidden lg:flex items-center gap-2 bg-[#003366]/50 border border-cyan-400/40 px-3 py-1.5 rounded-full shadow-inner">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
                <span className="text-xs font-bold text-cyan-100">{userEmail}</span>
              </div>
            )}

            {/* 🎬 ปุ่มชมวิดีโอแนะนำสาธิตการใช้งาน (เปิดจอลอยในหน้านี้) */}
            <button
              type="button"
              onClick={handleOpenDemoModal}
              className="flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-400/50 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-md"
              title="ชมวิดีโอแนะนำสาธิตการใช้งานแบบจอลอยตัว"
            >
              <PlayCircle size={15} className="text-amber-300" />
              <span>วิดีโอสาธิต</span>
            </button>
            {/* ✨ ปุ่มเปิดชุดสื่อตัวอย่าง */}
            <button
              type="button"
              onClick={handleOpenSampleModal}
              className="flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/50 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-md"
              title="ดูและคัดลอกชุดสื่อตัวอย่างพร้อมใช้งาน"
            >
              <Sparkles size={15} className="text-emerald-300" />
              <span>ชุดสื่อตัวอย่าง</span>
            </button>
            <Link
              href="/smart-media-dashboard"
              className="flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 bg-[#003366]/50 hover:bg-[#003366]/85 text-[#CCFFFF] border border-cyan-400/40 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-md"
            >
              <LayoutDashboard size={14} className="sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">กลับศูนย์กลาง</span>
            </Link>
            {/* 📚 ปุ่มกลับหน้าชุดสื่อตัวอย่าง */}
            <Link
              href="/playlistdashboard"
              className="flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/50 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-md"
              title="ไปหน้าชุดสื่อตัวอย่าง"
            >
              <Library size={14} className="sm:w-4 sm:h-4 text-emerald-300" />
              <span>กลับหน้าชุดสื่อตัวอย่าง</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 bg-cyan-900/40 hover:bg-cyan-800/70 text-cyan-200 border border-cyan-400/50 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-md"
            >
              <BookOpen size={14} className="sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">คู่มือ</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full">
          <Disc className="w-7 h-7 md:w-9 md:h-9 text-cyan-300 drop-shadow-[0_0_12px_rgba(34,211,238,0.8)] animate-[spin_8s_linear_infinite] shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl md:text-[26px] font-black tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-[#E6FFFF] via-[#7DD3FC] to-[#60A5FA] drop-shadow-[0_0_10px_rgba(56,189,248,0.35)] leading-tight">
              สร้างชุดสื่อ ชุดเพลง ชุดซาวด์ดนตรีคาราโอเกะ
            </h1>
            <p className="text-cyan-300 font-bold tracking-widest uppercase text-[10px] sm:text-xs mt-0.5">
              NiiVaa SmartMedia &amp; Karaoke Control
            </p>
          </div>
        </div>

      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 relative z-10">

        {/* ========================================== */}
        {/* คอลัมน์ซ้าย: ฟอร์มจัดการชุดเพลง (แก้ฟ้อนต์สว่างชัดเจน + ไม่โดน Header บัง) */}
        {/* ========================================== */}
        <div className="lg:col-span-4 xl:col-span-4 order-2 lg:order-1">
          <section id="playlist-form" className="bg-[#003366]/20 backdrop-blur-xl p-6 rounded-[2rem] border border-[#006666]/45 shadow-2xl lg:sticky lg:top-[142px] scroll-mt-40">

            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                {editingId ? (
                  <Pencil className="text-amber-300 w-6 h-6 p-1 bg-amber-500/25 rounded-lg animate-pulse" />
                ) : (
                  <Plus className="text-[#CCFFFF] w-6 h-6 p-1 bg-[#006666]/55 rounded-lg" />
                )}
                <h3 className="text-lg font-black text-white">
                  {editingId ? 'แก้ไขชุดสื่อ' : 'สร้างชุดสื่อใหม่'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideOpen(true)}
                className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-200 bg-cyan-900/45 hover:bg-cyan-800/70 border border-cyan-400/50 px-2.5 py-1.5 rounded-lg transition-all"
              >
                <HelpCircle size={14} /> คู่มือ
              </button>
            </div>

            <form onSubmit={handleCreatePlaylist} className="space-y-4">

              {/* ส่วนบังคับกรอก */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-cyan-200 uppercase tracking-wider px-1 block">
                  ชื่อชุดสื่อ / อัลบั้ม <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ระบุชื่อชุดเพลง..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className={`w-full border p-3.5 rounded-xl outline-none transition-all text-white placeholder:text-slate-400 font-bold text-sm ${editingId
                    ? 'bg-[#001122] border-amber-400 focus:border-amber-300 shadow-[0_0_15px_rgba(234,179,8,0.25)]'
                    : 'bg-[#001122]/85 border-[#006666] focus:border-cyan-300 focus:shadow-[0_0_10px_rgba(34,211,238,0.25)]'
                    }`}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-cyan-200 uppercase tracking-wider px-1 block">
                  เลือกโหมดการเล่น <span className="text-rose-400">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setType('music')}
                    className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border transition-all ${type === 'music'
                      ? 'bg-[#3333FF] text-white border-[#CCFFFF] shadow-[0_0_12px_#3333FF]'
                      : 'bg-[#001122]/60 border-[#006666]/70 text-slate-200 hover:text-white hover:border-cyan-400/70'
                      }`}
                  >
                    <Headphones size={15} /> <span className="text-xs font-bold">สื่อ/เพลงฟัง</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('karaoke')}
                    className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border transition-all ${type === 'karaoke'
                      ? 'bg-[#006666] text-white border-[#CCFFFF] shadow-[0_0_12px_#006666]'
                      : 'bg-[#001122]/60 border-[#006666]/70 text-slate-200 hover:text-white hover:border-cyan-400/70'
                      }`}
                  >
                    <Mic2 size={15} /> <span className="text-xs font-bold">คาราโอเกะ</span>
                  </button>
                </div>
              </div>

              <div className="relative mt-6 bg-[#001122]/50 border border-cyan-500/20 rounded-2xl p-4 pt-6 space-y-4">
                <div className="absolute -top-3 left-3 bg-[#001122] px-3 py-0.5 border border-cyan-400/35 rounded-full">
                  <span className="text-[10px] font-bold text-cyan-200 tracking-wide">
                    ส่วนตกแต่งเพิ่มเติม (หากไม่ระบุ &ldquo;ข้ามได้&rdquo;)
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-cyan-200 uppercase tracking-wider px-1 block">
                    ชื่อป้ายแสดงบนบอร์ด (Banner)
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น NiiVaa Academy..."
                    value={customBanner}
                    onChange={(e) => setCustomBanner(e.target.value)}
                    className="w-full bg-black/40 border border-[#006666]/60 p-3 rounded-xl focus:border-cyan-300 outline-none transition-all placeholder:text-slate-400 text-xs font-bold text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-cyan-200 uppercase tracking-wider px-1 block">
                    รูปภาพโลโก้หน่วยงาน (Logo)
                  </label>
                  <div className="relative flex items-center justify-between p-2 bg-black/40 border border-[#006666]/60 rounded-xl hover:border-cyan-400/70 transition-all">
                    <div className="flex items-center gap-2 overflow-hidden px-2">
                      <Image size={15} className="text-cyan-300 shrink-0" />
                      <span className="text-xs text-slate-200 truncate font-medium">
                        {logoFile ? logoFile.name : logoUrl ? 'มีรูปโลโก้เดิมอยู่' : 'ไม่ได้เลือกรูป (ข้ามได้)'}
                      </span>
                    </div>
                    <label className="shrink-0 bg-cyan-900/50 hover:bg-cyan-800/70 text-cyan-100 border border-cyan-400/50 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors">
                      เลือกรูป
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) setLogoFile(e.target.files[0])
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-black/40 border border-[#006666]/50 rounded-xl gap-2">
                  <span className="text-[11px] font-bold text-slate-100">
                    แสดงป้ายสถาบัน (NiiVaa) เล็กๆ ใต้โลโก้
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNiivaaBadge(!showNiivaaBadge)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-black tracking-widest border transition-all active:scale-95 shrink-0 ${showNiivaaBadge
                      ? 'bg-[#006666] text-white border-[#CCFFFF] shadow-[0_0_10px_rgba(0,102,102,0.7)]'
                      : 'bg-white/5 border-slate-500/60 text-slate-200'
                      }`}
                  >
                    {showNiivaaBadge ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-cyan-200 uppercase tracking-wider px-1 block">
                    คำอธิบายชุดสื่อ (Description)
                  </label>
                  <textarea
                    placeholder="พิมพ์ข้อความช่วยจำลักษณะเด่นของอัลบั้ม (ข้ามได้)"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-black/40 border border-[#006666]/60 p-3 rounded-xl focus:border-cyan-300 h-16 outline-none transition-all text-white placeholder:text-slate-400 text-xs resize-none custom-scrollbar"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className={`flex-1 py-3.5 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all active:scale-95 ${editingId
                    ? 'bg-gradient-to-r from-yellow-600 to-amber-500 hover:shadow-[0_0_20px_rgba(234,179,8,0.45)] border border-amber-300'
                    : 'bg-gradient-to-r from-[#006666] to-[#3333FF] hover:shadow-[0_0_20px_rgba(51,51,255,0.45)] border border-cyan-400/30'
                    }`}
                >
                  {isSaving ? 'SAVING...' : editingId ? 'บันทึกการแก้ไข' : 'สร้างอัลบั้ม'}
                </button>

                {editingId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-5 bg-white/10 border border-white/20 hover:bg-red-500/25 hover:text-red-200 hover:border-red-400/50 rounded-xl font-bold transition-all text-xs text-slate-200 uppercase tracking-wider"
                  >
                    ยกเลิก
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>

        {/* ========================================== */}
        {/* คอลัมน์ขวา: ปุ่ม Play / DJ ชุดสื่อที่เลือก + รายการอัลบั้ม */}
        {/* ========================================== */}
        <div className="lg:col-span-8 xl:col-span-8 flex flex-col order-1 lg:order-2 h-full">

          {/* แถบหัวข้อ + ค้นหา + กรอง + เรียงลำดับ */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5 shrink-0">
              <Music className="w-6 h-6 text-cyan-300" />
              <h3 className="text-xl font-black text-white">
                อัลบั้มในคลัง <span className="text-cyan-300 text-sm ml-1">({filteredPlaylists.length})</span>
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
              <div className="relative w-full sm:w-64 md:w-72">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-cyan-300" />
                <input
                  type="text"
                  placeholder="ค้นหาชื่ออัลบั้ม หรือ รายละเอียด..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#003366]/30 border border-[#006666]/70 rounded-xl py-2 pl-9 pr-3 text-xs text-white focus:outline-none focus:border-cyan-300 transition-colors placeholder:text-slate-300"
                />
              </div>

              <div className="relative w-full sm:w-auto shrink-0">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="w-full sm:w-auto appearance-none bg-[#003366]/40 border border-[#006666]/70 rounded-xl py-2 pl-3 pr-8 text-xs text-white font-bold focus:outline-none focus:border-cyan-300 transition-colors cursor-pointer"
                >
                  <option value="all" className="bg-[#001122] text-white">ทั้งหมด (All)</option>
                  <option value="music" className="bg-[#001122] text-white">สื่อและเพลงฟัง</option>
                  <option value="karaoke" className="bg-[#001122] text-white">คาราโอเกะ</option>
                </select>
                <Filter size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-cyan-300 pointer-events-none" />
              </div>

              <div className="relative w-full sm:w-auto shrink-0">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full sm:w-auto appearance-none bg-[#003366]/40 border border-cyan-500/45 rounded-xl py-2 pl-3 pr-8 text-xs text-white font-bold focus:outline-none focus:border-cyan-300 transition-colors cursor-pointer"
                >
                  <option value="newest" className="bg-[#001122] text-white">🕒 สร้างล่าสุด</option>
                  <option value="oldest" className="bg-[#001122] text-white">⏳ เก่าสุด</option>
                  <option value="name-asc" className="bg-[#001122] text-white">🔤 ชื่อ (ก-ฮ)</option>
                  <option value="name-desc" className="bg-[#001122] text-white">🔠 ชื่อ (ฮ-ก)</option>
                  <option value="tracks-desc" className="bg-[#001122] text-white">🎵 จำนวนเพลงมากสุด</option>
                </select>
                <ArrowUpDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-cyan-300 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* 🎯 แถบปุ่มหลัก: Play เล่นชุดสื่อที่เลือก + DJ จัดการชุดสื่อที่เลือก */}
          <div className="mb-4 p-3.5 rounded-2xl bg-[#003366]/25 border border-cyan-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-cyan-200 uppercase tracking-wider">
                  ชุดสื่อที่เลือกไว้
                </span>
                {isAutoSelectedFirst && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200">
                    อัตโนมัติ (รายการแรก)
                  </span>
                )}
              </div>
              <p className="text-sm font-black text-white truncate mt-0.5">
                {activeTargetPlaylist
                  ? `${activeTargetPlaylist.name} (${activeTargetPlaylist.song_count || 0} เพลง)`
                  : 'ยังไม่มีชุดสื่อในรายการ'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={handlePlaySelected}
                disabled={!activeTargetPlaylist}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(34,211,238,0.3)] transition-all active:scale-95 whitespace-nowrap"
              >
                <Play size={15} className="fill-slate-950" />
                <span>Play เล่นชุดสื่อที่เลือก</span>
              </button>

              <button
                type="button"
                onClick={handleOpenDjSelected}
                disabled={!activeTargetPlaylist}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 disabled:opacity-40 disabled:cursor-not-allowed border border-amber-400/60 text-amber-200 hover:text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(251,191,36,0.2)] transition-all active:scale-95 whitespace-nowrap"
              >
                <Disc3 size={15} className="text-amber-300" />
                <span>DJ จัดการชุดสื่อที่เลือก</span>
              </button>
            </div>
          </div>

          {/* กล่องรายการอัลบั้ม */}
          <div className="bg-[#001122]/40 border border-[#006666]/35 rounded-[2rem] p-4 w-full min-h-[500px] lg:h-[580px] overflow-hidden flex flex-col shrink-0">
            <div className="overflow-y-auto overflow-x-hidden flex-1 custom-scrollbar pr-2">
              <div className="flex flex-col gap-2.5 pb-10">
                {filteredPlaylists.map((item) => {
                  const isSelected = activeTargetPlaylist?.id === item.id
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedPlaylistId(item.id)}
                      className={`group flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-2.5 rounded-2xl border transition-all duration-200 relative shadow-md cursor-pointer ${editingId === item.id
                        ? 'bg-amber-900/25 border-amber-400/70 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                        : isSelected
                          ? 'bg-[#003366]/45 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.22)]'
                          : 'bg-[#003366]/15 hover:bg-[#003366]/35 border-[#006666]/35 hover:border-cyan-400/60'
                        }`}
                    >
                      {/* ไอคอนโหมด + สัญลักษณ์เลือก */}
                      <div
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 shadow-[0_0_8px_rgba(0,102,102,0.4)] relative ${item.type === 'karaoke'
                          ? 'bg-[#002222] border-cyan-400/60'
                          : 'bg-[#001133] border-sky-400/50'
                          }`}
                      >
                        {item.type === 'karaoke' ? (
                          <Mic2 size={15} className="text-cyan-300" />
                        ) : (
                          <Headphones size={15} className="text-sky-300" />
                        )}
                        {isSelected && (
                          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shadow">
                            <Check size={10} strokeWidth={3} />
                          </span>
                        )}
                      </div>

                      {/* ชื่ออัลบั้ม + คำอธิบาย (ปรับสว่างชัดขึ้น) */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-white group-hover:text-[#CCFFFF] transition-colors truncate">
                            {item.name}
                          </h4>
                          {isSelected && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-cyan-400/20 text-cyan-200 border border-cyan-400/40 shrink-0">
                              เลือกอยู่
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-300 truncate mt-0.5">
                          {item.description || (
                            <span className="italic text-slate-400">ไม่มีข้อมูลคำอธิบาย</span>
                          )}
                        </p>
                      </div>

                      {/* ชุดปุ่มจัดการประจำแถว */}
                      <div
                        className="flex items-center justify-end gap-1.5 sm:gap-2 w-full sm:w-auto border-t border-[#006666]/30 sm:border-none pt-2.5 sm:pt-0 shrink-0 flex-wrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setShareModalPlaylist(item)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 ${item.is_public
                            ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60 hover:bg-emerald-500/35 shadow-[0_0_10px_rgba(16,185,129,0.25)]'
                            : 'bg-cyan-500/15 text-cyan-200 border-cyan-400/45 hover:bg-cyan-500/30'
                            }`}
                          title="ตั้งค่าการแชร์สาธารณะ"
                        >
                          <Share2 size={13} />
                          <span>{item.is_public ? (item.share_code || 'แชร์อยู่') : 'แชร์'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleClonePlaylist(item)}
                          className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-300 transition-colors"
                          title="ทำสำเนา (Clone)"
                        >
                          <Copy size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditClick(item)}
                          className={`p-1.5 rounded-lg border transition-colors ${editingId === item.id
                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                            : 'bg-amber-500/15 hover:bg-amber-500/30 border-amber-400/40 text-amber-300'
                            }`}
                          title="แก้ไข"
                        >
                          <Pencil size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeletePlaylist(item.id, item.name)}
                          className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 border border-red-400/40 text-red-300 transition-colors"
                          title="ลบ"
                        >
                          <Trash2 size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => router.push(`/dj/${item.id}`)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/45 hover:bg-amber-500/30 text-amber-200 transition-all font-bold text-[10px] uppercase tracking-wider flex items-center gap-1"
                          title="เปิดหน้า DJ จัดการคิวชุดสื่อนี้"
                        >
                          <SlidersHorizontal size={11} /> DJ
                        </button>

                        <div className="flex items-center gap-1 bg-[#001122] px-2 py-1.5 rounded-lg border border-cyan-500/40 shrink-0 min-w-[3rem] justify-center">
                          <Music size={11} className="text-cyan-300" />
                          <span className="text-[11px] font-bold text-cyan-200">
                            {item.song_count || 0}
                          </span>
                        </div>

                        <Link href={`/playlist/${item.id}?type=${item.type || 'music'}`}>
                          <button
                            type="button"
                            className="w-7 h-7 flex items-center justify-center rounded-lg bg-gradient-to-tr from-[#006666] to-[#3333FF] hover:brightness-125 transition-all text-white shadow-lg shrink-0"
                            title="เปิดหน้าจอเล่นเพลง"
                          >
                            <ArrowRight size={13} />
                          </button>
                        </Link>
                      </div>
                    </div>
                  )
                })}

                {filteredPlaylists.length === 0 && (
                  <div className="py-20 text-center text-cyan-200 font-bold text-sm">
                    ไม่พบอัลบั้มที่ค้นหา หรือตรงกับตัวกรอง
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

      </main>

      <ShareSettingsModal
        isOpen={Boolean(shareModalPlaylist)}
        playlist={shareModalPlaylist}
        onClose={() => setShareModalPlaylist(null)}
        onSaved={(updated) => {
          setPlaylists((prev) =>
            prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p))
          )
        }}
      />
    </div>
  )
}