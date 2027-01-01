import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  ChevronRight,
  Crown,
  Flame,
  LayoutGrid,
  List,
  Medal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { ProgressBar } from '../components/ProgressBar';
import type { TitleRank } from '../domain/titles';
import { useApp } from '../store/AppContext';

interface TitlesPageProps {
  onBack: () => void;
  onOpenSpot: (spotId: string) => void;
  onOpenList: (categoryId: string) => void;
}

interface UnifiedEarnedTitle {
  id: string;
  categoryLabel: string;
  mainText: string;
  subText: string;
  detailText: string;
  conditionText: string;
  rank: TitleRank;
  navigateAction?: {
    label: string;
    run: () => void;
  };
}

function getRankBadgeClass(rank: TitleRank): string {
  switch (rank) {
    case 'legend':
      return 'border-red-300 bg-gradient-to-r from-red-50 via-amber-50 to-red-50 text-red-800';
    case 'platinum':
      return 'border-amber-300 bg-amber-50 text-amber-900';
    case 'gold':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'silver':
      return 'border-teal-200 bg-teal-50 text-teal-800';
    case 'bronze':
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

function getStampInkStyle(rank: TitleRank): {
  outerBorder: string;
  innerBorder: string;
  text: string;
  divider: string;
  bg: string;
} {
  switch (rank) {
    case 'legend':
      return {
        outerBorder: 'border-red-600',
        innerBorder: 'border-red-500/75',
        text: 'text-red-700',
        divider: 'bg-red-500/60',
        bg: 'bg-red-50/70',
      };
    case 'platinum':
      return {
        outerBorder: 'border-amber-600',
        innerBorder: 'border-amber-500/75',
        text: 'text-amber-800',
        divider: 'bg-amber-500/60',
        bg: 'bg-amber-50/70',
      };
    case 'gold':
      return {
        outerBorder: 'border-indigo-600',
        innerBorder: 'border-indigo-500/70',
        text: 'text-indigo-800',
        divider: 'bg-indigo-500/55',
        bg: 'bg-indigo-50/60',
      };
    case 'silver':
      return {
        outerBorder: 'border-teal-700',
        innerBorder: 'border-teal-600/70',
        text: 'text-teal-800',
        divider: 'bg-teal-600/55',
        bg: 'bg-teal-50/60',
      };
    case 'bronze':
      return {
        outerBorder: 'border-stone-500',
        innerBorder: 'border-stone-400/75',
        text: 'text-stone-700',
        divider: 'bg-stone-400/60',
        bg: 'bg-stone-50/70',
      };
  }
}

function getRankIcon(rank: TitleRank) {
  switch (rank) {
    case 'legend':
      return <Crown className="h-4 w-4 shrink-0 text-red-600" />;
    case 'platinum':
      return <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />;
    case 'gold':
      return <Trophy className="h-4 w-4 shrink-0 text-indigo-600" />;
    case 'silver':
      return <Medal className="h-4 w-4 shrink-0 text-teal-700" />;
    case 'bronze':
      return <Award className="h-4 w-4 shrink-0 text-slate-600" />;
  }
}

const TitleStampBadge: React.FC<{
  item: UnifiedEarnedTitle;
  index: number;
  onInspect: (item: UnifiedEarnedTitle) => void;
}> = ({ item, index, onInspect }) => {
  const ink = getStampInkStyle(item.rank);
  const tilt = index % 3 === 0 ? '-rotate-3' : index % 3 === 1 ? 'rotate-2' : '-rotate-1';

  return (
    <button
      type="button"
      onClick={() => onInspect(item)}
      className="group flex flex-col items-center rounded-2xl border border-stone-200/80 bg-[#fdfbf7] px-2.5 py-4 text-center shadow-2xs transition active:scale-[0.98] hover:border-stone-300"
    >
      {/* 丸いスタンプ本体 */}
      <div
        className={`relative flex h-32 w-32 items-center justify-center rounded-full border-[3px] p-1.5 ${ink.outerBorder} ${ink.bg} ${tilt} transition-transform group-hover:scale-[1.02]`}
      >
        <div
          className={`flex h-full w-full flex-col items-center justify-between rounded-full border border-dashed px-2 py-2 ${ink.innerBorder} ${ink.text}`}
        >
          <span className="font-serif text-[9px] font-bold tracking-wider opacity-90">
            {item.categoryLabel}
          </span>
          <span className={`h-px w-14 ${ink.divider}`} />
          <span className="line-clamp-3 break-words font-serif text-[12px] font-black leading-snug tracking-tight">
            {item.mainText}
          </span>
          <span className={`h-px w-14 ${ink.divider}`} />
          <span className="font-mono text-[10px] font-extrabold tracking-wide">
            {item.subText}
          </span>
        </div>
      </div>

      {/* 下部キャプション */}
      <div className="mt-2.5 w-full truncate text-[11px] font-bold text-slate-700">
        {item.mainText}
      </div>
      <div className="mt-0.5 line-clamp-1 text-[10px] text-slate-500">{item.detailText}</div>
    </button>
  );
};

const TITLES_VIEW_STORAGE_KEY = 'spot-conquest:titles-view-mode';
const TITLES_TAB_STORAGE_KEY = 'spot-conquest:titles-tab';

export const TitlesPage: React.FC<TitlesPageProps> = ({ onBack, onOpenSpot, onOpenList }) => {
  const { titles } = useApp();
  const [tab, setTab] = useState<'all' | 'milestones' | 'lists' | 'spots'>(() => {
    try {
      const saved = window.sessionStorage.getItem(TITLES_TAB_STORAGE_KEY);
      if (saved === 'all' || saved === 'milestones' || saved === 'lists' || saved === 'spots') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'all';
  });
  const [viewMode, setViewMode] = useState<'stamp' | 'list'>(() => {
    try {
      const saved = window.localStorage.getItem(TITLES_VIEW_STORAGE_KEY);
      if (saved === 'stamp' || saved === 'list') return saved;
    } catch {
      // ignore storage errors
    }
    return 'stamp';
  });
  const [selectedStamp, setSelectedStamp] = useState<UnifiedEarnedTitle | null>(null);

  const handleChangeTab = (next: 'all' | 'milestones' | 'lists' | 'spots') => {
    setTab(next);
    try {
      window.sessionStorage.setItem(TITLES_TAB_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleChangeViewMode = (next: 'stamp' | 'list') => {
    setViewMode(next);
    try {
      window.localStorage.setItem(TITLES_VIEW_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const allEarnedItems = useMemo<UnifiedEarnedTitle[]>(() => {
    const items: UnifiedEarnedTitle[] = [];

    for (const l of titles.listTitles) {
      items.push({
        id: l.id,
        categoryLabel: l.level === 'kiwami' ? '極・リスト制覇' : 'リスト制覇',
        mainText: l.title,
        subText: l.rateText,
        detailText:
          l.level === 'kiwami' ? '全スポット現地達成' : `制覇率 ${l.rateText}`,
        conditionText:
          l.level === 'kiwami'
            ? 'リスト内全スポットを現地GPS達成（100.0%）'
            : l.level === 'complete'
              ? 'リスト内全スポットを訪問達成（100.0%）'
              : `制覇率 50%以上到達（現在 ${l.rateText}）`,
        rank: l.rank,
        navigateAction: {
          label: 'このリストを見る',
          run: () => onOpenList(l.categoryId),
        },
      });
    }

    for (const s of titles.spotTitles) {
      items.push({
        id: s.id,
        categoryLabel: 'スポット常連',
        mainText: s.title,
        subText: `${s.visitCount}回訪問`,
        detailText:
          s.nextThreshold && s.nextSuffix
            ? `あと${s.nextThreshold - s.visitCount}回で「${s.nextSuffix}」`
            : '最高位到達！',
        conditionText: `${s.spotName} へ ${s.threshold}回以上訪問（累計 ${s.visitCount}回）`,
        rank: s.rank,
        navigateAction: {
          label: 'このスポットを見る',
          run: () => onOpenSpot(s.spotId),
        },
      });
    }

    for (const m of titles.unlockedMilestones) {
      items.push({
        id: m.id,
        categoryLabel: 'やり込み実績',
        mainText: m.title,
        subText: `${m.target}${m.unit}達成`,
        detailText: m.description,
        conditionText: `達成条件：${m.target}${m.unit}（達成済み）`,
        rank: m.rank,
      });
    }

    return items;
  }, [titles, onOpenList, onOpenSpot]);

  const milestoneStampItems = useMemo(
    () => allEarnedItems.filter((x) => x.categoryLabel === 'やり込み実績'),
    [allEarnedItems],
  );
  const listStampItems = useMemo(
    () => allEarnedItems.filter((x) => x.categoryLabel.includes('リスト制覇')),
    [allEarnedItems],
  );
  const spotStampItems = useMemo(
    () => allEarnedItems.filter((x) => x.categoryLabel === 'スポット常連'),
    [allEarnedItems],
  );

  const renderEarnedCollection = (items: UnifiedEarnedTitle[], emptyText: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs leading-relaxed text-slate-500">
          {emptyText}
        </div>
      );
    }

    if (viewMode === 'stamp') {
      return (
        <div className="grid grid-cols-2 gap-3">
          {items.map((item, idx) => (
            <TitleStampBadge
              key={item.id}
              item={item}
              index={idx}
              onInspect={setSelectedStamp}
            />
          ))}
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {items.map((item) => {
          const canNavigate = Boolean(item.navigateAction);
          const Tag = canNavigate ? 'button' : 'div';
          return (
            <Tag
              key={item.id}
              {...(item.navigateAction
                ? { type: 'button' as const, onClick: item.navigateAction.run }
                : {})}
              className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left shadow-2xs transition ${
                canNavigate ? 'active:scale-[0.99]' : ''
              } ${getRankBadgeClass(item.rank)}`}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-2xs">
                {getRankIcon(item.rank)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-extrabold">{item.mainText}</div>
                <div className="mt-0.5 text-[11px] opacity-80">{item.detailText}</div>
              </div>
              {canNavigate ? (
                <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
              ) : (
                <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold">
                  達成
                </span>
              )}
            </Tag>
          );
        })}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-lg pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-3 py-3">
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
            <h1 className="text-base font-extrabold text-slate-900">称号コレクション</h1>
            <p className="text-[11px] text-slate-500">獲得済み：{titles.totalUnlockedCount}個</p>
          </div>

          {/* スタンプ表示 / リスト表示 切替 */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => handleChangeViewMode('stamp')}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-bold transition ${
                viewMode === 'stamp' ? 'bg-teal-700 text-white' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              スタンプ
            </button>
            <button
              type="button"
              onClick={() => handleChangeViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-bold transition ${
                viewMode === 'list' ? 'bg-teal-700 text-white' : 'text-slate-600'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              リスト
            </button>
          </div>
        </div>
      </header>

      <main className="space-y-4 p-4">
        {/* サマリーカード */}
        <section className="grid grid-cols-3 gap-2 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/80 via-white to-teal-50/50 p-3.5 text-center shadow-xs">
          <div>
            <div className="text-[10px] font-bold text-slate-500">やり込み・現地</div>
            <div className="mt-0.5 text-xl font-black text-amber-700">
              {titles.unlockedMilestones.length}
            </div>
          </div>
          <div className="border-x border-slate-200/70">
            <div className="text-[10px] font-bold text-slate-500">リスト制覇</div>
            <div className="mt-0.5 text-xl font-black text-teal-700">
              {titles.listTitles.length}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-500">スポット常連</div>
            <div className="mt-0.5 text-xl font-black text-indigo-700">
              {titles.spotTitles.length}
            </div>
          </div>
        </section>

        {/* タブ切替（獲得済みすべて＋種別ごと） */}
        <div className="grid grid-cols-4 rounded-xl bg-slate-200/70 p-1 text-[11px]">
          {(
            [
              ['all', `すべて(${titles.totalUnlockedCount})`],
              ['milestones', `やり込み(${titles.unlockedMilestones.length})`],
              ['lists', `リスト(${titles.listTitles.length})`],
              ['spots', `スポット(${titles.spotTitles.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleChangeTab(key)}
              className={`rounded-lg py-2 font-bold transition ${
                tab === key ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 獲得済みすべて一覧 */}
        {tab === 'all' && (
          <div className="space-y-4">
            <section className="space-y-2.5">
              {renderEarnedCollection(
                allEarnedItems,
                'まだ獲得した称号はありません。スポット訪問や現地GPSチェックインを重ねると、ここに称号スタンプが貯まっていきます！',
              )}
            </section>

            {/* 段階開示：次に目指せるやり込み称号も下部に控えめに表示 */}
            {titles.nextMilestones.length > 0 && (
              <section className="space-y-2 pt-2">
                <div className="flex items-center gap-1.5 px-1 text-xs font-bold text-slate-600">
                  <Flame className="h-3.5 w-3.5 text-orange-500" />
                  <span>次に目指せるやり込み称号</span>
                </div>
                {titles.nextMilestones.map((item) => {
                  const pct = item.target > 0 ? (item.current / item.target) * 100 : 0;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-800">{item.title}</span>
                        <span className="text-xs font-bold text-teal-700">
                          {item.current} / {item.target}
                          {item.unit}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{item.description}</p>
                      <div className="mt-2">
                        <ProgressBar rate={pct} size="sm" />
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {/* やり込み・現地実績 */}
        {tab === 'milestones' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="px-1 text-xs font-bold text-slate-700">
                獲得済み（{titles.unlockedMilestones.length}）
              </h2>
              {renderEarnedCollection(
                milestoneStampItems,
                'まだ獲得したやり込み称号はありません。現地チェックインや訪問記録を重ねてみましょう！',
              )}
            </section>

            {titles.nextMilestones.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center gap-1.5 px-1 text-xs font-bold text-slate-600">
                  <Flame className="h-3.5 w-3.5 text-orange-500" />
                  <span>次に目指せる称号</span>
                </div>
                {titles.nextMilestones.map((item) => {
                  const pct = item.target > 0 ? (item.current / item.target) * 100 : 0;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-800">{item.title}</span>
                        <span className="text-xs font-bold text-teal-700">
                          {item.current} / {item.target}
                          {item.unit}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{item.description}</p>
                      <div className="mt-2">
                        <ProgressBar rate={pct} size="sm" />
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {/* リスト制覇称号 */}
        {tab === 'lists' && (
          <section className="space-y-2">
            {renderEarnedCollection(
              listStampItems,
              'まだリスト制覇称号はありません。制覇リストが 50%・100% に到達すると自動で称号が授与されます（全スポット現地GPS達成で「【極】完全制覇」）。',
            )}
          </section>
        )}

        {/* スポット常連称号 */}
        {tab === 'spots' && (
          <section className="space-y-2">
            <p className="px-1 text-[11px] text-slate-500">
              同一スポットの訪問回数：3回「常連」／5回「マスター」／10回「グランドマスター」／20回「レジェンド」／50回「殿堂入り」
            </p>
            {renderEarnedCollection(
              spotStampItems,
              'まだスポット常連称号はありません。同じスポットへ3回以上訪問すると称号が授与されます。',
            )}
          </section>
        )}
      </main>

      {/* 拡大スタンプ詳細モーダル（スタンプ表示時は全称号共通） */}
      <Modal
        open={selectedStamp !== null}
        title="獲得済み称号の詳細"
        onClose={() => setSelectedStamp(null)}
      >
        {selectedStamp && (() => {
          const ink = getStampInkStyle(selectedStamp.rank);
          return (
            <div className="flex flex-col items-center py-2 text-center">
              <div
                className={`relative flex h-44 w-44 -rotate-3 items-center justify-center rounded-full border-[3.5px] p-2 ${ink.outerBorder} ${ink.bg}`}
              >
                <div
                  className={`flex h-full w-full flex-col items-center justify-between rounded-full border border-dashed px-3 py-3 ${ink.innerBorder} ${ink.text}`}
                >
                  <span className="font-serif text-[10px] font-bold tracking-wider opacity-90">
                    {selectedStamp.categoryLabel}
                  </span>
                  <span className={`h-px w-16 ${ink.divider}`} />
                  <span className="break-words font-serif text-[15px] font-black leading-snug">
                    {selectedStamp.mainText}
                  </span>
                  <span className={`h-px w-16 ${ink.divider}`} />
                  <span className="font-mono text-[11px] font-extrabold">
                    {selectedStamp.subText}
                  </span>
                </div>
              </div>

              <h3 className="mt-4 text-base font-extrabold text-slate-900">
                {selectedStamp.mainText}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {selectedStamp.detailText}
              </p>
              <div className="mt-3 rounded-xl bg-slate-50 px-4 py-2 text-xs font-bold text-teal-800">
                {selectedStamp.conditionText}
              </div>

              <button
                type="button"
                onClick={() => setSelectedStamp(null)}
                className="mt-5 w-full rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
              >
                閉じる
              </button>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
