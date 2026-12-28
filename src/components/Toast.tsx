import React from 'react';
import { AlertCircle, CheckCircle2, Info, Trophy, X } from 'lucide-react';
import type { ToastMessage } from '../store/AppContext';

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed left-0 right-0 top-3 z-50 mx-auto flex max-w-lg flex-col gap-2 px-4">
      {toasts.map((t) => {
        const toneStyles =
          t.tone === 'trophy'
            ? 'border-amber-300 bg-gradient-to-r from-amber-500 to-orange-500 text-white'
            : t.tone === 'success'
              ? 'border-teal-200 bg-teal-700 text-white'
              : t.tone === 'error'
                ? 'border-rose-200 bg-rose-600 text-white'
                : 'border-slate-700 bg-slate-800 text-white';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${toneStyles}`}
          >
            {t.tone === 'trophy' && <Trophy className="h-4 w-4 shrink-0" />}
            {t.tone === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            {t.tone === 'error' && <AlertCircle className="h-4 w-4 shrink-0" />}
            {t.tone === 'info' && <Info className="h-4 w-4 shrink-0" />}
            <span className="flex-1 leading-snug">{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="rounded p-0.5 opacity-80 hover:opacity-100"
              aria-label="閉じる"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
