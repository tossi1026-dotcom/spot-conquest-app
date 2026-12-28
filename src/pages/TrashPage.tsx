import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckSquare, RotateCcw, Square, Trash2 } from 'lucide-react';
import { formatDisplayDate } from '../domain/visits';
import { useApp } from '../store/AppContext';
import type { Category, Spot, Visit } from '../types/models';

interface TrashPageProps {
  onBack: () => void;
}

type TrashTab = 'spots' | 'categories' | 'visits';

export const TrashPage: React.FC<TrashPageProps> = ({ onBack }) => {
  const { repository, snapshot, reload, notify } = useApp();
  const [tab, setTab] = useState<TrashTab>('spots');
  const [selectedSpotIds, setSelectedSpotIds] = useState<string[]>([]);

  const trashedSpots = useMemo(
    () =>
      snapshot.spots
        .filter((s) => s.deletedAt !== null)
        .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '')),
    [snapshot.spots],
  );

  const trashedCategories = useMemo(
    () =>
      snapshot.categories
        .filter((c) => c.deletedAt !== null)
        .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '')),
    [snapshot.categories],
  );

  const trashedVisits = useMemo(
    () =>
      snapshot.visits
        .filter((v) => v.deletedAt !== null)
        .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '')),
    [snapshot.visits],
  );

  const spotById = useMemo(
    () => new Map(snapshot.spots.map((s) => [s.id, s])),
    [snapshot.spots],
  );

  const totalCount = trashedSpots.length + trashedCategories.length + trashedVisits.length;

  const toggleSpotSelection = (id: string) => {
    setSelectedSpotIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleRestoreSpots = async (ids: string[]) => {
    if (ids.length === 0) return;
    await repository.restoreSpots(ids);
    await reload();
    setSelectedSpotIds([]);
    notify(`${ids.length}件のスポットを復元しました`, 'success');
  };

  const handlePermanentDeleteSpots = async (spots: Spot[]) => {
    if (spots.length === 0) return;
    const ids = spots.map((s) => s.id);
    const affectedVisits = snapshot.visits.filter((v) => ids.includes(v.spotId)).length;
    const msg =
      spots.length === 1
        ? `「${spots[0].name}」を完全に削除しますか？\n\n・関連する訪問履歴・メモ（${affectedVisits}件）およびリスト所属も完全に削除されます。\n・この操作は元に戻せません。`
        : `選択した ${spots.length} 件のスポットを完全に削除しますか？\n\n・関連する訪問履歴・メモ（${affectedVisits}件）も完全に削除されます。\n・この操作は元に戻せません。`;
    if (!window.confirm(msg)) return;
    await repository.permanentDeleteSpots(ids);
    await reload();
    setSelectedSpotIds([]);
    notify(`${spots.length}件のスポットを完全削除しました`, 'info');
  };

  const handleRestoreCategory = async (cat: Category) => {
    await repository.restoreCategory(cat.id);
    await reload();
    notify(`「${cat.name}」を復元しました`, 'success');
  };

  const handlePermanentDeleteCategory = async (cat: Category) => {
    const affectedComposites = snapshot.compositeLinks
      .filter((l) => l.individualCategoryId === cat.id)
      .map((l) => snapshot.categories.find((c) => c.id === l.compositeCategoryId))
      .filter((c): c is Category => Boolean(c && c.deletedAt === null));

    const impactText =
      affectedComposites.length > 0
        ? `\n\n【他の複合リストへの影響】\n以下の複合リストからこのリストが外れます：\n・${affectedComposites.map((c) => c.name).join('\n・')}`
        : '';

    if (
      !window.confirm(
        `カテゴリー「${cat.name}」を完全に削除しますか？\n（※スポット本体・訪問履歴は削除されません）${impactText}`,
      )
    ) {
      return;
    }
    await repository.permanentDeleteCategory(cat.id);
    await reload();
    notify(`「${cat.name}」を完全削除しました`, 'info');
  };

  const handleRestoreVisit = async (visit: Visit) => {
    const result = await repository.restoreVisit(visit.id, false);
    if (result.ok) {
      await reload();
      notify('訪問履歴を復元しました', 'success');
      return;
    }

    if (result.reason === 'PARENT_SPOT_TRASHED') {
      const parentName = spotById.get(visit.spotId)?.name ?? 'スポット';
      if (
        window.confirm(
          `この履歴のスポット「${parentName}」もごみ箱にあります。\nスポットと訪問履歴をあわせて復元しますか？`,
        )
      ) {
        const res2 = await repository.restoreVisit(visit.id, true);
        if (res2.ok) {
          await reload();
          notify(`「${parentName}」と訪問履歴を復元しました`, 'success');
        } else {
          notify(res2.message ?? '復元に失敗しました', 'error');
        }
      }
      return;
    }

    notify(result.message ?? '復元できませんでした', 'error');
  };

  const handlePermanentDeleteVisit = async (visit: Visit) => {
    if (
      !window.confirm(
        `${formatDisplayDate(visit.visitDate)} の訪問履歴を完全に削除しますか？\nこの操作は元に戻せません。`,
      )
    ) {
      return;
    }
    await repository.permanentDeleteVisit(visit.id);
    await reload();
    notify('訪問履歴を完全削除しました', 'info');
  };

  const handleEmptyTrash = async () => {
    if (totalCount === 0) return;
    if (
      !window.confirm(
        `ごみ箱を空にしますか？（計 ${totalCount} 件）\n\n・スポット：${trashedSpots.length}件（関連する訪問履歴・メモも完全削除）\n・カテゴリー：${trashedCategories.length}件\n・訪問履歴：${trashedVisits.length}件\n\nこの操作は元に戻せません。`,
      )
    ) {
      return;
    }
    await repository.emptyTrash();
    await reload();
    setSelectedSpotIds([]);
    notify('ごみ箱を空にしました', 'info');
  };

  return (
    <div className="mx-auto max-w-lg pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="戻る"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-base font-extrabold text-slate-900">ごみ箱（{totalCount}）</h1>
          </div>
          {totalCount > 0 && (
            <button
              type="button"
              onClick={handleEmptyTrash}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              ごみ箱を空にする
            </button>
          )}
        </div>
      </header>

      <main className="space-y-4 p-4">
        <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
          ごみ箱のデータは自動削除されません。手動で完全削除するまで保持され、いつでも復元できます。
        </p>

        <div className="grid grid-cols-3 rounded-xl bg-slate-200/70 p-1 text-xs">
          {(
            [
              ['spots', `スポット (${trashedSpots.length})`],
              ['categories', `リスト (${trashedCategories.length})`],
              ['visits', `訪問履歴 (${trashedVisits.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setSelectedSpotIds([]);
              }}
              className={`rounded-lg py-2 font-bold transition ${
                tab === key ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* スポットタブ */}
        {tab === 'spots' && (
          <section className="space-y-2.5">
            {trashedSpots.length > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSpotIds(
                      selectedSpotIds.length === trashedSpots.length
                        ? []
                        : trashedSpots.map((s) => s.id),
                    )
                  }
                  className="font-semibold text-teal-700"
                >
                  {selectedSpotIds.length === trashedSpots.length ? '選択を全解除' : 'すべて選択'}
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={selectedSpotIds.length === 0}
                    onClick={() => handleRestoreSpots(selectedSpotIds)}
                    className="rounded-lg bg-teal-700 px-2.5 py-1 font-bold text-white disabled:opacity-40"
                  >
                    選択を復元 ({selectedSpotIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={selectedSpotIds.length === 0}
                    onClick={() =>
                      handlePermanentDeleteSpots(
                        trashedSpots.filter((s) => selectedSpotIds.includes(s.id)),
                      )
                    }
                    className="rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white disabled:opacity-40"
                  >
                    完全削除
                  </button>
                </div>
              </div>
            )}

            {trashedSpots.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs text-slate-500">
                ごみ箱にスポットはありません。
              </div>
            ) : (
              trashedSpots.map((spot) => {
                const checked = selectedSpotIds.includes(spot.id);
                return (
                  <div
                    key={spot.id}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSpotSelection(spot.id)}
                      className="text-teal-700"
                      aria-label="選択"
                    >
                      {checked ? (
                        <CheckSquare className="h-5 w-5" />
                      ) : (
                        <Square className="h-5 w-5 text-slate-300" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-900">{spot.name}</div>
                      <div className="text-[11px] text-slate-500">{spot.prefecture}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreSpots([spot.id])}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      復元
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePermanentDeleteSpots([spot])}
                      aria-label="完全削除"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* カテゴリータブ */}
        {tab === 'categories' && (
          <section className="space-y-2.5">
            {trashedCategories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs text-slate-500">
                ごみ箱にカテゴリー（制覇リスト）はありません。
              </div>
            ) : (
              trashedCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-slate-900">{cat.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {cat.type === 'composite' ? '複合制覇リスト' : '個別制覇リスト'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreCategory(cat)}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    復元
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePermanentDeleteCategory(cat)}
                    aria-label="完全削除"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </section>
        )}

        {/* 訪問履歴タブ */}
        {tab === 'visits' && (
          <section className="space-y-2.5">
            {trashedVisits.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs text-slate-500">
                ごみ箱に訪問履歴はありません。
              </div>
            ) : (
              trashedVisits.map((visit) => {
                const spot = spotById.get(visit.spotId);
                return (
                  <div
                    key={visit.id}
                    className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-900">
                        {spot?.name ?? '不明なスポット'}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-teal-700">
                        {formatDisplayDate(visit.visitDate)}
                      </div>
                      {visit.memo && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{visit.memo}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreVisit(visit)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      復元
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePermanentDeleteVisit(visit)}
                      aria-label="完全削除"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}
          </section>
        )}
      </main>
    </div>
  );
};
