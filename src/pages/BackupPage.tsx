import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Download,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  formatBackupFilename,
  summarizeDataCounts,
  validateBackupPayload,
  type BackupValidationResult,
} from '../domain/backup';
import { useApp } from '../store/AppContext';

interface BackupPageProps {
  onBack: () => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '未実施';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const BackupPage: React.FC<BackupPageProps> = ({ onBack }) => {
  const { repository, snapshot, reload, notify } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);

  const [pendingFileName, setPendingFileName] = useState<string>('');
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [restoring, setRestoring] = useState(false);

  const currentCounts = useMemo(() => summarizeDataCounts(snapshot), [snapshot]);

  const handleExport = async () => {
    try {
      const payload = await repository.exportBackup();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = formatBackupFilename();
      a.click();
      URL.revokeObjectURL(url);
      await reload();
      notify('JSONバックアップを保存しました', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'バックアップ出力に失敗しました', 'error');
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingFileName(file.name);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = validateBackupPayload(parsed);
      setValidation(result);
    } catch {
      setValidation({
        valid: false,
        errors: ['JSONの解析に失敗しました。ファイルが破損しているか、正しいJSONではありません。'],
      });
    }
    e.target.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!validation?.valid || !validation.payload) return;
    setRestoring(true);
    try {
      await repository.restoreBackup(validation.payload);
      await reload();
      setValidation(null);
      setPendingFileName('');
      notify('バックアップから全データを復元しました', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '復元に失敗しました', 'error');
    } finally {
      setRestoring(false);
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
          <h1 className="text-base font-extrabold text-slate-900">JSONバックアップ・復元</h1>
        </div>
      </header>

      <main className="space-y-4 p-4">
        {/* バックアップ書き出し */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-teal-800">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-sm font-bold">全データをJSONでバックアップ</h2>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            スポット・制覇リスト・訪問履歴・メモ・CSV取り込み履歴・ごみ箱データを含む全データを1つのJSONファイルへ保存します。
          </p>
          <div className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            最終バックアップ日時：
            <span className="font-bold text-slate-900">{formatDateTime(snapshot.lastBackupAt)}</span>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white hover:bg-teal-800"
          >
            <Download className="h-4 w-4" />
            JSONバックアップを保存する
          </button>
        </section>

        {/* バックアップ復元 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">JSONバックアップから復元</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            バックアップファイルを事前に検証し、問題がない場合のみ現在のデータを完全に置き換えます。ファイルが破損している場合は既存データを一切変更しません。
          </p>

          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleSelectRestoreFile}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-100"
          >
            <Upload className="h-4 w-4" />
            バックアップJSONを選択する
          </button>

          {validation && !validation.valid && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <div className="mb-1.5 flex items-center gap-1.5 font-bold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                ファイル検証エラー（既存データは変更されていません）
              </div>
              <div className="mb-1 text-[11px] text-rose-700">対象：{pendingFileName}</div>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                {validation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {validation && validation.valid && validation.counts && validation.payload && (
            <div className="mt-4 space-y-3 rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
              <div className="flex items-start gap-2 text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="text-xs leading-relaxed">
                  <div className="font-bold">現在のデータはバックアップ内容で完全に置き換わります</div>
                  <div className="mt-0.5 text-[11px] text-amber-800">
                    ファイル：{pendingFileName}（出力：{formatDateTime(validation.payload.exportedAt)}）
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-amber-200 bg-white text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-3 py-2">項目</th>
                      <th className="px-3 py-2 text-right">現在</th>
                      <th className="px-3 py-2 text-right">バックアップ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    <tr>
                      <td className="px-3 py-1.5">スポット（有効）</td>
                      <td className="px-3 py-1.5 text-right">{currentCounts.activeSpots}</td>
                      <td className="px-3 py-1.5 text-right font-bold">
                        {validation.counts.activeSpots}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5">制覇リスト（有効）</td>
                      <td className="px-3 py-1.5 text-right">{currentCounts.activeCategories}</td>
                      <td className="px-3 py-1.5 text-right font-bold">
                        {validation.counts.activeCategories}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5">訪問履歴（有効）</td>
                      <td className="px-3 py-1.5 text-right">{currentCounts.activeVisits}</td>
                      <td className="px-3 py-1.5 text-right font-bold">
                        {validation.counts.activeVisits}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5">ごみ箱データ合計</td>
                      <td className="px-3 py-1.5 text-right">
                        {currentCounts.trashedSpots +
                          currentCounts.trashedCategories +
                          currentCounts.trashedVisits}
                      </td>
                      <td className="px-3 py-1.5 text-right font-bold">
                        {validation.counts.trashedSpots +
                          validation.counts.trashedCategories +
                          validation.counts.trashedVisits}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5">CSV取り込み履歴</td>
                      <td className="px-3 py-1.5 text-right">{currentCounts.csvImportBatches}</td>
                      <td className="px-3 py-1.5 text-right font-bold">
                        {validation.counts.csvImportBatches}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={handleExport}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-50"
              >
                <Download className="h-3.5 w-3.5" />
                復元前に今のデータをバックアップ保存する
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setValidation(null);
                    setPendingFileName('');
                  }}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700"
                >
                  キャンセル
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={handleConfirmRestore}
                  className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {restoring ? '復元中...' : '置き換えて復元する'}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
