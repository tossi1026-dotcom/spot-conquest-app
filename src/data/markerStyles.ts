import type { AppDataSnapshot, Category } from '../types/models';

export const DEFAULT_MARKER_ICON = 'pin';
export const DEFAULT_MARKER_COLOR = '#0f766e';

export interface MarkerColorPreset {
  id: string;
  label: string;
  hex: string;
}

export const MARKER_COLOR_PRESETS: readonly MarkerColorPreset[] = [
  { id: 'blue', label: '青', hex: '#2563eb' },
  { id: 'red', label: '赤', hex: '#dc2626' },
  { id: 'black', label: '黒', hex: '#1e293b' },
  { id: 'teal', label: 'ティール', hex: '#0f766e' },
  { id: 'green', label: '緑', hex: '#16a34a' },
  { id: 'orange', label: 'オレンジ', hex: '#ea580c' },
  { id: 'sky', label: '水色', hex: '#0284c7' },
  { id: 'purple', label: '紫', hex: '#7c3aed' },
  { id: 'pink', label: 'ピンク', hex: '#db2777' },
  { id: 'gold', label: 'ゴールド', hex: '#ca8a04' },
] as const;

export interface MarkerIconPreset {
  id: string;
  label: string;
  /** 24x24 viewBox SVG inner markup (uses currentColor so white/colored both render cleanly) */
  svg: string;
}

