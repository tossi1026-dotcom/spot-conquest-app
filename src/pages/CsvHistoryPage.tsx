import React, { useMemo } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react';
import { useApp } from '../store/AppContext';
import type { CsvImportBatch } from '../types/models';

interface CsvHistoryPageProps {
  onBack: () => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const CsvHistoryPage: React.FC<CsvHistoryPageProps> = ({ onBack }) => {
  const { repository, snapshot, reload, notify } = useApp();

  const sortedBatches = useMemo(
    () =>
      [...snapshot.csvImportBatches].sort((a, b) => b.importedAt.localeCompare(a.importedAt)),
    [snapshot.csvImportBatches],
  );

  const handleRevert = async (batch: CsvImportBatch) => {
    if (
      !window.confirm(
        `「${batch.fileName}」（${batch.categoryNameSnapshot} への取り込み）を取り消しますか？\n\n・この取り込みで追加されたリスト所属のみを解除します。\n・スポット本体、他リストへの所属、訪問履歴・メモは削除されません。`,
      )
    ) {
      return;
    }
    try {
      const res = await repository.revertCsvImport(batch.id);
      await reload();
      notify(`CSV取り込みを取り消しました（${res.unlinkedCount}件のリスト所属を解除）`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '取り消しに失敗しました', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-lg pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="戻る"
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-base font-extrabold text-slate-900">CSV取り込み履歴</h1>
        </div>
      </header>

      <main className="space-y-3 p-4">
        <p className="rounded-xl bg-slate-100 p-3 text-xs leading-relaxed text-slate-600">
          CSV取り込みを取り消すと、その取り込みで追加したリスト所属のみが一括解除されます。スポット本体や訪問履歴・メモは保護されます。
        </p>

        {sortedBatches.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs text-slate-500">
            CSV取り込み履歴はまだありません。
          </div>
        ) : (
          sortedBatches.map((batch) => {
            const reverted = batch.revertedAt !== null;
            return (
              <div
                key={batch.id}
                className={`rounded-2xl border p-4 shadow-xs ${
                  reverted ? 'border-slate-200 bg-slate-50/70 opacity-80' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {batch.fileName}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      登録先：{batch.categoryNameSnapshot}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {formatDateTime(batch.importedAt)}
                    </div>
                  </div>
                  {reverted ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                      <CheckCircle2 className="h-3 w-3" />
                      取り消し済み
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRevert(batch)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      取り消す
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded bg-teal-50 px-2 py-0.5 font-semibold text-teal-800">
                    所属追加 {batch.linkedCount}件
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                    新規スポット {batch.addedSpotCount}件
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                    既存利用 {batch.reusedSpotCount}件
                  </span>
                  {batch.errorCount > 0 && (
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-rose-700">
                      エラー除外 {batch.errorCount}件
                    </span>
                  )}
                </div>

                {reverted && batch.revertedAt && (
                  <div className="mt-2 text-[11px] text-slate-500">
                    取り消し日時：{formatDateTime(batch.revertedAt)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </main>
    </div>
  );
};
