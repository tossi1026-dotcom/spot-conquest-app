import React, { useState } from 'react';
import { ArrowLeft, Award, ChevronRight, Crown, Flame, Medal, Sparkles, Trophy } from 'lucide-react';
import { ProgressBar } from '../components/ProgressBar';
import type { TitleRank } from '../domain/titles';
import { useApp } from '../store/AppContext';

interface TitlesPageProps {
  onBack: () => void;
  onOpenSpot: (spotId: string) => void;
  onOpenList: (categoryId: string) => void;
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

export const TitlesPage: React.FC<TitlesPageProps> = ({ onBack, onOpenSpot, onOpenList }) => {
  const { titles } = useApp();
  const [tab, setTab] = useState<'milestones' | 'lists' | 'spots'>('milestones');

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
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-extrabold text-slate-900">称号コレクション</h1>
            <p className="text-[11px] text-slate-500">獲得済み：{titles.totalUnlockedCount}個</p>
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

        {/* タブ切替 */}
        <div className="grid grid-cols-3 rounded-xl bg-slate-200/70 p-1 text-xs">
          {(
            [
              ['milestones', `やり込み (${titles.unlockedMilestones.length})`],
              ['lists', `リスト (${titles.listTitles.length})`],
              ['spots', `スポット (${titles.spotTitles.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg py-2 font-bold transition ${
                tab === key ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* やり込み・現地実績 */}
        {tab === 'milestones' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="px-1 text-xs font-bold text-slate-700">
                獲得済み（{titles.unlockedMilestones.length}）
              </h2>
              {titles.unlockedMilestones.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                  まだ獲得したやり込み称号はありません。現地チェックインや訪問記録を重ねてみましょう！
                </div>
              ) : (
                titles.unlockedMilestones.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center gap-3 rounded-2xl border p-3.5 shadow-2xs ${getRankBadgeClass(item.rank)}`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-2xs">
                      {getRankIcon(item.rank)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold">{item.title}</div>
                      <div className="mt-0.5 text-[11px] opacity-80">{item.description}</div>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold">
                      達成
                    </span>
                  </div>
                ))
              )}
            </section>

            {/* 段階開示：次の1ステップだけ表示 */}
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
            {titles.listTitles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs leading-relaxed text-slate-500">
                まだリスト制覇称号はありません。
                <br />
                制覇リストが 50%・100% に到達すると自動で称号が授与されます（全スポット現地GPS達成で「【極】完全制覇」）。
              </div>
            ) : (
              titles.listTitles.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenList(item.categoryId)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left shadow-2xs transition active:scale-[0.99] ${getRankBadgeClass(item.rank)}`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-2xs">
                    {getRankIcon(item.rank)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold">{item.title}</div>
                    <div className="mt-0.5 text-[11px] opacity-80">
                      制覇率：{item.rateText}
                      {item.level === 'kiwami' ? '（全スポット現地達成）' : ''}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
                </button>
              ))
            )}
          </section>
        )}

        {/* スポット常連称号 */}
        {tab === 'spots' && (
          <section className="space-y-2">
            <p className="px-1 text-[11px] text-slate-500">
              同一スポットの訪問回数：3回「常連」／5回「マスター」／10回「グランドマスター」／20回「レジェンド」／50回「殿堂入り」
            </p>
            {titles.spotTitles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-7 text-center text-xs leading-relaxed text-slate-500">
                まだスポット常連称号はありません。
                <br />
                同じスポットへ3回以上訪問すると称号が授与されます。
              </div>
            ) : (
              titles.spotTitles.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenSpot(item.spotId)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left shadow-2xs transition active:scale-[0.99] ${getRankBadgeClass(item.rank)}`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-2xs">
                    {getRankIcon(item.rank)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold">{item.title}</div>
                    <div className="mt-0.5 text-[11px] opacity-80">
                      訪問 {item.visitCount}回
                      {item.nextThreshold && item.nextSuffix
                        ? ` ・ あと${item.nextThreshold - item.visitCount}回で「${item.nextSuffix}」`
                        : ' ・ 最高位到達！'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
                </button>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
};
