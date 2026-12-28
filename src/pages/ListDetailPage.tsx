import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Circle,
  Crown,
  Download,
  Edit3,
  FileSpreadsheet,
  Layers,
  Map as MapIcon,
  Plus,
  Square,
  Trash2,
  Unlink,
} from 'lucide-react';
import { AchievementStamp } from '../components/AchievementStamp';
import { CategoryFormModal } from '../components/CategoryFormModal';
import { Modal } from '../components/Modal';
import { ProgressBar } from '../components/ProgressBar';
import { SpotFormModal } from '../components/SpotFormModal';
import { normalizeHexColor, renderMarkerIconInnerHtml } from '../data/markerStyles';
import { ALL_PREFECTURES, getRegionByPrefecture, REGIONS } from '../data/regions';
import {
  calculateRegionStats,
  calculateStatsForSpots,
  formatCategoryAreaBadge,
  getCategoryActiveSpots,
  getSpotRegionName,
} from '../domain/conquest';
import { exportSpotsToCsv } from '../domain/csv';
import { getListHighestTitle } from '../domain/titles';
import { useApp } from '../store/AppContext';
import type { RegionId, VisitFilterStatus } from '../types/models';

interface ListDetailPageProps {
  categoryId: string;
  onBack: () => void;
  onOpenSpot: (spotId: string) => void;
  onOpenMapWithCategory: (categoryId: string) => void;
  onOpenCsvImport: (categoryId: string) => void;
}

