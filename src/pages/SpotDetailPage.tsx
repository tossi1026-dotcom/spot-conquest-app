import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Crown,
  Edit3,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AchievementStamp,
  StampCelebrationOverlay,
  type StampCelebrationData,
} from '../components/AchievementStamp';
import { SpotFormModal } from '../components/SpotFormModal';
import { VisitFormModal } from '../components/VisitFormModal';
import { getSpotRegionName, matchesCategoryAreaFilter } from '../domain/conquest';
import {
  evaluateGpsCheckIn,
  formatDistanceText,
  getCurrentBrowserPosition,
  GPS_CHECKIN_RADIUS_METERS,
} from '../domain/gps';
import { getNextSpotTitleHint, getSpotTitleProgress } from '../domain/titles';
import { formatDisplayDate, getTodayDateString, summarizeSpotVisits } from '../domain/visits';
import { useApp } from '../store/AppContext';
import type { Visit } from '../types/models';

interface SpotDetailPageProps {
  spotId: string;
  onBack: () => void;
  onOpenList: (categoryId: string) => void;
  onFocusOnMap: (spotId: string) => void;
}

export const SpotDetailPage: React.FC<SpotDetailPageProps> = ({
  spotId,
  onBack,
  onOpenList,
  onFocusOnMap,
}) => {
  const {
    repository,
    snapshot,
    activeSpots,
    activeCategories,
    activeIndividualCategories,
    reload,
    notify,
  } = useApp();

  const spot = activeSpots.find((s) => s.id === spotId);

  const [editSpotOpen, setEditSpotOpen] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState<Visit | null>(null);
  const [todayBusy, setTodayBusy] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<StampCelebrationData | null>(null);

  const spotVisits = useMemo(
    () => snapshot.visits.filter((v) => v.spotId === spotId),
    [snapshot.visits, spotId],
  );

  const summary = useMemo(() => summarizeSpotVisits(spotVisits), [spotVisits]);

  const belongingCategories = useMemo(() => {
    const individualIds = new Set(
      snapshot.categorySpots.filter((cs) => cs.spotId === spotId).map((cs) => cs.categoryId),
    );
    const activeCatMap = new Map(activeCategories.map((c) => [c.id, c]));
    const result = Array.from(individualIds)
      .map((id) => activeCatMap.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    // Also find composite lists that include any of those individual lists
    const compositeIds = new Set(
      snapshot.compositeLinks
        .filter((l) => individualIds.has(l.individualCategoryId))
        .map((l) => l.compositeCategoryId),
    );
    for (const cid of compositeIds) {
      const comp = activeCatMap.get(cid);
      if (comp && spot && matchesCategoryAreaFilter(spot, comp)) {
        result.push(comp);
      }
    }
    return result;
  }, [snapshot.categorySpots, snapshot.compositeLinks, activeCategories, spotId, spot]);

  const spotTitle = useMemo(
    () => (spot ? getSpotTitleProgress(spot.id, spot.name, summary.visitCount) : null),
    [spot, summary.visitCount],
  );
  const nextTitleHint = useMemo(
    () => (summary.visitCount > 0 ? getNextSpotTitleHint(summary.visitCount) : null),
    [summary.visitCount],
  );

  if (!spot) {
    return (
      <div className="mx-auto max-w-lg p-6 text-center">
        <p className="text-sm text-slate-600">スポットが見つかりません（ごみ箱へ移動された可能性があります）。</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white"
        >
          戻る
        </button>
      </div>
    );
  }

  const handleTodayVisit = async () => {
    if (summary.hasVisitedToday || todayBusy) return;
    setTodayBusy(true);
    try {
      await repository.addVisit(spot.id, getTodayDateString(), '');
      await reload();
      notify(`「${spot.name}」の本日訪問（手動）を記録しました`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '登録に失敗しました', 'error');
    } finally {
      setTodayBusy(false);
    }
  };

  const handleGpsCheckIn = async () => {
    if (summary.hasGpsVisitedToday || gpsBusy) return;
    setGpsBusy(true);
    setGpsNotice(null);
    try {
      const pos = await getCurrentBrowserPosition();
      const evalResult = evaluateGpsCheckIn(
        spot,
        pos.latitude,
        pos.longitude,
        GPS_CHECKIN_RADIUS_METERS,
        pos.accuracy,
      );
      if (!evalResult.allowed) {
        setGpsNotice(evalResult.message);
        notify(`現在地から約${formatDistanceText(evalResult.distanceMeters)}離れています`, 'info');
        return;
      }

      const { visit, upgraded } = await repository.gpsCheckIn(spot.id, evalResult.distanceMeters);
      await reload();
      setCelebration({
        spotName: spot.name,
        visitDate: visit.visitDate,
        distanceMeters: evalResult.distanceMeters,
        upgraded,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '位置情報の取得に失敗しました。';
      setGpsNotice(msg);
      notify(msg, 'error');
    } finally {
      setGpsBusy(false);
    }
  };

  const handleTrashSpot = async () => {
    if (
      !window.confirm(
        `「${spot.name}」をごみ箱へ移動しますか？\n（※訪問履歴・メモ・所属リスト情報は保持され、ごみ箱から復元できます）`,
      )
    ) {
      return;
    }
    await repository.softDeleteSpots([spot.id]);
    await reload();
    notify(`「${spot.name}」をごみ箱へ移動しました`, 'info');
    onBack();
  };

  const handleTrashVisit = async (visit: Visit) => {
    if (
      !window.confirm(
        `${formatDisplayDate(visit.visitDate)} の訪問履歴をごみ箱へ移動しますか？\n（※ごみ箱から復元できます）`,
      )
    ) {
      return;
    }
    await repository.softDeleteVisit(visit.id);
    await reload();
    notify('訪問履歴をごみ箱へ移動しました', 'info');
  };

  return (
    <div className="mx-auto max-w-lg pb-24">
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
          <h1 className="min-w-0 flex-1 truncate text-base font-extrabold text-slate-900">
            {spot.name}
          </h1>
          <button
            type="button"
            onClick={() => setEditSpotOpen(true)}
            aria-label="スポットを編集"
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleTrashSpot}
            aria-label="スポットをごみ箱へ移動"
            className="rounded-xl p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="space-y-4 p-4">
        {/* 基本情報 */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          {summary.hasGpsAchieved && (
            <div className="pointer-events-none absolute -right-2 -top-2 rotate-[-12deg] opacity-95">
              <AchievementStamp date={summary.latestGpsDate} size="md" />
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div className={summary.hasGpsAchieved ? 'pr-20' : ''}>
              {spotTitle && (
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-900 shadow-2xs">
                  <Crown className="h-3.5 w-3.5 text-amber-600" />
                  <span>{spotTitle.title}</span>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-teal-600" />
                {spot.prefecture}（{getSpotRegionName(spot)}）
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                緯度 {spot.latitude.toFixed(4)} / 経度 {spot.longitude.toFixed(4)}
              </div>
              <button
                type="button"
                onClick={() => onFocusOnMap(spot.id)}
                className="mt-2.5 inline-flex items-center gap-1 rounded-xl bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
              >
                <MapIcon className="h-3.5 w-3.5" />
                地図で見る
              </button>
            </div>
          </div>

          {belongingCategories.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
              {belongingCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onOpenList(cat.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    cat.type === 'composite'
                      ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 訪問サマリー & 登録ボタン */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-[10px] font-semibold text-slate-500">状況</div>
              <div
                className={`mt-1 text-sm font-extrabold ${
                  summary.hasGpsAchieved
                    ? 'text-red-600'
                    : summary.isVisited
                      ? 'text-orange-600'
                      : 'text-slate-400'
                }`}
              >
                {summary.hasGpsAchieved
                  ? '現地達成'
                  : summary.isVisited
                    ? '訪問済み'
                    : '未訪問'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-[10px] font-semibold text-slate-500">訪問回数</div>
              <div className="mt-1 text-sm font-extrabold text-slate-900">
                {summary.visitCount}回
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-[10px] font-semibold text-slate-500">最終訪問日</div>
              <div className="mt-1 text-xs font-bold text-slate-800">
                {summary.isVisited ? formatDisplayDate(summary.lastVisitDate) : '—'}
              </div>
            </div>
          </div>

          {summary.isVisited && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 px-1 text-[11px] text-slate-500">
              <span>初回：{formatDisplayDate(summary.firstVisitDate)}</span>
              {nextTitleHint && (
                <span className="font-semibold text-amber-700">
                  あと{nextTitleHint.remaining}回で「{nextTitleHint.suffix}」
                </span>
              )}
            </div>
          )}

          {/* 現地GPSチェックインボタン */}
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              disabled={summary.hasGpsVisitedToday || gpsBusy}
              onClick={handleGpsCheckIn}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-extrabold transition ${
                summary.hasGpsVisitedToday
                  ? 'border border-red-200 bg-red-50 text-red-600'
                  : 'bg-red-600 text-white shadow-sm hover:bg-red-700 active:scale-[0.99] disabled:opacity-60'
              }`}
            >
              {gpsBusy ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  現在地を取得して判定中...
                </>
              ) : summary.hasGpsVisitedToday ? (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  本日 現地チェックイン達成済み
                </>
              ) : summary.hasVisitedToday ? (
                <>
                  <Navigation className="h-5 w-5" />
                  現地でチェックインして「達成」に昇格
                </>
              ) : (
                <>
                  <Navigation className="h-5 w-5" />
                  現地でチェックイン（{GPS_CHECKIN_RADIUS_METERS}m以内で達成スタンプ）
                </>
              )}
            </button>

            {gpsNotice && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                {gpsNotice}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={summary.hasVisitedToday || todayBusy}
                onClick={handleTodayVisit}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                  summary.hasVisitedToday
                    ? 'bg-orange-100 text-orange-700'
                    : 'bg-orange-500 text-white hover:bg-orange-600'
                }`}
              >
                {summary.hasVisitedToday ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    本日訪問済み
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    今日訪問した（手動）
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingVisit(null);
                  setVisitModalOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-teal-700 bg-white px-3 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-50"
              >
                <Plus className="h-4 w-4" />
                過去日・メモ追加
              </button>
            </div>
          </div>
        </section>

        {/* 訪問履歴タイムライン */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-800">
              訪問履歴・メモ（{summary.visitCount}件）
            </h2>
          </div>

          {summary.sortedVisits.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              まだ訪問履歴がありません。「今日訪問した」または「訪問履歴を追加」から記録できます。
            </div>
          ) : (
            <div className="space-y-2">
              {summary.sortedVisits.map((visit) => (
                <div
                  key={visit.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Calendar className="h-4 w-4 text-teal-600" />
                      <span>{formatDisplayDate(visit.visitDate)}</span>
                      {visit.checkInMethod === 'gps' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                          <Navigation className="h-2.5 w-2.5" />
                          現地達成
                          {visit.checkInDistanceMeters !== undefined
                            ? ` (${formatDistanceText(visit.checkInDistanceMeters)})`
                            : ''}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          手動登録
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVisit(visit);
                          setVisitModalOpen(true);
                        }}
                        aria-label="履歴を編集"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTrashVisit(visit)}
                        aria-label="履歴をごみ箱へ移動"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {visit.memo ? (
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {visit.memo}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-slate-400">メモなし</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <SpotFormModal
        open={editSpotOpen}
        onClose={() => setEditSpotOpen(false)}
        editingSpot={spot}
        individualCategories={activeIndividualCategories}
        onSubmit={async (data) => {
          await repository.updateSpot(spot.id, data);
          await reload();
          notify('スポット情報を更新しました', 'success');
        }}
      />

      <VisitFormModal
        open={visitModalOpen}
        onClose={() => {
          setVisitModalOpen(false);
          setEditingVisit(null);
        }}
        spotName={spot.name}
        editingVisit={editingVisit}
        onSubmit={async (visitDate, memo) => {
          if (editingVisit) {
            await repository.updateVisit(editingVisit.id, visitDate, memo);
            await reload();
            notify('訪問履歴を更新しました', 'success');
          } else {
            await repository.addVisit(spot.id, visitDate, memo);
            await reload();
            notify('訪問履歴を追加しました', 'success');
          }
        }}
      />
      <StampCelebrationOverlay data={celebration} onClose={() => setCelebration(null)} />
    </div>
  );
};
