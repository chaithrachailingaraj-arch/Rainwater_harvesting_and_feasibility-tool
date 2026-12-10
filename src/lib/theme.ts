import { useEffect, useState } from 'react';

export type RainwiseThemeId =
  | 'coastal-light'
  | 'botanical-light'
  | 'monsoon-dark'
  | 'forest-dark';

export interface ThemeRuntimePalette {
  id: RainwiseThemeId;
  isDark: boolean;
  // Recharts palette
  chartGrid: string;
  chartAxis: string;
  chartTick: string;
  chartLabel: string;
  chartBarPrimary: string;
  chartBarSecondary: string;
  chartLineRain: string;
  chartLineDemand: string;
  chartTooltipBg: string;
  chartTooltipBorder: string;
  chartTooltipText: string;
  // 3D Scene palette
  sceneBg: string;
  sceneFog: string;
  sceneHemiSky: string;
  sceneHemiGround: string;
  sceneFillLight: string;
  sceneGroundFill: string;
  sceneGroundGrid: string;
  scenePlinth: string;
  sceneWall: string;
  sceneLouver: string;
  sceneRain: string;
  sceneWater: string;
  sceneWaterEmissive: string;
  sceneStrainer: string;
  sceneSvgCard: string;
  sceneSvgStroke: string;
  sceneSvgText: string;
}

export const THEME_PALETTES: Record<RainwiseThemeId, ThemeRuntimePalette> = {
  'coastal-light': {
    id: 'coastal-light',
    isDark: false,
    chartGrid: 'rgba(15, 23, 42, 0.09)',
    chartAxis: '#CBD5E1',
    chartTick: '#475569',
    chartLabel: '#334155',
    chartBarPrimary: '#0284C7',
    chartBarSecondary: '#0D9488',
    chartLineRain: '#0F766E',
    chartLineDemand: '#64748B',
    chartTooltipBg: '#FFFFFF',
    chartTooltipBorder: '#CBD5E1',
    chartTooltipText: '#0F172A',
    sceneBg: '#DCE8F2',
    sceneFog: '#DCE8F2',
    sceneHemiSky: '#F0F9FF',
    sceneHemiGround: '#94A3B8',
    sceneFillLight: '#38BDF8',
    sceneGroundFill: '#E2E8F0',
    sceneGroundGrid: 'rgba(15, 23, 42, 0.12)',
    scenePlinth: '#64748B',
    sceneWall: '#F1F5F9',
    sceneLouver: '#475569',
    sceneRain: '#0284C7',
    sceneWater: '#0EA5E9',
    sceneWaterEmissive: '#0284C7',
    sceneStrainer: '#0D9488',
    sceneSvgCard: '#F8FAFC',
    sceneSvgStroke: '#64748B',
    sceneSvgText: '#0F172A',
  },
  'botanical-light': {
    id: 'botanical-light',
    isDark: false,
    chartGrid: 'rgba(28, 25, 23, 0.09)',
    chartAxis: '#D6D3D1',
    chartTick: '#57534E',
    chartLabel: '#44403C',
    chartBarPrimary: '#15803D',
    chartBarSecondary: '#B45309',
    chartLineRain: '#D97706',
    chartLineDemand: '#78716C',
    chartTooltipBg: '#FFFFFF',
    chartTooltipBorder: '#D6D3D1',
    chartTooltipText: '#1C1917',
    sceneBg: '#EAE6DF',
    sceneFog: '#EAE6DF',
    sceneHemiSky: '#FEFCE8',
    sceneHemiGround: '#A8A29E',
    sceneFillLight: '#FDE68A',
    sceneGroundFill: '#E7E5E4',
    sceneGroundGrid: 'rgba(28, 25, 23, 0.12)',
    scenePlinth: '#78716C',
    sceneWall: '#F5F5F4',
    sceneLouver: '#57534E',
    sceneRain: '#0284C7',
    sceneWater: '#0D9488',
    sceneWaterEmissive: '#0F766E',
    sceneStrainer: '#B45309',
    sceneSvgCard: '#FAF8F5',
    sceneSvgStroke: '#78716C',
    sceneSvgText: '#1C1917',
  },
  'monsoon-dark': {
    id: 'monsoon-dark',
    isDark: true,
    chartGrid: 'rgba(148, 163, 184, 0.12)',
    chartAxis: '#334155',
    chartTick: '#94A3B8',
    chartLabel: '#CBD5E1',
    chartBarPrimary: '#22D3EE',
    chartBarSecondary: '#6D28D9',
    chartLineRain: '#A78BFA',
    chartLineDemand: '#94A3B8',
    chartTooltipBg: '#091124',
    chartTooltipBorder: 'rgba(56, 189, 248, 0.35)',
    chartTooltipText: '#F1F5F9',
    sceneBg: '#060B18',
    sceneFog: '#060B18',
    sceneHemiSky: '#67E8F9',
    sceneHemiGround: '#0F172A',
    sceneFillLight: '#8B5CF6',
    sceneGroundFill: '#0F172A',
    sceneGroundGrid: 'rgba(56, 189, 248, 0.14)',
    scenePlinth: '#1E293B',
    sceneWall: '#162038',
    sceneLouver: '#334155',
    sceneRain: '#67E8F9',
    sceneWater: '#06B6D4',
    sceneWaterEmissive: '#0891B2',
    sceneStrainer: '#7C3AED',
    sceneSvgCard: '#0E1730',
    sceneSvgStroke: '#475569',
    sceneSvgText: '#E2E8F0',
  },
  'forest-dark': {
    id: 'forest-dark',
    isDark: true,
    chartGrid: 'rgba(148, 163, 184, 0.12)',
    chartAxis: '#23352D',
    chartTick: '#94A3B8',
    chartLabel: '#CBD5E1',
    chartBarPrimary: '#34D399',
    chartBarSecondary: '#38BDF8',
    chartLineRain: '#38BDF8',
    chartLineDemand: '#94A3B8',
    chartTooltipBg: '#0B1612',
    chartTooltipBorder: 'rgba(52, 211, 153, 0.35)',
    chartTooltipText: '#ECFDF5',
    sceneBg: '#08120E',
    sceneFog: '#08120E',
    sceneHemiSky: '#6EE7B7',
    sceneHemiGround: '#0B1A14',
    sceneFillLight: '#38BDF8',
    sceneGroundFill: '#0E1E17',
    sceneGroundGrid: 'rgba(52, 211, 153, 0.15)',
    scenePlinth: '#1E3229',
    sceneWall: '#152720',
    sceneLouver: '#2E473B',
    sceneRain: '#67E8F9',
    sceneWater: '#10B981',
    sceneWaterEmissive: '#059669',
    sceneStrainer: '#0284C7',
    sceneSvgCard: '#11211A',
    sceneSvgStroke: '#3B5E4F',
    sceneSvgText: '#ECFDF5',
  },
};

