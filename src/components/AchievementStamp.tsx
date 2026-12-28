import React from 'react';
import { formatDistanceText } from '../domain/gps';

interface AchievementStampProps {
  date?: string | null;
  size?: 'xs' | 'md' | 'lg';
  className?: string;
}

/**
 * 朱色の丸いハンコ風「達成」スタンプ（SVG）
 */
export const AchievementStamp: React.FC<AchievementStampProps> = ({
  date,
  size = 'md',
  className = '',
}) => {
  if (size === 'xs') {
    return (
      <span
        title="現地チェックイン達成"
        className={`inline-flex h-5 w-5 shrink-0 -rotate-12 items-center justify-center rounded-full border-[1.5px] border-red-600 bg-red-50/90 font-serif text-[9px] font-black leading-none text-red-600 shadow-2xs ${className}`}
      >
        達
      </span>
    );
  }

  const px = size === 'lg' ? 148 : 82;
  const dateLabel = date ? date.replace(/-/g, '.') : '現地確認';

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 120 120"
      aria-label="現地訪問 達成スタンプ"
      className={`select-none ${className}`}
    >
      {/* 外側二重丸 */}
      <circle
        cx="60"
        cy="60"
        r="55"
        fill="rgba(254, 242, 242, 0.88)"
        stroke="#dc2626"
        strokeWidth="4.2"
      />
      <circle
        cx="60"
        cy="60"
        r="49"
        fill="none"
        stroke="#dc2626"
        strokeWidth="1.4"
        strokeDasharray="3 1.5"
      />
      {/* 上下仕切り線 */}
      <line x1="18" y1="39" x2="102" y2="39" stroke="#dc2626" strokeWidth="1.6" />
      <line x1="18" y1="81" x2="102" y2="81" stroke="#dc2626" strokeWidth="1.6" />
      {/* 上段：現地訪問 */}
      <text
        x="60"
        y="31"
        textAnchor="middle"
        fill="#dc2626"
        fontSize="11.5"
        fontWeight="700"
        letterSpacing="2"
        fontFamily="serif"
      >
        現地訪問
      </text>
      {/* 中段：達成 */}
      <text
        x="60"
        y="71"
        textAnchor="middle"
        fill="#dc2626"
        fontSize="33"
        fontWeight="900"
        letterSpacing="3"
        fontFamily="'Yu Mincho', 'Hiragino Mincho ProN', Georgia, serif"
      >
        達成
      </text>
      {/* 下段：日付 */}
      <text
        x="60"
        y="96"
        textAnchor="middle"
        fill="#dc2626"
        fontSize="10.5"
        fontWeight="700"
        letterSpacing="0.8"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {dateLabel}
      </text>
    </svg>
  );
};

export interface StampCelebrationData {
  spotName: string;
  visitDate: string | null;
  distanceMeters: number;
  upgraded: boolean;
}

interface StampCelebrationOverlayProps {
  data: StampCelebrationData | null;
  onClose: () => void;
}

export const StampCelebrationOverlay: React.FC<StampCelebrationOverlayProps> = ({
  data,
  onClose,
}) => {
  if (!data) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/65 p-5 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xs overflow-hidden rounded-3xl border border-red-100 bg-white px-6 py-7 text-center shadow-2xl"
      >
        <div className="text-xs font-extrabold tracking-widest text-red-600">
          {data.upgraded ? '現地チェックインへ昇格！' : '現地チェックイン完了！'}
        </div>
        <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">{data.spotName}</h2>

        <div className="relative my-5 flex items-center justify-center">
          <span className="animate-hanko-ring pointer-events-none absolute h-36 w-36 rounded-full border-4 border-red-400" />
          <div className="animate-hanko-slam">
            <AchievementStamp date={data.visitDate} size="lg" />
          </div>
        </div>

        <p className="text-xs font-semibold text-slate-600">
          現地まで約 <span className="font-extrabold text-red-600">{formatDistanceText(data.distanceMeters)}</span> で到達を確認しました！
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-red-600 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-red-700"
        >
          やったー！閉じる
        </button>
      </div>
    </div>
  );
};
