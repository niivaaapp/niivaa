'use client';

import React, { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  QrCode,
  Copy,
  Check,
  Download,
  ExternalLink,
  Mic2,
  MessageSquareText,
  Sparkles,
} from 'lucide-react';

interface GuestQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  playlistId: string;
  playlistName?: string;
}

type QrMode = 'both' | 'song' | 'message';

export default function GuestQrModal({
  isOpen,
  onClose,
  playlistId,
  playlistName,
}: GuestQrModalProps) {
  const [qrMode, setQrMode] = useState<QrMode>('both');
  const [baseUrl, setBaseUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const qrWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const cleanBase = baseUrl.replace(/\/+$/, '');
  const querySuffix = qrMode === 'both' ? '' : `?tab=${qrMode}`;
  const guestUrl = `${cleanBase}/guest/${playlistId}${querySuffix}`;
  const isLocalhost = cleanBase.includes('localhost') || cleanBase.includes('127.0.0.1');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(guestUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert(`คัดลอกลิงก์นี้:\n${guestUrl}`);
    }
  };

  const handleDownloadPng = () => {
    const svg = qrWrapRef.current?.querySelector('svg');
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const padding = 48;
      const footerH = 72;
      canvas.width = img.width + padding * 2;
      canvas.height = img.height + padding * 2 + footerH;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // พื้นหลังสีขาวสะอาดสำหรับปริ้นต์ติดโต๊ะ
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, padding, padding);

      ctx.fillStyle = '#0a1128';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      const label =
        qrMode === 'song'
          ? 'สแกนเพื่อขอเพลงเข้าคิว'
          : qrMode === 'message'
          ? 'สแกนเพื่อส่งข้อความขึ้นจอ'
          : 'สแกนขอเพลง & ส่งข้อความขึ้นจอ';
      ctx.fillText(label, canvas.width / 2, img.height + padding + 32);

      if (playlistName) {
        ctx.fillStyle = '#0e7490';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(playlistName.slice(0, 36), canvas.width / 2, img.height + padding + 58);
      }

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `niivaa-qr-${qrMode}-${playlistId.slice(0, 8)}.png`;
      a.click();
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div
      className="fixed inset-0 z-[10010] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#0a1128] border border-cyan-400/50 rounded-3xl w-full max-w-md p-6 text-white shadow-[0_0_40px_rgba(34,211,238,0.22)] relative animate-in fade-in zoom-in-95 duration-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300">
              <QrCode size={22} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">
                QR ขอเพลง &amp; ส่งข้อความขึ้นจอ
              </h3>
              <p className="text-[11px] text-cyan-300/80 line-clamp-1">
                {playlistName || 'NiiVaa SmartMedia Live Room'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-gray-300 hover:text-red-300 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* ตัวเลือกประเภท QR */}
        <div className="grid grid-cols-3 gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setQrMode('both')}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
              qrMode === 'both'
                ? 'bg-cyan-500 text-black shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Sparkles size={13} />
            <span>รวม 2 อย่าง</span>
          </button>
          <button
            type="button"
            onClick={() => setQrMode('song')}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
              qrMode === 'song'
                ? 'bg-amber-400 text-black shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Mic2 size={13} />
            <span>ขอเพลง</span>
          </button>
          <button
            type="button"
            onClick={() => setQrMode('message')}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
              qrMode === 'message'
                ? 'bg-emerald-400 text-black shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <MessageSquareText size={13} />
            <span>ส่งข้อความ</span>
          </button>
        </div>

        {/* กรอบแสดง QR Code */}
        <div className="flex flex-col items-center justify-center gap-2 py-2">
          <div
            ref={qrWrapRef}
            className="bg-white p-4 rounded-2xl border-4 border-cyan-400/70 shadow-[0_0_25px_rgba(34,211,238,0.28)]"
          >
            <QRCodeSVG
              value={guestUrl}
              size={200}
              level="M"
              bgColor="#ffffff"
              fgColor="#0a1128"
            />
          </div>
          <p className="text-[11px] text-amber-300 font-bold text-center">
            {qrMode === 'song'
              ? 'สแกนด้วยกล้องมือถือเพื่อส่งเพลงเข้าคิวทันที'
              : qrMode === 'message'
              ? 'สแกนด้วยกล้องมือถือเพื่อส่งข้อความขึ้นแถบวิ่งบนจอ'
              : 'สแกนได้ทุกเครื่อง ไม่ต้องล็อกอิน เลือกขอเพลงหรือส่งข้อความได้เลย'}
          </p>
        </div>

        {/* แจ้งเตือนกรณีทดสอบบน localhost */}
        {isLocalhost && (
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/40 text-[10px] text-amber-200 leading-relaxed">
            ขณะนี้ใช้ <b>localhost</b> มือถือจะสแกนเข้าไม่ได้ครับ หากต้องการเทสจากมือถือในวง Wi-Fi เดียวกัน ให้เปลี่ยนช่อง URL ด้านล่างเป็น IP เครื่องคอม (เช่น <code className="text-white">http://192.168.1.xx:3000</code>) หรือใช้งานจริงผ่าน <code className="text-white">https://niivaa.com</code>
          </div>
        )}

        {/* ช่องแก้ Base URL / คัดลอกลิงก์ */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-gray-300 uppercase tracking-wider">
            Base URL (แก้ไขได้สำหรับทดสอบวง LAN / Wi-Fi)
          </label>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://niivaa.com"
            className="w-full bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-cyan-200 outline-none font-mono"
          />
        </div>

        {/* ปุ่มคำสั่ง */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="py-2.5 px-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="py-2.5 px-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-black text-xs font-black flex items-center justify-center gap-1.5 transition-all"
          >
            <Download size={14} />
            <span>บันทึก PNG</span>
          </button>

          <a
            href={guestUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="py-2.5 px-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black flex items-center justify-center gap-1.5 transition-all"
          >
            <ExternalLink size={14} />
            <span>เปิดหน้าทดสอบ</span>
          </a>
        </div>
      </div>
    </div>
  );
}