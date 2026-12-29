import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCw,
  ZoomIn,
} from 'lucide-react';

export interface TurnaroundLook {
  id: string;
  name: string;
  subtitle: string;
  angles: {
    deg: number;
    label: string;
    imageUrl: string;
  }[];
}

interface Turntable360ViewProps {
  looks: readonly TurnaroundLook[];
  activeLookId: string;
  onSelectLook: (id: string) => void;
}

export function Turntable360View({
  looks,
  activeLookId,
  onSelectLook,
}: Turntable360ViewProps) {
  const activeLook = looks.find((l) => l.id === activeLookId) ?? looks[0]!;
  const [angleIdx, setAngleIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [loupeEnabled, setLoupeEnabled] = useState(true);
  const [loupePos, setLoupePos] = useState<{
    x: number;
    y: number;
    pctX: number;
    pctY: number;
    visible: boolean;
  }>({ x: 0, y: 0, pctX: 50, pctY: 50, visible: false });

  const dragStartRef = useRef<{ x: number; startIdx: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAngleIdx(0);
  }, [activeLookId]);

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setAngleIdx((prev) => (prev + 1) % activeLook.angles.length);
    }, 1150);
    return () => window.clearInterval(id);
  }, [autoPlay, activeLook.angles.length]);

  const currentAngle = activeLook.angles[angleIdx] ?? activeLook.angles[0]!;

  const stepAngle = (delta: number) => {
    const n = activeLook.angles.length;
    setAngleIdx((prev) => (prev + delta + n) % n);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setAutoPlay(false);
    dragStartRef.current = { x: e.clientX, startIdx: angleIdx };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const stage = stageRef.current;
    if (stage && loupeEnabled && !dragStartRef.current) {
      const rect = stage.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const inside = x >= 0 && x <= rect.width && y >= 0 && y <= rect.height;
      setLoupePos({
        x,
        y,
        pctX: (x / Math.max(rect.width, 1)) * 100,
        pctY: (y / Math.max(rect.height, 1)) * 100,
        visible: inside,
      });
    }

    const drag = dragStartRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const stepPx = 75;
    const deltaSteps = Math.round(dx / stepPx);
    const n = activeLook.angles.length;
    const nextIdx = (((drag.startIdx + deltaSteps) % n) + n) % n;
    if (nextIdx !== angleIdx) {
      setAngleIdx(nextIdx);
    }
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#F4F0E9] via-[#ECE6DC] to-[#E2DACD] select-none">
      {/* Top Controls: Turnaround Look Selector + Fabric Loupe Toggle */}
      <div className="absolute top-4 right-4 left-4 z-30 flex flex-wrap items-center justify-between gap-2">
        <div className="glass-pill flex items-center gap-1 rounded-full p-1 shadow-sm">
          {looks.map((look) => (
            <button
              key={look.id}
              type="button"
              onClick={() => onSelectLook(look.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                look.id === activeLook.id
                  ? 'bg-[#181614] text-[#F7F4EF]'
                  : 'text-[#5C564F] hover:text-[#181614]'
              }`}
            >
              {look.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLoupeEnabled((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm transition ${
              loupeEnabled
                ? 'bg-[#181614] text-[#D6B485]'
                : 'glass-pill text-[#5C564F]'
            }`}
          >
            <ZoomIn className="h-3.5 w-3.5" />
            2.5× 织物微距镜
          </button>

          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm transition ${
              autoPlay
                ? 'bg-[#C4654A] text-white'
                : 'glass-pill text-[#181614]'
            }`}
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoPlay ? '暂停环拍' : '360° 自动环拍'}
          </button>
        </div>
      </div>

      {/* Main Photorealistic 360° Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragStartRef.current = null;
          setLoupePos((p) => ({ ...p, visible: false }));
        }}
        className="relative aspect-[5/9] h-[82%] max-h-[840px] max-w-[92%] cursor-ew-resize overflow-hidden rounded-3xl bg-[#F4F0E9] shadow-[0_24px_60px_rgba(24,22,20,0.16)] ring-1 ring-black/8"
      >
        {/* Cross-fading Preloaded Angle Frames */}
        {activeLook.angles.map((angle, idx) => (
          <img
            key={`${activeLook.id}-${angle.deg}`}
            src={angle.imageUrl}
            alt={`${activeLook.name} ${angle.label}`}
            draggable={false}
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300 ${
              idx === angleIdx ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}

        {/* Current Angle Luxury Badge */}
        <div className="glass-pill-dark pointer-events-none absolute top-4 left-4 flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium text-[#F7F4EF]">
          <RotateCw className="h-3 w-3 text-[#D6B485]" />
          <span className="font-mono">{currentAngle.deg}°</span>
          <span>{currentAngle.label}</span>
        </div>

        {/* Left / Right Quick Step Chevrons */}
        <button
          type="button"
          aria-label="上一角度"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => stepAngle(-1)}
          className="glass-pill absolute top-1/2 left-3 -translate-y-1/2 rounded-full p-2 text-[#181614] shadow hover:bg-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="下一角度"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => stepAngle(1)}
          className="glass-pill absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-2 text-[#181614] shadow hover:bg-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* 2.5x Luxury Circular Fabric Inspection Loupe */}
        {loupeEnabled && loupePos.visible && !dragStartRef.current && (
          <div
            className="pointer-events-none absolute z-30 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#D6B485] shadow-[0_14px_36px_rgba(0,0,0,0.35)] ring-4 ring-white/40"
            style={{
              left: loupePos.x,
              top: loupePos.y,
              backgroundImage: `url(${currentAngle.imageUrl})`,
              backgroundRepeat: 'no-repeat',
              backgroundSize: '250% 250%',
              backgroundPosition: `${loupePos.pctX}% ${loupePos.pctY}%`,
            }}
          >
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#181614]/80 px-2 py-0.5 font-mono text-[9px] text-[#D6B485]">
              2.5× 织物细节
            </span>
          </div>
        )}
      </div>

      {/* Bottom Angle Compass Pills */}
      <div className="absolute right-4 bottom-4 left-4 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="glass-pill pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-sm">
          {activeLook.angles.map((a, idx) => (
            <button
              key={a.deg}
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setAngleIdx(idx);
              }}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                idx === angleIdx
                  ? 'bg-[#181614] text-[#F7F4EF]'
                  : 'text-[#5C564F] hover:text-[#181614]'
              }`}
            >
              {a.deg}° {a.label}
            </button>
          ))}
        </div>

        <div className="glass-pill hidden items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] text-[#5C564F] sm:flex">
          <RotateCw className="h-3 w-3 text-[#B08A5A]" />
          左右拖拽 360° 实拍环视 · 悬停面料查看 2.5× 微距织纹
        </div>
      </div>
    </div>
  );
}
