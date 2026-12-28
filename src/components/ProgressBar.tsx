import React from 'react';

interface ProgressBarProps {
  rate: number;
  size?: 'sm' | 'md';
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ rate, size = 'md' }) => {
  const clamped = Math.max(0, Math.min(100, rate));
  const barColor = clamped >= 100 ? 'bg-orange-500' : 'bg-teal-600';
  const height = size === 'sm' ? 'h-1.5' : 'h-2.5';

  return (
    <div className={`w-full overflow-hidden rounded-full bg-slate-100 ${height}`}>
      <div
        className={`${height} rounded-full transition-all duration-300 ${barColor}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