export const MARKER_ICON_PRESETS: readonly MarkerIconPreset[] = [
  {
    id: 'pin',
    label: '標準ピン',
    svg: '<path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>',
  },
  {
    id: 'horse',
    label: '馬（競馬）',
    svg: '<path fill="currentColor" d="M19.5 6.5c-.6-1.2-1.8-2-3.2-2l-1.3-1.8c-.3-.4-.9-.3-1 .2l-.5 2.1c-2.6.5-4.7 2.2-5.7 4.5L5 11.2c-.8.5-1.3 1.4-1.3 2.4V19h2.2v-3.8l2-.8V19h2.3v-5.2c1.2.3 2.6.2 3.8-.3L15.3 19h2.3l-1-6.5 2.2-1.1c.9-.4 1.4-1.4 1.2-2.4l-.5-2.5zM16 7.5a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8z"/>',
  },
  {
    id: 'bike',
    label: 'バイク（オート）',
    svg: '<path fill="currentColor" d="M19 13.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0 5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 13.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0 5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM14.5 6h-3v2h2.1l1.2 2.2H9.6L7.8 8H5v2h1.8l2 3.5H5.5v2h5.2l2.8-3.8h2.2l1.6 3.1 1.8-.9-2.1-4.1h1.5V8h-2.5l-1.5-2z"/>',
  },
  {
    id: 'boat',
    label: 'ボート（競艇）',
    svg: '<path fill="currentColor" d="M20 14.5 18 9h-4V6h-2v3H8l-2 5.5L3 16l1.5 2.5c1.1.4 2.2.5 3.5.5 1.8 0 3-.6 4-1.2 1 .6 2.2 1.2 4 1.2 1.3 0 2.4-.1 3.5-.5L21 16l-1-1.5zM9.4 11h5.2l1.1 3H8.3l1.1-3z"/>',
  },
  {
    id: 'cycle',
    label: '自転車（競輪）',
    svg: '<path fill="currentColor" d="M5.5 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0 5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm13-5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0 5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM15.5 6h-3v1.8h1.9l.9 2.2h-4.7l-1-2.2H7.5v1.8h1.1l1.7 3.8-1.5 2.1h2.2l1.2-1.7h3.2l1.1 2.2 1.6-.8-2.6-6.2V6z"/>',
  },
  {
    id: 'tower',
    label: 'タワー',
    svg: '<path fill="currentColor" d="M13 2h-2v3.2L9.5 9H8v2h1.2l-1.7 5H6v2h1.2L6 21h2.4l1-3h5.2l1 3H18l-1.2-3H18v-2h-1.5l-1.7-5H16V9h-1.5L13 5.2V2zm-1 7.6 1.1 3.4h-2.2L12 9.6zM10.1 16l.6-1.8h2.6l.6 1.8h-3.8z"/>',
  },
  {
    id: 'medal',
    label: '記念メダル',
    svg: '<path fill="currentColor" d="M7 2h4l1 4-1 2H7L6 6l1-4zm6 0h4l1 4-1 2h-4l-1-2 1-4zm-1 7a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 2.5 1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.3 1.1-2.2z"/>',
  },
  {
    id: 'stadium',
    label: 'スタジアム',
    svg: '<path fill="currentColor" d="M7 5 3 7V3l4 2zm11-2v4l4-2-4-2zm-7-1v4l4-2-4-2zM5 10.04C6.38 10.53 8.77 11 12 11s5.62-.47 7-1.04C19 8.9 15.87 8 12 8s-7 .9-7 2.04zM3 10v8c0 1.66 4.03 3 9 3s9-1.34 9-3v-8c0 1.66-4.03 3-9 3s-9-1.34-9-3zm7 9.85V16h4v3.85c-.65.1-1.32.15-2 .15s-1.35-.05-2-.15z"/>',
  },
  {
    id: 'onsen',
    label: '温泉・サウナ',
    svg: '<path fill="currentColor" d="M8.5 4c-.9 1.1-.9 2.3 0 3.4.6.7.6 1.5 0 2.2l1.4 1.1c1.2-1.4 1.2-3 0-4.4-.5-.6-.5-1.1 0-1.7L8.5 4zm3.5 0c-.9 1.1-.9 2.3 0 3.4.6.7.6 1.5 0 2.2l1.4 1.1c1.2-1.4 1.2-3 0-4.4-.5-.6-.5-1.1 0-1.7L12 4zm3.5 0c-.9 1.1-.9 2.3 0 3.4.6.7.6 1.5 0 2.2l1.4 1.1c1.2-1.4 1.2-3 0-4.4-.5-.6-.5-1.1 0-1.7L15.5 4zM4 13.5c0 3 3.6 5.5 8 5.5s8-2.5 8-5.5c0-1.1-.5-2.1-1.4-2.9l-1.5 1.3c.5.5.9 1 .9 1.6 0 1.7-2.7 3.5-6 3.5s-6-1.8-6-3.5c0-.6.3-1.1.9-1.6L5.4 10.6C4.5 11.4 4 12.4 4 13.5z"/>',
  },
  {
    id: 'castle',
    label: '城',
    svg: '<path fill="currentColor" d="M21 9v2h-2V3h-2v2h-2V3h-2v2h-2V3H9v2H7V3H5v8H3V9H1v12h9v-3c0-1.1.9-2 2-2s2 .9 2 2v3h9V9h-2zm-10 3H9V9h2v3zm4 0h-2V9h2v3z"/>',
  },
  {
    id: 'shrine',
    label: '神社・寺',
    svg: '<path fill="currentColor" d="M3 5c3 .8 6 1.2 9 1.2s6-.4 9-1.2v2.4c-1 .3-2 .5-3 .7V10h2v2h-2v9h-2.5v-9h-7v9H6v-9H4v-2h2V8.1c-1-.2-2-.4-3-.7V5zm5.5 3.4V10h7V8.4c-1.1.1-2.3.2-3.5.2s-2.4-.1-3.5-.2z"/>',
  },
  {
    id: 'mountain',
    label: '山',
    svg: '<path fill="currentColor" d="M14 6 9.8 11.6l2.8 3.7-1.6 1.2L6.5 10.5 2 18h20L14 6z"/>',
  },
  {
    id: 'train',
    label: '駅・鉄道',
    svg: '<path fill="currentColor" d="M12 2c-4 0-8 .5-8 4v9.5C4 17.4 5.6 19 7.5 19L6 20.5v.5h2.2l2-2h3.6l2 2H18v-.5L16.5 19c1.9 0 3.5-1.6 3.5-3.5V6c0-3.5-3.6-4-8-4zM7.5 17a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3.5-7H6V6h5v4zm5.5 7a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm1.5-7h-5V6h5v4z"/>',
  },
  {
    id: 'food',
    label: 'グルメ',
    svg: '<path fill="currentColor" d="M11 9H9V2H7v7H5V2H3v7c0 2.1 1.7 3.8 3.8 4v9h2.4v-9c2.1-.2 3.8-1.9 3.8-4V2h-2v7zm5-3v8h2.5v8H21V2c-2.8 0-5 2.2-5 4z"/>',
  },
  {
    id: 'star',
    label: '星',
    svg: '<path fill="currentColor" d="M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z"/>',
  },
] as const;

