import React, { useEffect, useState } from 'react';
import { getTodayDateString } from '../domain/visits';
import type { Visit } from '../types/models';
import { Modal } from './Modal';

interface VisitFormModalProps {
  open: boolean;
  onClose: () => void;
  spotName: string;
  editingVisit?: Visit | null;
  onSubmit: (visitDate: string | null, memo: string) => Promise<void>;
}

export const VisitFormModal: React.FC<VisitFormModalProps> = ({
  open,
  onClose,
  spotName,
  editingVisit,
  onSubmit,
}) => {
  const today = getTodayDateString();
  const [dateUnknown, setDateUnknown] = useState(false);
  const [visitDate, setVisitDate] = useState(today);
  const [memo, setMemo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const editingId = editingVisit?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingVisit) {
      setDateUnknown(editingVisit.visitDate === null);
      setVisitDate(editingVisit.visitDate ?? today);
      setMemo(editingVisit.memo);
    } else {
      setDateUnknown(false);
      setVisitDate(today);
      setMemo('');
    }
    // モーダルを開いたタイミングでのみフォームを初期化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const finalDate = dateUnknown ? null : visitDate;
    if (!dateUnknown && !finalDate) {
      setError('訪問日を選択するか、「日付不明」にチェックを入れてください。');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(finalDate, memo);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={editingVisit ? '訪問履歴を編集' : '訪問履歴を追加'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-600">
          対象スポット：{spotName}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="space-y-2.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={dateUnknown}
              onChange={(e) => setDateUnknown(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-teal-600"
            />
            <span>日付不明として登録する（過去の訪問など）</span>
          </label>

          {!dateUnknown && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                訪問日（本日以前・同日1件まで）
              </label>
              <input
                type="date"
                value={visitDate}
                max={today}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                required={!dateUnknown}
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            訪問メモ（任意）
          </label>
          <textarea
            rows={4}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="例：秋のG1観戦、名物グルメを食べた など"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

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
            {submitting ? '保存中...' : editingVisit ? '更新する' : '登録する'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
