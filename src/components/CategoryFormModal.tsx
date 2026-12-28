import React, { useEffect, useState } from 'react';
import {
  DEFAULT_MARKER_COLOR,
  DEFAULT_MARKER_ICON,
  encodeCustomEmoji,
  extractCustomEmoji,
  isCustomEmojiIcon,
  MARKER_COLOR_PRESETS,
  MARKER_ICON_PRESETS,
  normalizeHexColor,
  renderMarkerIconInnerHtml,
} from '../data/markerStyles';
import { REGIONS } from '../data/regions';
import type { Category, CategoryType, RegionId } from '../types/models';
import { Modal } from './Modal';

type AreaFilterMode = 'all' | 'regions' | 'prefectures';

interface CategoryFormModalProps {
  open: boolean;
  onClose: () => void;
  editingCategory?: Category | null;
  editingChildIds?: string[];
  individualCategories: Category[];
  onSubmit: (data: {
    name: string;
    type: CategoryType;
    childIndividualIds: string[];
    markerIcon?: string;
    markerColor?: string;
    filterRegions?: RegionId[];
    filterPrefectures?: string[];
  }) => Promise<void>;
}

const EMPTY_IDS: string[] = [];

export const CategoryFormModal: React.FC<CategoryFormModalProps> = ({
  open,
  onClose,
  editingCategory,
  editingChildIds = EMPTY_IDS,
  individualCategories,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>('individual');
  const [childIds, setChildIds] = useState<string[]>([]);
  const [markerIcon, setMarkerIcon] = useState<string>(DEFAULT_MARKER_ICON);
  const [customEmoji, setCustomEmoji] = useState<string>('');
  const [markerColor, setMarkerColor] = useState<string>(DEFAULT_MARKER_COLOR);
  const [areaMode, setAreaMode] = useState<AreaFilterMode>('all');
  const [selectedRegions, setSelectedRegions] = useState<RegionId[]>([]);
  const [selectedPrefs, setSelectedPrefs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const editingId = editingCategory?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCategory) {
      setName(editingCategory.name);
      setType(editingCategory.type);
      setChildIds(editingChildIds);
      const savedIcon = editingCategory.markerIcon ?? DEFAULT_MARKER_ICON;
      setMarkerIcon(savedIcon);
      setCustomEmoji(isCustomEmojiIcon(savedIcon) ? extractCustomEmoji(savedIcon) : '');
      setMarkerColor(normalizeHexColor(editingCategory.markerColor));

      const regions = editingCategory.filterRegions ?? [];
      const prefs = editingCategory.filterPrefectures ?? [];
      setSelectedRegions(regions);
      setSelectedPrefs(prefs);
      if (prefs.length > 0 && regions.length === 0) {
        setAreaMode('prefectures');
      } else if (regions.length > 0) {
        setAreaMode('regions');
      } else {
        setAreaMode('all');
      }
    } else {
      setName('');
      setType('individual');
      setChildIds([]);
      setMarkerIcon(DEFAULT_MARKER_ICON);
      setCustomEmoji('');
      setMarkerColor(DEFAULT_MARKER_COLOR);
      setAreaMode('all');
      setSelectedRegions([]);
      setSelectedPrefs([]);
    }
    // モーダルを開いたタイミングでのみフォームを初期化（入力中の再リセットを防ぐ）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  const toggleChild = (id: string) => {
    setChildIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleRegion = (id: RegionId) => {
    setSelectedRegions((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const togglePref = (pref: string) => {
    setSelectedPrefs((prev) =>
      prev.includes(pref) ? prev.filter((x) => x !== pref) : [...prev, pref],
    );
  };

  const handleCustomEmojiChange = (val: string) => {
    const chars = Array.from(val.trim()).slice(0, 2).join('');
    setCustomEmoji(chars);
    if (chars) {
      setMarkerIcon(encodeCustomEmoji(chars));
    } else if (isCustomEmojiIcon(markerIcon)) {
      setMarkerIcon(DEFAULT_MARKER_ICON);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('リスト名を入力してください。');
      return;
    }
    if (type === 'composite' && childIds.length === 0) {
      setError('複合制覇リストには1つ以上の個別制覇リストを選択してください。');
      return;
    }
    if (type === 'composite' && areaMode === 'regions' && selectedRegions.length === 0) {
      setError('絞り込む地方を1つ以上選択してください（全国の場合は「全国」を選択）。');
      return;
    }
    if (type === 'composite' && areaMode === 'prefectures' && selectedPrefs.length === 0) {
      setError('絞り込む都道府県を1つ以上選択してください（全国の場合は「全国」を選択）。');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        type,
        childIndividualIds: type === 'composite' ? childIds : [],
        markerIcon: type === 'individual' ? markerIcon : undefined,
        markerColor: type === 'individual' ? markerColor : undefined,
        filterRegions:
          type === 'composite' ? (areaMode === 'regions' ? selectedRegions : []) : undefined,
        filterPrefectures:
          type === 'composite' ? (areaMode === 'prefectures' ? selectedPrefs : []) : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  const iconInnerHtml = renderMarkerIconInnerHtml(markerIcon, 17);

  return (
    <Modal
      open={open}
      title={editingCategory ? '制覇リストを編集' : '制覇リストを作成'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {!editingCategory && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">リスト種別</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setType('individual')}
                className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                  type === 'individual'
                    ? 'border-teal-600 bg-teal-50 text-teal-900 ring-1 ring-teal-600'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold">個別制覇リスト</div>
                <div className="mt-0.5 text-[11px] opacity-80">スポットを直接登録</div>
              </button>
              <button
                type="button"
                onClick={() => setType('composite')}
                className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                  type === 'composite'
                    ? 'border-teal-600 bg-teal-50 text-teal-900 ring-1 ring-teal-600'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold">複合制覇リスト</div>
                <div className="mt-0.5 text-[11px] opacity-80">複数リスト統合・エリア絞り</div>
              </button>
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            リスト名 <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              type === 'individual' ? '例：中央競馬場制覇' : '例：近畿限定ギャンブラー'
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            required
          />
        </div>

        {type === 'individual' && (
          <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            {/* ライブプレビュー */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">地図ピンの設定</span>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="spot-pin-wrap">
                    <span
                      className="spot-pin spot-pin--visited"
                      style={{ backgroundColor: markerColor }}
                      dangerouslySetInnerHTML={{ __html: iconInnerHtml }}
                    />
                    <span className="spot-pin-badge">3</span>
                  </span>
                  <span>済</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="spot-pin spot-pin--unvisited"
                    style={{ color: markerColor }}
                    dangerouslySetInnerHTML={{ __html: iconInnerHtml }}
                  />
                  <span>未</span>
                </span>
              </div>
            </div>

            {/* ピンカラー選択 */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                ピンの色
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {MARKER_COLOR_PRESETS.map((c) => {
                  const selected = markerColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      aria-label={`色：${c.label}`}
                      onClick={() => setMarkerColor(c.hex)}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        selected
                          ? 'scale-110 border-slate-900 ring-2 ring-slate-900/20'
                          : 'border-white shadow-xs hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
                <label
                  title="自由な色を選ぶ"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <input
                    type="color"
                    value={markerColor}
                    onChange={(e) => setMarkerColor(e.target.value)}
                    className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span>自由色</span>
                </label>
              </div>
            </div>

            {/* アイコンプリセット選択 */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                マーク（プリセット）
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {MARKER_ICON_PRESETS.map((preset) => {
                  const selected = markerIcon === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setMarkerIcon(preset.id);
                        setCustomEmoji('');
                      }}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-2 text-[10px] transition ${
                        selected
                          ? 'border-teal-600 bg-teal-50 font-bold text-teal-900 ring-1 ring-teal-600'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center"
                        style={{ color: selected ? markerColor : undefined }}
                        dangerouslySetInnerHTML={{
                          __html: renderMarkerIconInnerHtml(preset.id, 18),
                        }}
                      />
                      <span className="max-w-full truncate leading-tight">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 絵文字自由入力 */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                または好きな絵文字を入力（任意）
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customEmoji}
                  onChange={(e) => handleCustomEmojiChange(e.target.value)}
                  placeholder="例：🐴 🏍️ 🚤 🗼 ♨️"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
                {customEmoji && (
                  <button
                    type="button"
                    onClick={() => handleCustomEmojiChange('')}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600"
                  >
                    クリア
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {type === 'composite' && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                統合する個別制覇リスト <span className="text-rose-500">*</span>
              </label>
              {individualCategories.length === 0 ? (
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                  まだ個別制覇リストがありません。先に個別制覇リストを作成してください。
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <label className="flex cursor-pointer items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100/70">
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={
                          individualCategories.length > 0 &&
                          individualCategories.every((cat) => childIds.includes(cat.id))
                        }
                        onChange={() => {
                          const allSelected = individualCategories.every((cat) =>
                            childIds.includes(cat.id),
                          );
                          setChildIds(
                            allSelected ? [] : individualCategories.map((cat) => cat.id),
                          );
                        }}
                        className="h-4 w-4 rounded border-slate-300 accent-teal-600"
                      />
                      <span>すべて選択</span>
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {childIds.length} / {individualCategories.length}
                    </span>
                  </label>
                  <div className="max-h-44 space-y-1 overflow-y-auto p-2">
                    {individualCategories.map((cat) => (
                      <label
                        key={cat.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={childIds.includes(cat.id)}
                          onChange={() => toggleChild(cat.id)}
                          className="h-4 w-4 rounded border-slate-300 accent-teal-600"
                        />
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                          style={{ backgroundColor: normalizeHexColor(cat.markerColor) }}
                          dangerouslySetInnerHTML={{
                            __html: renderMarkerIconInnerHtml(cat.markerIcon, 12),
                          }}
                        />
                        <span className="text-slate-800">{cat.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 対象エリア絞り込み（任意） */}
            <div className="space-y-2.5 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">対象エリア絞り込み（任意）</label>
                {areaMode === 'regions' && selectedRegions.length > 0 && (
                  <span className="text-[11px] font-bold text-indigo-700">
                    {selectedRegions.length}地方 選択中
                  </span>
                )}
                {areaMode === 'prefectures' && selectedPrefs.length > 0 && (
                  <span className="text-[11px] font-bold text-indigo-700">
                    {selectedPrefs.length}都道府県 選択中
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 text-[11px] shadow-2xs">
                {(
                  [
                    ['all', '全国（指定なし）'],
                    ['regions', '9地方で絞る'],
                    ['prefectures', '都道府県で絞る'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAreaMode(mode)}
                    className={`rounded-lg py-1.5 font-bold transition ${
                      areaMode === mode
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {areaMode === 'regions' && (
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {REGIONS.map((region) => {
                    const active = selectedRegions.includes(region.id);
                    return (
                      <button
                        key={region.id}
                        type="button"
                        onClick={() => toggleRegion(region.id)}
                        className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${
                          active
                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {region.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {areaMode === 'prefectures' && (
                <div className="max-h-52 space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5">
                  {REGIONS.map((region) => (
                    <div key={region.id}>
                      <div className="mb-1 text-[10px] font-bold text-slate-400">{region.name}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {region.prefectures.map((pref) => {
                          const active = selectedPrefs.includes(pref);
                          return (
                            <button
                              key={pref}
                              type="button"
                              onClick={() => togglePref(pref)}
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                active
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {pref}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-500">
                ※全国リストをそのまま選び、「近畿」などエリアだけ絞った制覇リストを自動連動で作成できます。
              </p>
            </div>
          </div>
        )}

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            キャンセル
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {submitting ? '保存中...' : editingCategory ? '更新する' : '作成する'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
