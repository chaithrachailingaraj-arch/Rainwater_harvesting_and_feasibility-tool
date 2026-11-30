import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ROOF_MATERIALS, type RoofMaterialKey } from '../lib/rainwiseMath';
import { RainwiseScene, type CameraPreset } from './three/RainwiseScene';

const TOTAL_DURATION_SEC = 24;

const STAGE_PRESETS: CameraPreset[] = ['roof', 'first_flush', 'tank', 'overview'];

function formatTime(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function RainwaterVisualVideo() {
  const { t } = useLanguage();
  const [roofMaterial, setRoofMaterial] = useState<RoofMaterialKey>('metal_sheet');
  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 0.1;
        return next >= TOTAL_DURATION_SEC ? 0 : next;
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [isPlaying]);

  const stageIdx = Math.min(3, Math.floor(elapsedSec / 6));
  const currentPreset = STAGE_PRESETS[stageIdx];
  const currentChapter = t.video3d.chapters[stageIdx];

  const tankFillRatio = Math.min(0.92, Math.max(0.12, 0.14 + (elapsedSec / TOTAL_DURATION_SEC) * 0.76));
  const rainIntensity =
    stageIdx === 0 ? 0.92 : stageIdx === 1 ? 0.85 : stageIdx === 2 ? 0.72 : 0.45;
  const tankPctDisplay = Math.round(tankFillRatio * 100);
  const rainDisplayPct = Math.round(rainIntensity * 100);

  const handleSelectStage = (idx: number) => {
    setElapsedSec(idx * 6 + 0.05);
    setIsPlaying(true);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    setElapsedSec(Number(e.target.value));
  };

  const handleReplay = () => {
    setElapsedSec(0);
    setIsPlaying(true);
  };

  return (
    <div
      id="visual-video"
      aria-label={t.video3d.title}
      className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0E1730] overflow-hidden flex-1"
    >
      {/* Top Info + Roof Finish Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#091124] px-4 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-violet-300">{t.video3d.kicker}</p>
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-50 truncate">
            {t.video3d.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
          <div className="hidden sm:flex items-center gap-3">
            <span>
              <span className="text-slate-400">{t.video3d.liveRainLabel}: </span>
              <span className="font-mono-tabular font-semibold text-cyan-300">{rainDisplayPct}%</span>
            </span>
            <span>
              <span className="text-slate-400">{t.video3d.liveTankLabel}: </span>
              <span className="font-mono-tabular font-semibold text-violet-300">{tankPctDisplay}%</span>
            </span>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-slate-300">
            <span className="sr-only">{t.scene3d.roofFinish}</span>
            <select
              aria-label={t.scene3d.roofFinish}
              value={roofMaterial}
              onChange={(e) => setRoofMaterial(e.target.value as RoofMaterialKey)}
              className="rounded-md border border-slate-700 bg-[#0E1730] px-2.5 py-1 text-xs text-slate-100 focus:border-cyan-400"
            >
              {(Object.keys(ROOF_MATERIALS) as RoofMaterialKey[]).map((key) => (
                <option key={key} value={key}>
                  {t.common.roofMaterials[key].shortLabel} ({ROOF_MATERIALS[key].runoff_coefficient})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Unified 3D Cinema Viewport */}
      <div className="relative flex-1 bg-[#060B18] min-h-[340px] sm:min-h-[390px]">
        <RainwiseScene
          roofMaterial={roofMaterial}
          rainIntensity={rainIntensity}
          tankFillRatio={tankFillRatio}
          controlledPreset={currentPreset}
          showControlsDock={false}
          className="h-[340px] sm:h-[390px] w-full border-0 rounded-none"
        />

        {/* Synchronized Stage Subtitle Overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-4">
          <div className="max-w-xl rounded-lg border border-slate-700/80 bg-[#060B18]/92 px-3.5 py-2 text-center shadow-xl">
            <p className="text-[11px] font-semibold text-cyan-300">
              {t.video3d.stagePrefix} {stageIdx + 1}/4 · {currentChapter.title}
            </p>
            <p className="mt-0.5 text-xs leading-snug text-slate-100">
              {currentChapter.caption}
            </p>
          </div>
        </div>
      </div>

      {/* Video Transport Controls & Timeline Scrubber */}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-800 bg-[#091124] px-4 py-2.5">
        <button
          type="button"
          onClick={() => setIsPlaying((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {isPlaying ? t.video3d.pause : t.video3d.play}
        </button>

        <button
          type="button"
          onClick={handleReplay}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0E1730] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t.video3d.replay}
        </button>

        <div className="flex flex-1 items-center gap-2 min-w-[140px]">
          <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
            {formatTime(elapsedSec)}
          </span>
          <input
            type="range"
            aria-label={t.video3d.title}
            min={0}
            max={TOTAL_DURATION_SEC - 0.1}
            step={0.1}
            value={elapsedSec}
            onChange={handleScrub}
            className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
          />
          <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
            {formatTime(TOTAL_DURATION_SEC)}
          </span>
        </div>
      </div>

      {/* 4 Compact Stage Jump Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-slate-800/90 bg-[#0B1328] divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80">
        {t.video3d.chapters.map((chapter, idx) => {
          const active = idx === stageIdx;
          return (
            <button
              key={chapter.title}
              type="button"
              onClick={() => handleSelectStage(idx)}
              className={`px-3 py-2 text-left transition-colors ${
                active
                  ? 'bg-[#0E1730] text-cyan-300'
                  : 'text-slate-400 hover:bg-[#0E1730]/60 hover:text-slate-200'
              }`}
            >
              <span className="block text-[11px] font-semibold truncate">{chapter.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