export const THEME_OPTIONS: Array<{
  id: RainwiseThemeId;
  name: string;
  mode: 'Light' | 'Dark';
  swatchPrimary: string;
  swatchSecondary: string;
  swatchCanvas: string;
}> = [
  {
    id: 'coastal-light',
    name: 'Coastal Slate Light',
    mode: 'Light',
    swatchCanvas: '#F8FAFC',
    swatchPrimary: '#0284C7',
    swatchSecondary: '#0F766E',
  },
  {
    id: 'botanical-light',
    name: 'Botanical Limestone',
    mode: 'Light',
    swatchCanvas: '#FAF8F5',
    swatchPrimary: '#15803D',
    swatchSecondary: '#B45309',
  },
  {
    id: 'monsoon-dark',
    name: 'Deep Monsoon Obsidian',
    mode: 'Dark',
    swatchCanvas: '#060B18',
    swatchPrimary: '#06B6D4',
    swatchSecondary: '#7C3AED',
  },
  {
    id: 'forest-dark',
    name: 'Midnight Botanical',
    mode: 'Dark',
    swatchCanvas: '#08120E',
    swatchPrimary: '#10B981',
    swatchSecondary: '#0284C7',
  },
];

const THEME_STORAGE_KEY = 'rainwise_preview_theme_v1';

export function applyTheme(themeId: RainwiseThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = themeId;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage errors
  }
}

export function restoreSavedTheme(): RainwiseThemeId {
  if (typeof document === 'undefined') return 'coastal-light';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as RainwiseThemeId | null;
    if (saved && saved in THEME_PALETTES) {
      document.documentElement.dataset.theme = saved;
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return getActiveThemeId();
}

export function getActiveThemeId(): RainwiseThemeId {
  if (typeof document === 'undefined') return 'coastal-light';
  const raw = document.documentElement.dataset.theme as RainwiseThemeId | undefined;
  if (raw && raw in THEME_PALETTES) return raw;
  return 'coastal-light';
}

export function useThemePalette(): ThemeRuntimePalette {
  const [themeId, setThemeId] = useState<RainwiseThemeId>(getActiveThemeId);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setThemeId(getActiveThemeId());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return THEME_PALETTES[themeId];
}
