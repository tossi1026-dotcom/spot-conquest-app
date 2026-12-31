import React from 'react';
import {
  ChevronRight,
  DatabaseBackup,
  FileSpreadsheet,
  History,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useApp } from '../store/AppContext';

interface AdminPageProps {
  onGoTitles: () => void;
  onGoCsvImport: () => void;
  onGoCsvHistory: () => void;
  onGoTrash: () => void;
  onGoBackup: () => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '未実施';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  onGoTitles,
  onGoCsvImport,
  onGoCsvHistory,
  onGoTrash,
  onGoBackup,
}) => {
  const { snapshot, titles, trashCount } = useApp();

  const activeBatchesCount = snapshot.csvImportBatches.filter((b) => b.revertedAt === null).length;

  return (
    <div className="mx-auto max-w-lg pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 py-3.5 backdrop-blur">
        <h1 className="text-lg font-extrabold text-slate-900">管理・データ</h1>
        <p className="text-[11px] text-slate-500">CSV一括登録・ごみ箱・JSONバックアップ</p>
      </header>

      <main className="space-y-4 p-4">
        {/* 最終バックアップ案内カード */}
        <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-teal-900">端末内データ保護（IndexedDB）</div>
              <div className="mt-1 text-xs text-teal-800">
                最終バックアップ：
                <span className="font-bold">{formatDateTime(snapshot.lastBackupAt)}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-teal-700/90">
                ブラウザのデータ削除や機種変更に備え、定期的な JSON バックアップ保存をおすすめします。
              </p>
            </div>
          </div>
        </section>

        {/* メニューリスト */}
        <section className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <button
            type="button"
            onClick={onGoTitles}
            className="flex w-full items-center gap-3.5 px-4 py-4 text-left hover:bg-slate-50"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">称号コレクション</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  {titles.totalUnlockedCount}個獲得
                </span>
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                獲得したスポット常連・リスト制覇・現地やり込み称号の一覧
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-300" />
          </button>

          <button
            type="button"
            onClick={onGoCsvImport}
            className="flex w-full items-center gap-3.5 px-4 py-4 text-left hover:bg-slate-50"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900">CSV一括登録</div>
              <div className="mt-0.5 text-xs text-slate-500">
                個別制覇リストを指定してスポットを一括取り込み
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-300" />
          </button>

          <button
            type="button"
            onClick={onGoCsvHistory}
            className="flex w-full items-center gap-3.5 px-4 py-4 text-left hover:bg-slate-50"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <History className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">CSV取り込み履歴・取り消し</span>
                {activeBatchesCount > 0 && (
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                    {activeBatchesCount}件
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                過去のCSV取り込み単位でリスト所属を一括取り消し
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-300" />
          </button>

          <button
            type="button"
            onClick={onGoTrash}
            className="flex w-full items-center gap-3.5 px-4 py-4 text-left hover:bg-slate-50"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Trash2 className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">ごみ箱</span>
                {trashCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {trashCount}件
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                スポット・カテゴリー・訪問履歴の復元と完全削除
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-300" />
          </button>

          <button
            type="button"
            onClick={onGoBackup}
            className="flex w-full items-center gap-3.5 px-4 py-4 text-left hover:bg-slate-50"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <DatabaseBackup className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900">JSONバックアップ・復元</div>
              <div className="mt-0.5 text-xs text-slate-500">
                全データ（ごみ箱・CSV履歴含む）の出力と検証付き復元
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-300" />
          </button>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
          <div>
            <div className="font-bold text-slate-700">アプリ情報</div>
            <div className="mt-1">スポット制覇アプリ Ver.1.0.0（スキーマ v1）</div>
            <div className="mt-0.5">
              ビルド：
              <span className="font-mono font-semibold text-slate-700">
                {typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev'}
              </span>
            </div>
            <div className="mt-0.5">地図データ：OpenStreetMap / Leaflet</div>
          </div>
          <button
            type="button"
            onClick={() => {
              const base = `${window.location.origin}${window.location.pathname}`;
              window.location.replace(`${base}?v=${Date.now()}`);
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            アプリを最新版に更新（キャッシュ再読込）
          </button>
        </section>
      </main>
    </div>
  );
};
