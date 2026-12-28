import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Circle,
  Plus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { AchievementStamp } from '../components/AchievementStamp';
import { SpotFormModal } from '../components/SpotFormModal';
import { ALL_PREFECTURES, getRegionByPrefecture, REGIONS } from '../data/regions';
import { getSpotRegionName } from '../domain/conquest';
import { useApp } from '../store/AppContext';
import type { RegionId, VisitFilterStatus } from '../types/models';

interface SpotsPageProps {
  onOpenSpot: (spotId: string) => void;
}

export const SpotsPage: React.FC<SpotsPageProps> = ({ onOpenSpot }) => {
  const {
    repository,
    activeSpots,
    activeIndividualCategories,
    activeVisitsBySpot,
    reload,
    notify,
  } = useApp();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<VisitFilterStatus>('all');
  const [regionFilter, setRegionFilter] = useState<RegionId | 'all'>('all');
  const [prefFilter, setPrefFilter] = useState<string>('all');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const filteredSpots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeSpots
      .filter((spot) => {
        if (q && !spot.name.toLowerCase().includes(q) && !spot.prefecture.includes(q)) {
          return false;
        }
        const visited = (activeVisitsBySpot.get(spot.id)?.length ?? 0) > 0;
        if (statusFilter === 'visited' && !visited) return false;
        if (statusFilter === 'unvisited' && visited) return false;

        if (regionFilter !== 'all') {
          const r = getRegionByPrefecture(spot.prefecture);
          if (r?.id !== regionFilter) return false;
        }
        if (prefFilter !== 'all' && spot.prefecture !== prefFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  }, [activeSpots, activeVisitsBySpot, query, statusFilter, regionFilter, prefFilter]);

  const prefOptions = useMemo(() => {
    if (regionFilter === 'all') return ALL_PREFECTURES;
    return REGIONS.find((r) => r.id === regionFilter)?.prefectures ?? [];
  }, [regionFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkTrash = async () => {
    if (selectedIds.length === 0) return;
    if (
      !window.confirm(
        `選択した ${selectedIds.length} 件のスポットをごみ箱へ移動しますか？\n（※訪問履歴やリスト所属は保持され、ごみ箱からいつでも復元できます）`,
      )
    ) {
      return;
    }
    await repository.softDeleteSpots(selectedIds);
    await reload();
    notify(`${selectedIds.length}件をごみ箱へ移動しました`, 'info');
    setSelectedIds([]);
    setSelectMode(false);
  };

  return (
    <div className="mx-auto max-w-lg pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 py-3.5 backdrop-blur">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">共通スポット</h1>
            <p className="text-[11px] text-slate-500">登録済み：{activeSpots.length}件</p>
          </div>
          <div className="flex items-center gap-2">
            {activeSpots.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectMode((v) => !v);
                  setSelectedIds([]);
                }}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  selectMode
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {selectMode ? '終了' : '複数選択'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              新規登録
            </button>
          </div>
        </div>
      </header>

      <main className="space-y-3 p-4">
        {/* 検索＆フィルタ */}
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="スポット名・都道府県を検索"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as VisitFilterStatus)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">すべて</option>
              <option value="visited">訪問済み</option>
              <option value="unvisited">未訪問</option>
            </select>

            <select
              value={regionFilter}
              onChange={(e) => {
                setRegionFilter(e.target.value as RegionId | 'all');
                setPrefFilter('all');
              }}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">全9地方</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              value={prefFilter}
              onChange={(e) => setPrefFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">全都道府県</option>
              {prefOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectMode && (
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-amber-900">{selectedIds.length}件 選択中</span>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleBulkTrash}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              ごみ箱へ移動
            </button>
          </div>
        )}

        {filteredSpots.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs text-slate-500">
            {activeSpots.length === 0
              ? 'まだスポットが登録されていません。「新規登録」または「管理 → CSV一括登録」から追加できます。'
              : '条件に一致するスポットがありません。'}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredSpots.map((spot) => {
              const spotVisits = activeVisitsBySpot.get(spot.id) ?? [];
              const visitCount = spotVisits.length;
              const isVisited = visitCount > 0;
              const isGpsAchieved = spotVisits.some((v) => v.checkInMethod === 'gps');
              const checked = selectedIds.includes(spot.id);
              return (
                <div
                  key={spot.id}
                  onClick={() => (selectMode ? toggleSelect(spot.id) : onOpenSpot(spot.id))}
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border bg-white px-3.5 py-3 shadow-xs transition active:scale-[0.99] ${
                    checked ? 'border-teal-500 bg-teal-50/40' : 'border-slate-200'
                  }`}
                >
                  {selectMode ? (
                    checked ? (
                      <CheckSquare className="h-5 w-5 shrink-0 text-teal-700" />
                    ) : (
                      <Square className="h-5 w-5 shrink-0 text-slate-300" />
                    )
                  ) : isGpsAchieved ? (
                    <AchievementStamp size="xs" />
                  ) : isVisited ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-orange-500" />
                  ) : (
                    <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-slate-900">{spot.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {spot.prefecture}（{getSpotRegionName(spot)}）
                    </div>
                  </div>

                  {isGpsAchieved ? (
                    <span className="shrink-0 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-extrabold text-red-700">
                      達成 {visitCount}回
                    </span>
                  ) : isVisited ? (
                    <span className="shrink-0 rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                      {visitCount}回
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                      未訪問
                    </span>
                  )}
                  {!selectMode && <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />}
                </div>
              );
            })}
          </div>
        )}
      </main>

      <SpotFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        individualCategories={activeIndividualCategories}
        onSubmit={async (data, selectedCatIds) => {
          await repository.createSpot(data, selectedCatIds);
          await reload();
          notify(`「${data.name}」を登録しました`, 'success');
        }}
      />
    </div>
  );
};