const ICON_MAP = new Map<string, MarkerIconPreset>(
  MARKER_ICON_PRESETS.map((preset) => [preset.id, preset]),
);

export function isCustomEmojiIcon(icon?: string): boolean {
  return Boolean(icon && icon.startsWith('emoji:') && icon.slice(6).trim().length > 0);
}

export function extractCustomEmoji(icon?: string): string {
  if (!icon || !icon.startsWith('emoji:')) return '';
  return icon.slice(6).trim();
}

export function encodeCustomEmoji(emoji: string): string {
  return `emoji:${emoji.trim()}`;
}

export function getPresetIcon(icon?: string): MarkerIconPreset {
  if (icon && ICON_MAP.has(icon)) {
    return ICON_MAP.get(icon)!;
  }
  return ICON_MAP.get(DEFAULT_MARKER_ICON)!;
}

export function normalizeHexColor(color?: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) {
    return color;
  }
  return DEFAULT_MARKER_COLOR;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Leafletピンやプレビュー用にアイコンのHTML文字列を生成
 */
export function renderMarkerIconInnerHtml(icon: string | undefined, sizePx = 16): string {
  if (isCustomEmojiIcon(icon)) {
    const emoji = escapeHtml(extractCustomEmoji(icon));
    return `<span style="font-size:${sizePx}px;line-height:1;">${emoji}</span>`;
  }
  const preset = getPresetIcon(icon);
  return `<svg viewBox="0 0 24 24" width="${sizePx}" height="${sizePx}" aria-hidden="true">${preset.svg}</svg>`;
}

export interface ResolvedMarkerStyle {
  icon: string;
  color: string;
  sourceCategoryName?: string;
}

/**
 * スポットの表示に使う地図アイコン・色を解決する
 * - 個別リスト選択中：その個別リストの設定
 * - 複合リスト選択中：その複合リストに属する個別リストのうち、スポットが所属する先頭リストの設定
 * - 全スポット表示中：全有効個別リストのうち、スポットが所属する先頭リストの設定
 */
export function resolveSpotMarkerStyle(
  spotId: string,
  selectedCategoryId: string | 'all',
  snapshot: AppDataSnapshot,
): ResolvedMarkerStyle {
  const activeIndividualSorted = snapshot.categories
    .filter((c) => c.deletedAt === null && c.type === 'individual')
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));

  const activeCategoryMap = new Map<string, Category>(
    snapshot.categories.filter((c) => c.deletedAt === null).map((c) => [c.id, c]),
  );

  const spotCategoryIds = new Set(
    snapshot.categorySpots.filter((cs) => cs.spotId === spotId).map((cs) => cs.categoryId),
  );

  let chosen: Category | undefined;

  if (selectedCategoryId !== 'all') {
    const selected = activeCategoryMap.get(selectedCategoryId);
    if (selected?.type === 'individual') {
      chosen = selected;
    } else if (selected?.type === 'composite') {
      const childIds = new Set(
        snapshot.compositeLinks
          .filter((l) => l.compositeCategoryId === selected.id)
          .map((l) => l.individualCategoryId),
      );
      chosen = activeIndividualSorted.find(
        (cat) => childIds.has(cat.id) && spotCategoryIds.has(cat.id),
      );
    }
  } else {
    chosen = activeIndividualSorted.find((cat) => spotCategoryIds.has(cat.id));
  }

  return {
    icon: chosen?.markerIcon ?? DEFAULT_MARKER_ICON,
    color: normalizeHexColor(chosen?.markerColor),
    sourceCategoryName: chosen?.name,
  };
}