export const ListDetailPage: React.FC<ListDetailPageProps> = ({
  categoryId,
  onBack,
  onOpenSpot,
  onOpenMapWithCategory,
  onOpenCsvImport,
}) => {
  const {
    repository,
    snapshot,
    activeCategories,
    activeIndividualCategories,
    activeSpots,
    activeVisitsBySpot,
    reload,
    notify,
  } = useApp();

  const category = activeCategories.find((c) => c.id === categoryId);

  const [subTab, setSubTab] = useState<'spots' | 'regions'>('spots');
  const [statusFilter, setStatusFilter] = useState<VisitFilterStatus>('all');
  const [expandedRegions, setExpandedRegions] = useState<Record<string, boolean>>({});
  const [selectMode, setSelectMode] = useState(false);
  const [selectedSpotIds, setSelectedSpotIds] = useState<string[]>([]);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [newSpotModalOpen, setNewSpotModalOpen] = useState(false);
  const [linkExistingOpen, setLinkExistingOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkSourceCatId, setLinkSourceCatId] = useState<string>('all');
  const [linkRegion, setLinkRegion] = useState<RegionId | 'all'>('all');
  const [linkPref, setLinkPref] = useState<string>('all');
  const [linkPickIds, setLinkPickIds] = useState<string[]>([]);

  const listSpots = useMemo(
    () => (category ? getCategoryActiveSpots(category.id, snapshot) : []),
    [category, snapshot],
  );

  const stats = useMemo(
    () => calculateStatsForSpots(listSpots, activeVisitsBySpot),
    [listSpots, activeVisitsBySpot],
  );

  const regionStats = useMemo(
    () => calculateRegionStats(listSpots, activeVisitsBySpot),
    [listSpots, activeVisitsBySpot],
  );

  const filteredSpots = useMemo(() => {
    return listSpots.filter((spot) => {
      const visited = (activeVisitsBySpot.get(spot.id)?.length ?? 0) > 0;
      if (statusFilter === 'visited') return visited;
      if (statusFilter === 'unvisited') return !visited;
      return true;
    });
  }, [listSpots, activeVisitsBySpot, statusFilter]);

  const currentChildIds = useMemo(
    () =>
      snapshot.compositeLinks
        .filter((l) => l.compositeCategoryId === categoryId)
        .map((l) => l.individualCategoryId),
    [snapshot.compositeLinks, categoryId],
  );

  const existingSpotIdSet = useMemo(() => new Set(listSpots.map((s) => s.id)), [listSpots]);

  const linkPrefOptions = useMemo(() => {
    if (linkRegion === 'all') return ALL_PREFECTURES;
    return REGIONS.find((r) => r.id === linkRegion)?.prefectures ?? [];
  }, [linkRegion]);

  const linkableSpots = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    const sourceSpotIds =
      linkSourceCatId === 'all'
        ? null
        : new Set(
            snapshot.categorySpots
              .filter((cs) => cs.categoryId === linkSourceCatId)
              .map((cs) => cs.spotId),
          );

    return activeSpots.filter((s) => {
      if (existingSpotIdSet.has(s.id)) return false;
      if (sourceSpotIds && !sourceSpotIds.has(s.id)) return false;
      if (linkRegion !== 'all' && getRegionByPrefecture(s.prefecture)?.id !== linkRegion) {
        return false;
      }
      if (linkPref !== 'all' && s.prefecture !== linkPref) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.prefecture.includes(q);
    });
  }, [
    activeSpots,
    existingSpotIdSet,
    snapshot.categorySpots,
    linkSourceCatId,
    linkRegion,
    linkPref,
    linkSearch,
  ]);

  if (!category) {
    return (
      <div className="mx-auto max-w-lg p-6 text-center">
        <p className="text-sm text-slate-600">リストが見つかりません（ごみ箱へ移動された可能性があります）。</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white"
        >
          リスト一覧に戻る
        </button>
      </div>
    );
  }

  const toggleRegion = (regionId: string) => {
    setExpandedRegions((prev) => ({ ...prev, [regionId]: !prev[regionId] }));
  };

  const toggleSelectSpot = (id: string) => {
    setSelectedSpotIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBulkUnlink = async () => {
    if (selectedSpotIds.length === 0) return;
    if (
      !window.confirm(
        `選択した ${selectedSpotIds.length} 件のスポットをこのリストから解除しますか？\n（※スポット本体・他リストへの所属・訪問履歴は保持されます）`,
      )
    ) {
      return;
    }
    const count = await repository.unlinkSpotsFromCategory(category.id, selectedSpotIds);
    await reload();
    setSelectedSpotIds([]);
    setSelectMode(false);
    notify(`${count}件のスポットをリストから解除しました`, 'success');
  };

  const handleTrashCategory = async () => {
    if (
      !window.confirm(
        `「${category.name}」をごみ箱へ移動しますか？\n（※スポット本体・訪問履歴は削除されず、ごみ箱からいつでも復元できます）`,
      )
    ) {
      return;
    }
    await repository.softDeleteCategory(category.id);
    await reload();
    notify(`「${category.name}」をごみ箱へ移動しました`, 'info');
    onBack();
  };

  const handleExportCsv = () => {
    if (listSpots.length === 0) {
      notify('出力対象のスポットがありません', 'info');
      return;
    }
    const csv = exportSpotsToCsv(listSpots);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${category.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('CSVを出力しました', 'success');
  };

  return (
    <div className="mx-auto max-w-lg pb-28">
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
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {category.type === 'composite' ? (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                  <Layers className="h-3 w-3" />
                  複合
                </span>
              ) : (
                <span
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
                  style={{ backgroundColor: normalizeHexColor(category.markerColor) }}
                  dangerouslySetInnerHTML={{
                    __html: renderMarkerIconInnerHtml(category.markerIcon, 14),
                  }}
                />
              )}
              <h1 className="truncate text-base font-extrabold text-slate-900">{category.name}</h1>
            </div>
            {formatCategoryAreaBadge(category) && (
              <div className="mt-0.5 text-[11px] font-semibold text-sky-700">
                対象エリア：{formatCategoryAreaBadge(category)}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditModalOpen(true)}
            aria-label="リストを編集"
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleTrashCategory}
            aria-label="リストをごみ箱へ移動"
            className="rounded-xl p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="space-y-4 p-4">
        {/* 制覇率サマリーカード */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          {(() => {
            const listTitle = getListHighestTitle(category.id, category.name, stats);
            if (!listTitle || listTitle.level === 'half') return null;
            return (
              <div
                className={`mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${
                  listTitle.level === 'kiwami'
                    ? 'border-red-300 bg-gradient-to-r from-red-50 via-amber-50 to-red-50 text-red-700'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                <Crown className="h-3.5 w-3.5" />
                <span>{listTitle.title}</span>
              </div>
            );
          })()}
          <div className="flex items-end justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-500">制覇率</div>
              <div
                className={`mt-0.5 text-3xl font-black tracking-tight ${
                  stats.rate >= 100 ? 'text-orange-600' : 'text-teal-700'
                }`}
              >
                {stats.rateText}
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold text-slate-800">
                {stats.visitedCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  / {stats.totalCount} スポット
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                うち現地達成：
                <span className="font-bold text-red-600">{stats.gpsAchievedCount}</span> ・ 延べ
                {stats.totalVisits}回
              </div>
            </div>
          </div>
          <div className="mt-3">
            <ProgressBar rate={stats.rate} />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenMapWithCategory(category.id)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-50 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
            >
              <MapIcon className="h-4 w-4" />
              地図で見る
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              CSV出力
            </button>
          </div>
        </section>

        {/* 個別リスト専用アクション */}
        {category.type === 'individual' && (
          <section className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setNewSpotModalOpen(true)}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-[11px] font-bold text-slate-800 hover:border-teal-300"
            >
              <Plus className="h-4 w-4 text-teal-700" />
              新規スポット
            </button>
            <button
              type="button"
              onClick={() => {
                setLinkPickIds([]);
                setLinkSearch('');
                setLinkSourceCatId('all');
                setLinkRegion('all');
                setLinkPref('all');
                setLinkExistingOpen(true);
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-[11px] font-bold text-slate-800 hover:border-teal-300"
            >
              <CheckSquare className="h-4 w-4 text-teal-700" />
              既存から追加
            </button>
            <button
              type="button"
              onClick={() => onOpenCsvImport(category.id)}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-[11px] font-bold text-slate-800 hover:border-teal-300"
            >
              <FileSpreadsheet className="h-4 w-4 text-teal-700" />
              CSV一括登録
            </button>
          </section>
        )}

        {/* 画面内タブ：スポット一覧 / 地域別集計 */}
        <div className="grid grid-cols-2 rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setSubTab('spots')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              subTab === 'spots' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
            }`}
          >
            スポット一覧（{listSpots.length}）
          </button>
          <button
            type="button"
            onClick={() => setSubTab('regions')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              subTab === 'regions' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
            }`}
          >
            地域別集計（9地方）
          </button>
        </div>

        {subTab === 'spots' ? (
          <section className="space-y-3">
            {/* 状態フィルタ + 複数選択切替 */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs">
                {(
                  [
                    ['all', 'すべて'],
                    ['visited', '訪問済み'],
                    ['unvisited', '未訪問'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                      statusFilter === key
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {category.type === 'individual' && listSpots.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode((v) => !v);
                    setSelectedSpotIds([]);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    selectMode
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {selectMode ? '選択終了' : '一括解除'}
                </button>
              )}
            </div>

            {selectMode && (
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-amber-900">
                  {selectedSpotIds.length}件 選択中
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSpotIds(
                        selectedSpotIds.length === filteredSpots.length
                          ? []
                          : filteredSpots.map((s) => s.id),
                      )
                    }
                    className="font-semibold text-amber-800 underline"
                  >
                    {selectedSpotIds.length === filteredSpots.length ? '全解除' : '全選択'}
                  </button>
                  <button
                    type="button"
                    disabled={selectedSpotIds.length === 0}
                    onClick={handleBulkUnlink}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 font-bold text-white disabled:opacity-40"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    リストから解除
                  </button>
                </div>
              </div>
            )}

            {filteredSpots.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                該当するスポットはありません。
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSpots.map((spot) => {
                  const spotVisits = activeVisitsBySpot.get(spot.id) ?? [];
                  const visitCount = spotVisits.length;
                  const isVisited = visitCount > 0;
                  const isGpsAchieved = spotVisits.some((v) => v.checkInMethod === 'gps');
                  const checked = selectedSpotIds.includes(spot.id);

                  return (
                    <div
                      key={spot.id}
                      onClick={() => (selectMode ? toggleSelectSpot(spot.id) : onOpenSpot(spot.id))}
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
          </section>
        ) : (
          /* 9地方区分 → 都道府県展開 */
          <section className="space-y-2.5">
            {regionStats.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                スポットを登録すると9地方・都道府県別の制覇率が表示されます。
              </div>
            ) : (
              regionStats.map((region) => {
                const expanded = !!expandedRegions[region.regionId];
                return (
                  <div
                    key={region.regionId}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => toggleRegion(region.regionId)}
                      className="flex w-full items-center gap-3 p-3.5 text-left hover:bg-slate-50"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900">
                            {region.regionName}
                          </span>
                          <span className="text-xs font-bold text-teal-700">
                            {region.stats.rateText}{' '}
                            <span className="font-normal text-slate-500">
                              ({region.stats.visitedCount}/{region.stats.totalCount})
                            </span>
                          </span>
                        </div>
                        <div className="mt-2">
                          <ProgressBar rate={region.stats.rate} size="sm" />
                        </div>
                      </div>
                    </button>

                    {expanded && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/60 px-4 py-1">
                        {region.prefectures.map((pref) => (
                          <div key={pref.prefecture} className="py-2.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700">
                                {pref.prefecture}
                              </span>
                              <span className="font-bold text-slate-800">
                                {pref.stats.rateText}{' '}
                                <span className="font-normal text-slate-500">
                                  ({pref.stats.visitedCount}/{pref.stats.totalCount})
                                </span>
                              </span>
                            </div>
                            <div className="mt-1.5">
                              <ProgressBar rate={pref.stats.rate} size="sm" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}
      </main>

      <CategoryFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        editingCategory={category}
        editingChildIds={currentChildIds}
        individualCategories={activeIndividualCategories}
        onSubmit={async ({
          name,
          childIndividualIds,
          markerIcon,
          markerColor,
          filterRegions,
          filterPrefectures,
        }) => {
          await repository.updateCategory(
            category.id,
            name,
            category.type === 'composite' ? childIndividualIds : undefined,
            category.type === 'individual'
              ? { markerIcon, markerColor }
              : { filterRegions, filterPrefectures },
          );
          await reload();
          notify('リストを更新しました', 'success');
        }}
      />

      <SpotFormModal
        open={newSpotModalOpen}
        onClose={() => setNewSpotModalOpen(false)}
        individualCategories={activeIndividualCategories}
        defaultCategoryIds={[category.id]}
        onSubmit={async (data, selectedCatIds) => {
          await repository.createSpot(data, selectedCatIds);
          await reload();
          notify(`「${data.name}」を登録しました`, 'success');
        }}
      />

      <Modal
        open={linkExistingOpen}
        title="既存スポットをこのリストへ追加"
        onClose={() => setLinkExistingOpen(false)}
      >
        <div className="space-y-3">
          <input
            type="search"
            value={linkSearch}
            onChange={(e) => setLinkSearch(e.target.value)}
            placeholder="スポット名・都道府県で検索"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />

          <div className="grid grid-cols-3 gap-1.5">
            <select
              aria-label="元のリストで絞り込み"
              value={linkSourceCatId}
              onChange={(e) => setLinkSourceCatId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-[11px] font-medium text-slate-700"
            >
              <option value="all">全スポット</option>
              {activeIndividualCategories
                .filter((c) => c.id !== category.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>

            <select
              aria-label="地方で絞り込み"
              value={linkRegion}
              onChange={(e) => {
                setLinkRegion(e.target.value as RegionId | 'all');
                setLinkPref('all');
              }}
              className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-[11px] font-medium text-slate-700"
            >
              <option value="all">全9地方</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              aria-label="都道府県で絞り込み"
              value={linkPref}
              onChange={(e) => setLinkPref(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-[11px] font-medium text-slate-700"
            >
              <option value="all">全都道府県</option>
              {linkPrefOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {linkableSpots.length > 0 && (
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-600">
                該当 <span className="font-bold text-slate-900">{linkableSpots.length}</span>件（
                選択中 {linkPickIds.length}件）
              </span>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setLinkPickIds((prev) =>
                      Array.from(new Set([...prev, ...linkableSpots.map((s) => s.id)])),
                    )
                  }
                  className="font-bold text-teal-700 hover:underline"
                >
                  表示中を全選択
                </button>
                {linkPickIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLinkPickIds([])}
                    className="font-semibold text-slate-500 hover:underline"
                  >
                    選択クリア
                  </button>
                )}
              </div>
            </div>
          )}

          {linkableSpots.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              条件に一致する未所属スポットがありません。
            </p>
          ) : (
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {linkableSpots.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-100 px-3 py-2 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={linkPickIds.includes(s.id)}
                    onChange={() =>
                      setLinkPickIds((prev) =>
                        prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                      )
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-800">{s.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {s.prefecture}（{getSpotRegionName(s)}）
                    </div>
                  </div>
                </label>
              ))}
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLinkExistingOpen(false)}
              className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={linkPickIds.length === 0}
              onClick={async () => {
                const added = await repository.linkSpotsToCategory(category.id, linkPickIds);
                await reload();
                setLinkExistingOpen(false);
                notify(`${added}件のスポットを追加しました`, 'success');
              }}
              className="flex-1 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white disabled:opacity-40"
            >
              追加する（{linkPickIds.length}）
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
