import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Circle,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import {
  AchievementStamp,
  StampCelebrationOverlay,
  type StampCelebrationData,
} from '../components/AchievementStamp';
import { ProgressBar } from '../components/ProgressBar';
import { calculateStatsForSpots } from '../domain/conquest';
import {
  findNearbySpots,
  formatDistanceText,
  getCurrentBrowserPosition,
  GPS_CHECKIN_RADIUS_METERS,
  type BrowserPositionResult,
} from '../domain/gps';
import { formatDisplayDate, summarizeSpotVisits } from '../domain/visits';
import { useApp } from '../store/AppContext';

interface HomePageProps {
  onOpenSpot: (spotId: string) => void;
  onGoLists: () => void;
  onGoTitles: () => void;
}

function formatJapaneseToday(): string {
  const now = new Date();
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日（${weekdays[now.getDay()]}）`;
}

export const HomePage: React.FC<HomePageProps> = ({
  onOpenSpot,
  onGoLists,
  onGoTitles,
}) => {
  const {
    repository,
    snapshot,
    activeSpots,
    activeCategories,
    activeVisitsBySpot,
    titles,
    reload,
    notify,
  } = useApp();

  const [position, setPosition] = useState<BrowserPositionResult | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locMessage, setLocMessage] = useState<string | null>(null);
  const [checkingSpotId, setCheckingSpotId] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<StampCelebrationData | null>(null);

  const refreshLocation = useCallback(async () => {
    setLocLoading(true);
    setLocMessage(null);
    try {
      const pos = await getCurrentBrowserPosition();
      setPosition(pos);
    } catch (err) {
      setPosition(null);
      setLocMessage(
        err instanceof Error ? err.message : '現在地を取得できませんでした。',
      );
    } finally {
      setLocLoading(false);
    }
  }, []);

  // 確定仕様（2：A）：ホーム画面を開いたら自動で現在地を取得
  useEffect(() => {
    if (activeSpots.length > 0) {
      void refreshLocation();
    }
  }, [activeSpots.length, refreshLocation]);

  const overallStats = useMemo(
    () => calculateStatsForSpots(activeSpots, activeVisitsBySpot),
    [activeSpots, activeVisitsBySpot],
  );

  const nearby = useMemo(() => {
    if (!position) return null;
    return findNearbySpots(
      activeSpots,
      position.latitude,
      position.longitude,
      GPS_CHECKIN_RADIUS_METERS,
      3,
    );
  }, [position, activeSpots]);

  const spotById = useMemo(
    () => new Map(activeSpots.map((s) => [s.id, s])),
    [activeSpots],
  );

  const recentVisits = useMemo(() => {
    return snapshot.visits
      .filter((v) => v.deletedAt === null && spotById.has(v.spotId))
      .sort((a, b) => {
        const da = a.visitDate ?? '';
        const db = b.visitDate ?? '';
        if (da !== db) return db.localeCompare(da);
        return b.createdAt.localeCompare(a.createdAt);
      })
      .slice(0, 3);
  }, [snapshot.visits, spotById]);

  const handleQuickCheckIn = async (spotId: string, spotName: string, distanceMeters: number) => {
    if (checkingSpotId) return;
    setCheckingSpotId(spotId);
    try {
      const { visit, upgraded } = await repository.gpsCheckIn(spotId, distanceMeters);
      await reload();
      setCelebration({
        spotName,
        visitDate: visit.visitDate,
        distanceMeters,
        upgraded,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'チェックインに失敗しました', 'error');
    } finally {
      setCheckingSpotId(null);
    }
  };

  return (
    <div className="mx-auto max-w-lg pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 py-3.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">スポット制覇</h1>
            <p className="text-[11px] text-slate-500">{formatJapaneseToday()}</p>
          </div>
          <button
            type="button"
            onClick={onGoTitles}
            aria-label="称号コレクション"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
          >
            <Trophy className="h-4 w-4 text-amber-600" />
            <span>称号 {titles.totalUnlockedCount}</span>
          </button>
        </div>
      </header>

      <main className="space-y-5 p-4">
        {/* 1. 今すぐチェックインできるスポット（現地自動検知） */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
              <Compass className="h-4 w-4 text-teal-700" />
              <span>現在地チェックイン</span>
            </div>
            <button
              type="button"
              disabled={locLoading || activeSpots.length === 0}
              onClick={() => void refreshLocation()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw className={`h-3 w-3 ${locLoading ? 'animate-spin' : ''}`} />
              更新
            </button>
          </div>

          {activeSpots.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-4 text-center text-xs leading-relaxed text-slate-500">
              スポットを登録すると、現地に近づいたときにここからワンタップで「達成」スタンプを押せるようになります。
              <div className="mt-3">
                <button
                  type="button"
                  onClick={onGoLists}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white"
                >
                  リストを作成する
                </button>
              </div>
            </div>
          ) : locLoading && !position ? (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 py-5 text-xs font-medium text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              <span>近くのスポットを探しています...</span>
            </div>
          ) : locMessage && !position ? (
            <div className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
              <p>{locMessage}</p>
              <button
                type="button"
                onClick={() => void refreshLocation()}
                className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                <Navigation className="h-3 w-3" />
                現在地を再確認する
              </button>
            </div>
          ) : nearby && nearby.checkInReady.length > 0 ? (
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-extrabold text-red-700">
                <Navigation className="h-3 w-3" />
                今すぐチェックインできる場所があります！
              </div>

              {nearby.checkInReady.map((item) => {
                const visits = activeVisitsBySpot.get(item.spot.id) ?? [];
                const summary = summarizeSpotVisits(visits);
                const busy = checkingSpotId === item.spot.id;

                return (
                  <div
                    key={item.spot.id}
                    className="rounded-2xl border border-red-200 bg-gradient-to-br from-red-50/70 via-white to-orange-50/40 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenSpot(item.spot.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-base font-extrabold text-slate-900">
                          {item.spot.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {item.spot.prefecture} ・ 現在地から約{' '}
                          <span className="font-extrabold text-red-600">
                            {formatDistanceText(item.distanceMeters)}
                          </span>
                        </div>
                      </button>
                      {summary.hasGpsAchieved && <AchievementStamp size="xs" />}
                    </div>

                    <div className="mt-3 flex gap-2">
                      {summary.hasGpsVisitedToday ? (
                        <div className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-extrabold text-red-700">
                          <CheckCircle2 className="h-4 w-4" />
                          本日 現地達成済み
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleQuickCheckIn(
                              item.spot.id,
                              item.spot.name,
                              item.distanceMeters,
                            )
                          }
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-red-700 active:scale-[0.99] disabled:opacity-60"
                        >
                          {busy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Navigation className="h-4 w-4" />
                          )}
                          {summary.hasVisitedToday
                            ? '現地チェックインで「達成」に昇格'
                            : '現地チェックインして「達成」を押す'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenSpot(item.spot.id)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        詳細
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : nearby ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                現在地から {GPS_CHECKIN_RADIUS_METERS}m 以内にチェックイン可能なスポットはありません
                {position && Number.isFinite(position.accuracy) && (
                  <span className="ml-1 text-[11px] text-slate-400">
                    （精度 ±{Math.round(position.accuracy)}m）
                  </span>
                )}
              </div>

              {nearby.nearestOutside.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-bold text-slate-500">
                    現在地から近いスポット
                  </div>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                    {nearby.nearestOutside.map((item) => {
                      const visits = activeVisitsBySpot.get(item.spot.id) ?? [];
                      const isVisited = visits.length > 0;
                      const isGps = visits.some((v) => v.checkInMethod === 'gps');
                      return (
                        <button
                          key={item.spot.id}
                          type="button"
                          onClick={() => onOpenSpot(item.spot.id)}
                          className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50"
                        >
                          {isGps ? (
                            <AchievementStamp size="xs" />
                          ) : isVisited ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-orange-500" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-slate-800">
                              {item.spot.name}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {item.spot.prefecture}
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-bold text-teal-700">
                            約{formatDistanceText(item.distanceMeters)}
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </section>

        {/* 2. 落ち着いた記録サマリー */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">これまでの足跡</h2>
            <button
              type="button"
              onClick={onGoLists}
              className="inline-flex items-center gap-0.5 text-xs font-bold text-teal-700 hover:underline"
            >
              リストを見る（{activeCategories.length}）
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-[10px] font-semibold text-slate-500">訪問済み</div>
              <div className="mt-1 text-lg font-black text-teal-700">
                {overallStats.visitedCount}
                <span className="text-xs font-normal text-slate-400">
                  /{overallStats.totalCount}
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-red-50/60 p-3">
              <div className="text-[10px] font-semibold text-red-700/80">現地達成</div>
              <div className="mt-1 text-lg font-black text-red-600">
                {overallStats.gpsAchievedCount}
              </div>
            </div>
            <button
              type="button"
              onClick={onGoTitles}
              className="rounded-xl bg-amber-50/70 p-3 transition hover:bg-amber-100/70"
            >
              <div className="text-[10px] font-semibold text-amber-800/80">獲得称号</div>
              <div className="mt-1 text-lg font-black text-amber-700">
                {titles.totalUnlockedCount}
              </div>
            </button>
          </div>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
              <span>全スポット制覇率</span>
              <span className="font-bold text-teal-700">{overallStats.rateText}</span>
            </div>
            <ProgressBar rate={overallStats.rate} size="sm" />
          </div>
        </section>

        {/* 3. 最近の訪問記録（直近3件） */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-slate-800">
            <Calendar className="h-4 w-4 text-teal-700" />
            <span>最近の訪問記録</span>
          </div>

          {recentVisits.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-400">
              訪問を記録すると、最近の足跡がここに表示されます。
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentVisits.map((visit) => {
                const spot = spotById.get(visit.spotId);
                if (!spot) return null;
                return (
                  <button
                    key={visit.id}
                    type="button"
                    onClick={() => onOpenSpot(spot.id)}
                    className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50/70"
                  >
                    {visit.checkInMethod === 'gps' ? (
                      <AchievementStamp size="xs" />
                    ) : (
                      <MapPin className="h-4 w-4 shrink-0 text-orange-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {spot.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {formatDisplayDate(visit.visitDate)}
                        </span>
                      </div>
                      {visit.memo && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{visit.memo}</p>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <StampCelebrationOverlay data={celebration} onClose={() => setCelebration(null)} />
    </div>
  );
};
