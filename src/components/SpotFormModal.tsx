import React, { useEffect, useState } from 'react';
import { ALL_PREFECTURES } from '../data/regions';
import type { Category, Spot } from '../types/models';
import { Modal } from './Modal';

interface SpotFormModalProps {
  open: boolean;
  onClose: () => void;
  editingSpot?: Spot | null;
  individualCategories: Category[];
  defaultCategoryIds?: string[];
  onSubmit: (
    data: { name: string; latitude: number; longitude: number; prefecture: string },
    selectedCategoryIds: string[],
  ) => Promise<void>;
}

const EMPTY_IDS: string[] = [];

export const SpotFormModal: React.FC<SpotFormModalProps> = ({
  open,
  onClose,
  editingSpot,
  individualCategories,
  defaultCategoryIds = EMPTY_IDS,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [prefecture, setPrefecture] = useState('東京都');
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const editingId = editingSpot?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingSpot) {
      setName(editingSpot.name);
      setLatitude(String(editingSpot.latitude));
      setLongitude(String(editingSpot.longitude));
      setPrefecture(editingSpot.prefecture);
      setSelectedCatIds(defaultCategoryIds);
    } else {
      setName('');
      setLatitude('');
      setLongitude('');
      setPrefecture('東京都');
      setSelectedCatIds(defaultCategoryIds);
    }
    // モーダルを開いたタイミングでのみフォームを初期化（入力中の再リセットを防ぐ）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  const toggleCat = (id: string) => {
    setSelectedCatIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const lat = Number(latitude.trim());
    const lng = Number(longitude.trim());
    if (!name.trim()) {
      setError('スポット名を入力してください。');
      return;
    }
    if (!latitude.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      setError('緯度は -90 〜 90 の数値で入力してください。');
      return;
    }
    if (!longitude.trim() || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setError('経度は -180 〜 180 の数値で入力してください。');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(
        { name: name.trim(), latitude: lat, longitude: lng, prefecture },
        selectedCatIds,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} title={editingSpot ? 'スポットを編集' : 'スポットを新規登録'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            スポット名 <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例：東京競馬場"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            都道府県 <span className="text-rose-500">*</span>
          </label>
          <select
            value={prefecture}
            onChange={(e) => setPrefecture(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            {ALL_PREFECTURES.map((pref) => (
              <option key={pref} value={pref}>
                {pref}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              緯度 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="例：35.6628"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              経度 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="例：139.4857"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              required
            />
          </div>
        </div>

        {!editingSpot && individualCategories.length > 0 && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              所属させる個別制覇リスト（任意・複数選択可）
            </label>
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
              {individualCategories.map((cat) => (
                <label
                  key={cat.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedCatIds.includes(cat.id)}
                    onChange={() => toggleCat(cat.id)}
                    className="h-4 w-4 rounded border-slate-300 accent-teal-600"
                  />
                  <span className="text-slate-800">{cat.name}</span>
                </label>
              ))}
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
            {submitting ? '保存中...' : editingSpot ? '更新する' : '登録する'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
