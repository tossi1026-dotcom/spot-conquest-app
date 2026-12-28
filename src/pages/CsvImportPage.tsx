import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import type { CsvImportActionItem } from '../db/repository';
import {
  analyzeCsvImport,
  getSampleCsvContent,
  type CsvAnalysisResult,
  type CsvAnalyzedRow,
} from '../domain/csv';
import { useApp } from '../store/AppContext';
import type { CsvImportBatch } from '../types/models';

interface CsvImportPageProps {
  initialCategoryId?: string;
  onBack: () => void;
  onGoHistory: () => void;
  onOpenList: (categoryId: string) => void;
}

interface RowDecision {
  action: 'new' | 'reuse' | 'skip';
  existingSpotId?: string;
}

export const CsvImportPage: React.FC<CsvImportPageProps> = ({
  initialCategoryId,
  onBack,
  onGoHistory,
  onOpenList,
}) => {
  const { repository, snapshot, activeSpots, activeIndividualCategories, reload, notify } =
    useApp();

  const [categoryId, setCategoryId] = useState<string>(
    initialCategoryId ?? activeIndividualCategories[0]?.id ?? '',
  );
  const [fileName, setFileName] = useState<string>('');
  const [analysis, setAnalysis] = useState<CsvAnalysisResult | null>(null);
  const [decisions, setDecisions] = useState<Record<number, RowDecision>>({});
  const [submitting, setSubmitting] = useState(false);
  const [completedBatch, setCompletedBatch] = useState<CsvImportBatch | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingCategorySpotIds = useMemo(() => {
    return new Set(
      snapshot.categorySpots.filter((cs) => cs.categoryId === categoryId).map((cs) => cs.spotId),
    );
  }, [snapshot.categorySpots, categoryId]);

  const handleDownloadSample = () => {
    const csv = getSampleCsvContent();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spot-sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!categoryId) {
      notify('先に登録先の個別制覇リストを選択してください', 'error');
      return;
    }

    const text = await file.text();
    const result = analyzeCsvImport(text, activeSpots, existingCategorySpotIds);
    const initialDecisions: Record<number, RowDecision> = {};
    for (const row of result.validRows) {
      initialDecisions[row.rowNumber] = {
        action: row.defaultAction,
        existingSpotId: row.matchedSpot?.id ?? row.candidates[0]?.spot.id,
      };
    }

    setFileName(file.name);
    setAnalysis(result);
    setDecisions(initialDecisions);
    setCompletedBatch(null);
    e.target.value = '';
  };

  const updateDecision = (rowNumber: number, next: RowDecision) => {
    setDecisions((prev) => ({ ...prev, [rowNumber]: next }));
  };

  const actionableCount = useMemo(() => {
    if (!analysis) return 0;
    return analysis.validRows.filter((r) => (decisions[r.rowNumber]?.action ?? 'skip') !== 'skip')
      .length;
  }, [analysis, decisions]);

  const handleExecuteImport = async () => {
    if (!analysis || !categoryId) return;
    setSubmitting(true);
    try {
      const items: CsvImportActionItem[] = analysis.validRows.map((row) => {
        const dec = decisions[row.rowNumber] ?? { action: row.defaultAction };
        if (dec.action === 'reuse' && dec.existingSpotId) {
          return { action: 'reuse', existingSpotId: dec.existingSpotId };
        }
        if (dec.action === 'new') {
          return {
            action: 'new',
            spotInput: {
              name: row.name,
              latitude: row.latitude,
              longitude: row.longitude,
              prefecture: row.prefecture,
            },
          };
        }
        return { action: 'skip' };
      });

      const batch = await repository.executeCsvImport(
        categoryId,
        fileName || 'import.csv',
        items,
        analysis.errors.length,
      );
      await reload();
      setCompletedBatch(batch);
      setAnalysis(null);
      notify(`CSV登録が完了しました（リストへ${batch.linkedCount}件追加）`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'CSV登録に失敗しました', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBadge = (row: CsvAnalyzedRow) => {
    switch (row.status) {
      case 'new':
        return (
          <span className="rounded bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
            新規登録
          </span>
        );
      case 'exact_match':
        return (
          <span className="rounded bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
            既存スポット利用
          </span>
        );
      case 'already_linked':
        return (
          <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
            登録済み
          </span>
        );
      case 'same_name_diff_location':
        return (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
            要確認：同名別座標
          </span>
        );
      case 'near_location_diff_name':
        return (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
            要確認：近接200m以内
          </span>
        );
      case 'csv_internal_duplicate':
        return (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
            要確認：CSV内重複
          </span>
        );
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
          <h1 className="text-base font-extrabold text-slate-900">CSV一括登録</h1>
        </div>
      </header>

      <main className="space-y-4 p-4">
        {completedBatch && (
          <section className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
            <div className="flex items-center gap-2 text-teal-800">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="text-sm font-bold">CSV一括登録が完了しました</h2>
            </div>
            <ul className="mt-2.5 space-y-1 text-xs text-teal-900">
              <li>対象リスト：{completedBatch.categoryNameSnapshot}</li>
              <li>リストへ追加（紐付け）：{completedBatch.linkedCount}件</li>
              <li>新規スポット作成：{completedBatch.addedSpotCount}件</li>
              <li>既存スポット再利用：{completedBatch.reusedSpotCount}件</li>
              <li>登録済みスキップ：{completedBatch.skippedAlreadyLinkedCount}件</li>
              <li>エラー除外行：{completedBatch.errorCount}件</li>
            </ul>
            <div className="mt-3.5 flex gap-2">
              <button
                type="button"
                onClick={() => onOpenList(completedBatch.categoryId)}
                className="flex-1 rounded-xl bg-teal-700 py-2 text-xs font-bold text-white"
              >
                リストを見る
              </button>
              <button
                type="button"
                onClick={onGoHistory}
                className="flex-1 rounded-xl border border-teal-300 bg-white py-2 text-xs font-bold text-teal-800"
              >
                取り込み履歴（取り消し）
              </button>
            </div>
          </section>
        )}

        {/* Step 1 & 2: 登録先リスト選択とCSV選択 */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              1. 登録先の個別制覇リストを選択
            </label>
            {activeIndividualCategories.length === 0 ? (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                個別制覇リストがまだありません。先に「リスト」タブから個別制覇リストを作成してください。
              </p>
            ) : (
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setAnalysis(null);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-teal-600 focus:outline-none"
              >
                {activeIndividualCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                2. CSVファイルを選択（UTF-8）
              </span>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                サンプルCSV
              </button>
            </div>

            <div className="mb-3 rounded-xl bg-slate-50 p-3 font-mono text-[11px] text-slate-600">
              スポット名,緯度,経度,都道府県
              <br />
              東京競馬場,35.6628,139.4857,東京都
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              disabled={!categoryId}
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-teal-300 bg-teal-50/40 px-4 py-4 text-sm font-bold text-teal-800 hover:bg-teal-50 disabled:opacity-40"
            >
              <Upload className="h-4 w-4" />
              {fileName ? `別のCSVを選択（現在：${fileName}）` : 'CSVファイルを読み込む'}
            </button>
          </div>
        </section>

        {/* Step 3〜6: プレビューと重複確認 */}
        {analysis && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-2.5 flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-teal-700" />
                <h2 className="text-sm font-bold text-slate-900">取り込みプレビュー（{fileName}）</h2>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-teal-50 p-2.5 text-center">
                  <div className="text-[10px] text-teal-700">新規登録</div>
                  <div className="text-base font-extrabold text-teal-900">
                    {analysis.summary.newCount}
                  </div>
                </div>
                <div className="rounded-xl bg-sky-50 p-2.5 text-center">
                  <div className="text-[10px] text-sky-700">既存利用</div>
                  <div className="text-base font-extrabold text-sky-900">
                    {analysis.summary.exactMatchCount}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 p-2.5 text-center">
                  <div className="text-[10px] text-amber-800">要確認</div>
                  <div className="text-base font-extrabold text-amber-900">
                    {analysis.summary.needsReviewCount}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-50 p-2.5 text-center">
                  <div className="text-[10px] text-rose-700">エラー除外</div>
                  <div className="text-base font-extrabold text-rose-900">
                    {analysis.summary.errorCount}
                  </div>
                </div>
              </div>
              {analysis.summary.alreadyLinkedCount > 0 && (
                <p className="mt-2 text-[11px] text-slate-500">
                  ※このリストに登録済みのスポット {analysis.summary.alreadyLinkedCount}
                  件は自動でスキップされます。
                </p>
              )}
            </div>

            {/* エラー行一覧 */}
            {analysis.errors.length > 0 && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-rose-800">
                  <AlertCircle className="h-4 w-4" />
                  エラー行（{analysis.errors.length}件：登録されません）
                </div>
                <div className="max-h-52 space-y-2 overflow-y-auto">
                  {analysis.errors.map((err) => (
                    <div
                      key={err.rowNumber}
                      className="rounded-xl border border-rose-200 bg-white p-2.5 text-xs"
                    >
                      <div className="font-bold text-rose-700">{err.rowNumber}行目</div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                        {err.rawLine}
                      </div>
                      <ul className="mt-1 list-disc pl-4 text-[11px] text-rose-700">
                        {err.reasons.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 正常・要確認行一覧 */}
            {analysis.validRows.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="px-1 text-xs font-bold text-slate-700">
                  登録対象データ（{analysis.validRows.length}件）
                </h3>
                {analysis.validRows.map((row) => {
                  const dec = decisions[row.rowNumber] ?? { action: row.defaultAction };
                  const isReview =
                    row.status === 'same_name_diff_location' ||
                    row.status === 'near_location_diff_name' ||
                    row.status === 'csv_internal_duplicate';

                  return (
                    <div
                      key={row.rowNumber}
                      className={`rounded-2xl border p-3.5 text-xs ${
                        isReview
                          ? 'border-amber-300 bg-amber-50/50'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {row.rowNumber}行目：{row.name}
                        </span>
                        {renderStatusBadge(row)}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {row.prefecture}（{row.latitude}, {row.longitude}）
                      </div>
                      <div className="mt-1 flex items-start gap-1 text-[11px] text-slate-600">
                        {isReview && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />}
                        <span>{row.reasonText}</span>
                      </div>

                      {isReview && (
                        <div className="mt-2.5 space-y-2 rounded-xl border border-amber-200 bg-white p-2.5">
                          {row.candidates.length > 0 && (
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                候補の既存スポット
                              </label>
                              <select
                                value={dec.existingSpotId ?? row.candidates[0].spot.id}
                                onChange={(e) =>
                                  updateDecision(row.rowNumber, {
                                    ...dec,
                                    existingSpotId: e.target.value,
                                  })
                                }
                                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[11px]"
                              >
                                {row.candidates.map((c) => (
                                  <option key={c.spot.id} value={c.spot.id}>
                                    {c.reason}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-1.5">
                            {row.candidates.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDecision(row.rowNumber, {
                                    action: 'reuse',
                                    existingSpotId:
                                      dec.existingSpotId ?? row.candidates[0].spot.id,
                                  })
                                }
                                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                                  dec.action === 'reuse'
                                    ? 'bg-sky-600 text-white'
                                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                                }`}
                              >
                                既存スポットを利用
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                updateDecision(row.rowNumber, {
                                  ...dec,
                                  action: 'new',
                                })
                              }
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                                dec.action === 'new'
                                  ? 'bg-teal-700 text-white'
                                  : 'border border-slate-200 bg-slate-50 text-slate-700'
                              }`}
                            >
                              新規として登録
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateDecision(row.rowNumber, {
                                  ...dec,
                                  action: 'skip',
                                })
                              }
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                                dec.action === 'skip'
                                  ? 'bg-slate-600 text-white'
                                  : 'border border-slate-200 bg-slate-50 text-slate-700'
                              }`}
                            >
                              スキップ
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={submitting || actionableCount === 0}
              onClick={handleExecuteImport}
              className="w-full rounded-2xl bg-teal-700 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-teal-800 disabled:opacity-40"
            >
              {submitting
                ? '登録中...'
                : `正常な ${actionableCount} 件を登録する（エラー行は除外）`}
            </button>
          </section>
        )}
      </main>
    </div>
  );
};
