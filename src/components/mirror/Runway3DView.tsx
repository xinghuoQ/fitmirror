import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Box, ScanLine } from 'lucide-react';
import type { AvatarMorphScales, BodyProfile } from '@/core/sizeEngine';
import type { LightingPresetId } from '@/types/wardrobe';
import {
  GaussianSplatViewport,
  type ExternalSplatAsset,
  type ViewportSnapshotHandle,
} from './GaussianSplatViewport';
import { LaserScanViewport } from './LaserScanViewport';

export type { ExternalSplatAsset };
export type Runway3DHandle = ViewportSnapshotHandle;

interface Runway3DViewProps {
  morphs: AvatarMorphScales;
  bodyProfile: BodyProfile;
  lighting: LightingPresetId;
  studioTheme: 'obsidian' | 'ivory';
  externalSplat?: ExternalSplatAsset | null;
  onChangeLighting: (lighting: LightingPresetId) => void;
  onOpenCompute: () => void;
  onNotify?: (msg: string) => void;
}

type Engine3DTab = '3dgs' | 'scan';

export const Runway3DView = forwardRef<Runway3DHandle, Runway3DViewProps>(
  function Runway3DView(
    {
      morphs,
      bodyProfile,
      lighting,
      studioTheme,
      externalSplat,
      onChangeLighting,
      onOpenCompute,
      onNotify,
    },
    ref
  ) {
    const splatRef = useRef<ViewportSnapshotHandle | null>(null);
    const scanRef = useRef<ViewportSnapshotHandle | null>(null);

    const [activeTab, setActiveTab] = useState<Engine3DTab>(() => {
      const sv = new URLSearchParams(window.location.search).get('view3d');
      return sv === 'scan' ? 'scan' : '3dgs';
    });

    useEffect(() => {
      if (externalSplat) {
        setActiveTab('3dgs');
      }
    }, [externalSplat?.id]);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () =>
        activeTab === '3dgs'
          ? splatRef.current?.captureSnapshot() ?? null
          : scanRef.current?.captureSnapshot() ?? null,
    }));

    const isDark =
      activeTab === '3dgs'
        ? studioTheme === 'obsidian'
        : lighting === 'spotlight' || lighting === 'editorial';
    const pillClass = isDark ? 'glass-pill-dark' : 'glass-pill-light';

    const tabSwitcher = (
      <div className={`flex items-center gap-0.5 rounded-full p-1 shadow-lg ${pillClass}`}>
        <button
          type="button"
          onClick={() => setActiveTab('3dgs')}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
            activeTab === '3dgs'
              ? 'bg-[#D6B485] text-[#11100F]'
              : 'opacity-75 hover:opacity-100'
          }`}
        >
          <Box className="h-3.5 w-3.5" />
          3DGS 空间
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('scan')}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
            activeTab === 'scan'
              ? 'bg-[#D6B485] text-[#11100F]'
              : 'opacity-75 hover:opacity-100'
          }`}
        >
          <ScanLine className="h-3.5 w-3.5" />
          激光量体
        </button>
      </div>
    );

    if (activeTab === '3dgs') {
      return (
        <GaussianSplatViewport
          ref={splatRef}
          studioTheme={studioTheme}
          externalSplat={externalSplat}
          tabSwitcher={tabSwitcher}
          onOpenCompute={onOpenCompute}
          onNotify={onNotify}
        />
      );
    }

    return (
      <LaserScanViewport
        ref={scanRef}
        morphs={morphs}
        bodyProfile={bodyProfile}
        lighting={lighting}
        tabSwitcher={tabSwitcher}
        onChangeLighting={onChangeLighting}
        onNotify={onNotify}
      />
    );
  }
);

export default Runway3DView;
