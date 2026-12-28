import React, { useRef, useState } from 'react';
import { AlertTriangle, Upload } from 'lucide-react';
import type { SpotConquestRepository } from '../db/repository';

interface DbErrorScreenProps {
  message: string;
  repository: SpotConquestRepository;
  onRecovered: () => Promise<void>;
}

export const DbErrorScreen: React.FC<DbErrorScreenProps> = ({
  message,
  repository,
  onRecovered,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setRestoreError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await repository.restoreBackup(parsed);
      await onRecovered();
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : '復元に失敗しました。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-5">
      <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-3 text-rose-600">
          <AlertTriangle className="h-7 w-7 shrink-0" />
          <h1 className="text-lg font-bold">データの読み込みで異常を検知しました</h1>
        </div>
        <p className="mb-3 text-sm leading-relaxed text-slate-700">
          大切な記録を保護するため、自動初期化は行っていません。バックアップの JSON
          ファイルをお持ちの場合は、以下から復元してください。
        </p>
        <div className="mb-5 rounded-xl bg-slate-100 p-3 text-xs text-slate-600">{message}</div>

        {restoreError && (
          <div className="mb-4 whitespace-pre-wrap rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {restoreError}
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleRestore}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          <Upload className="h-4 w-4" />
          {busy ? '復元中...' : 'JSONバックアップから復元する'}
        </button>
      </div>
    </div>
  );
};
