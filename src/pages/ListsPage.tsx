import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronRight,
  Crown,
  GripVertical,
  Layers,
  MapPin,
  Plus,
  Trophy,
} from 'lucide-react';
import { CategoryFormModal } from '../components/CategoryFormModal';
import { ProgressBar } from '../components/ProgressBar';
import { normalizeHexColor, renderMarkerIconInnerHtml } from '../data/markerStyles';
import {
  calculateStatsForSpots,
  formatCategoryAreaBadge,
  getCategoryActiveSpots,
} from '../domain/conquest';
import { getListHighestTitle } from '../domain/titles';
import { useApp } from '../store/AppContext';

interface ListsPageProps {
  onOpenList: (categoryId: string) => void;
  onGoCsvImport: () => void;
  onGoTitles: () => void;
}

export const ListsPage: React.FC<ListsPageProps> = ({
  onOpenList,
  onGoCsvImport,
  onGoTitles,
}) => {
  const {
    repository,
    snapshot,
    activeCategories,
    activeIndividualCategories,
    activeSpots,
    activeVisitsBySpot,
    titles,
    reload,
    notify,
  } = useApp();

  const [createOpen, setCreateOpen] = useState(false);
  const [listFilter, setListFilter] = useState<'all' | 'active' | 'completed'>(() => {
    try {
      const saved = window.localStorage.getItem('spot-conquest:list-filter');
      if (saved === 'all' || saved === 'active' || saved === 'completed') return saved;
    } catch {
      // ignore storage errors
    }
    return 'all';
  });
  const [reorderMode, setReorderMode] = useState(false);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragStartYRef = useRef(0);
  const orderedIdsRef = useRef<string[]>([]);

  useEffect(() => {
    orderedIdsRef.current = orderedIds;
  }, [orderedIds]);

  const overallStats = useMemo(
    () => calculateStatsForSpots(activeSpots, activeVisitsBySpot),
    [activeSpots, activeVisitsBySpot],
  );

  const listCardMap = useMemo(() => {
    const map = new Map<
      string,
      {
        cat: (typeof activeCategories)[number];
        stats: ReturnType<typeof calculateStatsForSpots>;
        childCount: number;
      }
    >();
    for (const cat of activeCategories) {
      const spots = getCategoryActiveSpots(cat.id, snapshot);
      const stats = calculateStatsForSpots(spots, activeVisitsBySpot);
      const childCount =
        cat.type === 'composite'
          ? snapshot.compositeLinks.filter(
              (l) =>
                l.compositeCategoryId === cat.id &&
                activeCategories.some((ac) => ac.id === l.individualCategoryId),
            ).length
          : 0;
      map.set(cat.id, { cat, stats, childCount });
    }
    return map;
  }, [activeCategories, snapshot, activeVisitsBySpot]);

  const handleChangeFilter = (next: 'all' | 'active' | 'completed') => {
    setListFilter(next);
    try {
      window.localStorage.setItem('spot-conquest:list-filter', next);
    } catch {
      // ignore storage errors
    }
  };

  const isCompletedCard = (stats: ReturnType<typeof calculateStatsForSpots>) =>
    stats.totalCount > 0 && stats.visitedCount === stats.totalCount;

  const filterCounts = useMemo(() => {
    let completed = 0;
    for (const cat of activeCategories) {
      const item = listCardMap.get(cat.id);
      if (item && isCompletedCard(item.stats)) completed += 1;
    }
    return {
      all: activeCategories.length,
      active: activeCategories.length - completed,
      completed,
    };
  }, [activeCategories, listCardMap]);

  const displayedCards = useMemo(() => {
    if (reorderMode) {
      return orderedIds
        .map((id) => listCardMap.get(id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    return activeCategories
      .map((c) => listCardMap.get(c.id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .filter(({ stats }) => {
        const done = isCompletedCard(stats);
        if (listFilter === 'active') return !done;
        if (listFilter === 'completed') return done;
        return true;
      });
  }, [reorderMode, activeCategories, orderedIds, listCardMap, listFilter]);

  const enterReorderMode = () => {
    const ids = activeCategories.map((c) => c.id);
    setOrderedIds(ids);
    orderedIdsRef.current = ids;
    setReorderMode(true);
  };

  const exitReorderMode = async () => {
    setDraggingId(null);
    setDragOffsetY(0);
    setReorderMode(false);
    const ids = orderedIdsRef.current;
    if (ids.length > 0) {
      await repository.reorderCategories(ids);
      await reload();
      notify('リストの並び順を保存しました', 'success');
    }
  };

  const moveByStep = (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= orderedIds.length) return;
    const next = [...orderedIds];
    const [moved] = next.splice(index, 1);
    next.splice(nextIndex, 0, moved);
    setOrderedIds(next);
    orderedIdsRef.current = next;
  };

  const handlePointerDown = (catId: string, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(catId);
    dragStartYRef.current = e.clientY;
    setDragOffsetY(0);
  };

  const handlePointerMove = (catId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingId !== catId) return;
    e.preventDefault();

    const currentIds = orderedIdsRef.current;
    const currentIndex = currentIds.indexOf(catId);
    if (currentIndex === -1) return;

    const pointerY = e.clientY;
    let targetIndex = currentIndex;

    // 他のカードの中央ラインを超えたらリアルタイムで入れ替え
    for (let i = 0; i < currentIds.length; i += 1) {
      const id = currentIds[i];
      if (id === catId) continue;
      const el = itemRefs.current.get(id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (i < currentIndex && pointerY < midY) {
        targetIndex = i;
        break;
      }
      if (i > currentIndex && pointerY > midY) {
        targetIndex = i;
      }
    }

    if (targetIndex !== currentIndex) {
      const draggedEl = itemRefs.current.get(catId);
      const stepHeight = draggedEl ? draggedEl.getBoundingClientRect().height + 8 : 64;
      const next = [...currentIds];
      const [moved] = next.splice(currentIndex, 1);
      next.splice(targetIndex, 0, moved);
      orderedIdsRef.current = next;
      setOrderedIds(next);
      dragStartYRef.current += (targetIndex - currentIndex) * stepHeight;
      setDragOffsetY(pointerY - dragStartYRef.current);
    } else {
      setDragOffsetY(pointerY - dragStartYRef.current);
    }
  };

  const handlePointerEnd = async (catId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingId !== catId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingId(null);
    setDragOffsetY(0);
    // ドラッグ終了時点で即時保存
    await repository.reorderCategories(orderedIdsRef.current);
    await reload();
  };

  return (
    <div className="mx-auto max-w-lg pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 py-3.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">スポット制覇</h1>
            <p className="truncate text-[11px] text-slate-500">
              全スポット {overallStats.visitedCount} / {overallStats.totalCount} 訪問済み（
              {overallStats.rateText}
              {overallStats.gpsAchievedCount > 0
                ? `・現地達成 ${overallStats.gpsAchievedCount}`
                : ''}
              ）
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {reorderMode ? (
              <button
                type="button"
                onClick={exitReorderMode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
              >
                <Check className="h-4 w-4" />
                完了
              </button>
            ) : (
              <>
                {activeCategories.length >= 2 && (
                  <button
                    type="button"
                    onClick={enterReorderMode}
                    aria-label="リストを並び替え"
                    title="リストを並び替え"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowUpDown className="h-4 w-4" />
                    <span className="hidden sm:inline">並び替え</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoTitles}
                  aria-label="称号コレクション"
                  className="relative inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                >
                  <Trophy className="h-4 w-4 text-amber-600" />
                  <span>{titles.totalUnlockedCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
                >
                  <Plus className="h-4 w-4" />
                  作成
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="space-y-3 p-4">
        {reorderMode && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs leading-relaxed text-teal-900">
            左の <strong>≡</strong> を指で掴んで上下にドラッグすると並び替えできます（右の ↑↓
            ボタンでも移動できます）。終わったら右上の <strong>「完了」</strong> を押してください。
          </div>
        )}

        {!reorderMode && activeCategories.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 text-xs shadow-2xs">
              {(
                [
                  ['all', `すべて (${filterCounts.all})`],
                  ['active', `挑戦中 (${filterCounts.active})`],
                  ['completed', `達成済み (${filterCounts.completed})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleChangeFilter(key)}
                  className={`rounded-full px-3 py-1.5 font-bold transition ${
                    listFilter === key
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeCategories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-7 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <Trophy className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">最初の制覇リストを作りましょう</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              「全国競馬場制覇」「全国タワー制覇」など個別リストを作り、複数の個別リストをまとめた「ギャンブラー制覇」のような複合リストも作れます。
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white hover:bg-teal-800"
              >
                制覇リストを作成する
              </button>
              <button
                type="button"
                onClick={onGoCsvImport}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                CSV一括登録画面を見る
              </button>
            </div>
          </div>
        ) : !reorderMode && displayedCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs text-slate-500">
            {listFilter === 'active'
              ? '挑戦中のリストはありません。すべて達成済みです！'
              : '達成済みのリストはまだありません。'}
          </div>
        ) : reorderMode ? (
          /* 並び替えモード：コンパクトカード＋タッチ＆マウスドラッグ対応 */
          <div className="space-y-2 select-none">
            {displayedCards.map(({ cat, stats, childCount }, idx) => {
              const isDragging = draggingId === cat.id;
              return (
                <div
                  key={cat.id}
                  ref={(el) => {
                    if (el) itemRefs.current.set(cat.id, el);
                    else itemRefs.current.delete(cat.id);
                  }}
                  style={
                    isDragging
                      ? {
                          transform: `translateY(${dragOffsetY}px) scale(1.02)`,
                          zIndex: 30,
                          position: 'relative',
                        }
                      : undefined
                  }
                  className={`flex items-center gap-2.5 rounded-2xl border bg-white px-3 py-3 transition-shadow ${
                    isDragging
                      ? 'border-teal-500 shadow-xl ring-2 ring-teal-500/20'
                      : 'border-slate-200 shadow-xs'
                  }`}
                >
                  {/* タッチ・マウス両対応のドラッグハンドル */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`${cat.name}をドラッグして移動`}
                    onPointerDown={(e) => handlePointerDown(cat.id, e)}
                    onPointerMove={(e) => handlePointerMove(cat.id, e)}
                    onPointerUp={(e) => handlePointerEnd(cat.id, e)}
                    onPointerCancel={(e) => handlePointerEnd(cat.id, e)}
                    style={{ touchAction: 'none' }}
                    className="flex h-10 w-9 shrink-0 cursor-grab items-center justify-center rounded-xl bg-slate-100 text-slate-500 active:cursor-grabbing active:bg-teal-100 active:text-teal-700"
                  >
                    <GripVertical className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {cat.type === 'composite' ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                          <Layers className="h-3 w-3" />
                          複合({childCount})
                        </span>
                      ) : (
                        <span
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                          style={{ backgroundColor: normalizeHexColor(cat.markerColor) }}
                          dangerouslySetInnerHTML={{
                            __html: renderMarkerIconInnerHtml(cat.markerIcon, 10),
                          }}
                        />
                      )}
                      <span className="truncate text-sm font-bold text-slate-900">{cat.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {stats.rateText}（{stats.visitedCount} / {stats.totalCount}）
                    </div>
                  </div>

                  {/* 微調整用 ↑↓ ボタン */}
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveByStep(idx, -1)}
                      aria-label="上へ移動"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === displayedCards.length - 1}
                      onClick={() => moveByStep(idx, 1)}
                      aria-label="下へ移動"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          displayedCards.map(({ cat, stats, childCount }) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onOpenList(cat.id)}
              className="block w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition active:scale-[0.99] hover:border-teal-300"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    {cat.type === 'composite' ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                        <Layers className="h-3 w-3" />
                        複合（{childCount}リスト）
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                        <span
                          className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white"
                          style={{ backgroundColor: normalizeHexColor(cat.markerColor) }}
                          dangerouslySetInnerHTML={{
                            __html: renderMarkerIconInnerHtml(cat.markerIcon, 10),
                          }}
                        />
                        個別
                      </span>
                    )}
                    {formatCategoryAreaBadge(cat) && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                        <MapPin className="h-3 w-3" />
                        {formatCategoryAreaBadge(cat)}
                      </span>
                    )}
                    {(() => {
                      const listTitle = getListHighestTitle(cat.id, cat.name, stats);
                      if (listTitle?.level === 'kiwami') {
                        return (
                          <span className="inline-flex items-center gap-0.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                            <Crown className="h-3 w-3" />
                            【極】完全制覇
                          </span>
                        );
                      }
                      if (listTitle?.level === 'complete') {
                        return (
                          <span className="rounded-md bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                            完全制覇
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <h2 className="truncate text-base font-bold text-slate-900">{cat.name}</h2>
                </div>
                <div className="flex items-center gap-1 text-right">
                  <div>
                    <div
                      className={`text-lg font-extrabold leading-none ${
                        stats.rate >= 100 ? 'text-orange-600' : 'text-teal-700'
                      }`}
                    >
                      {stats.rateText}
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-500">
                      {stats.visitedCount} / {stats.totalCount}
                      {stats.gpsAchievedCount > 0 && (
                        <span className="ml-1 font-bold text-red-600">
                          (現地{stats.gpsAchievedCount})
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-300" />
                </div>
              </div>
              <div className="mt-3">
                <ProgressBar rate={stats.rate} />
              </div>
            </button>
          ))
        )}
      </main>

      <CategoryFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        individualCategories={activeIndividualCategories}
        onSubmit={async ({
          name,
          type,
          childIndividualIds,
          markerIcon,
          markerColor,
          filterRegions,
          filterPrefectures,
        }) => {
          await repository.createCategory(name, type, childIndividualIds, {
            markerIcon,
            markerColor,
            filterRegions,
            filterPrefectures,
          });
          await reload();
          notify(`「${name}」を作成しました`, 'success');
        }}
      />
    </div>
  );
};
