import React from 'react';
import { Home, ListChecks, Map as MapIcon, MapPin, Settings } from 'lucide-react';

export type MainTab = 'home' | 'lists' | 'map' | 'spots' | 'admin';

interface BottomNavProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  trashCount: number;
}

const ITEMS: { id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'ホーム', icon: Home },
  { id: 'lists', label: 'リスト', icon: ListChecks },
  { id: 'map', label: '地図', icon: MapIcon },
  { id: 'spots', label: 'スポット', icon: MapPin },
  { id: 'admin', label: '管理', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab, trashCount }) => {
  return (
    <nav
      aria-label="メインナビゲーション"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur safe-bottom"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors ${
                active ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                {item.id === 'admin' && trashCount > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-600 px-1 text-[10px] font-bold text-white">
                    {trashCount > 99 ? '99+' : trashCount}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
              {active && (
                <span className="absolute top-0 h-0.5 w-9 rounded-full bg-teal-600" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
