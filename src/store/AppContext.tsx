import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { defaultRepository, type SpotConquestRepository } from '../db/repository';
import { computeAllTitles, type TitlesSummary } from '../domain/titles';
import { groupActiveVisitsBySpot } from '../domain/visits';
import type { AppDataSnapshot, Category, Spot, Visit } from '../types/models';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info' | 'trophy';
}

interface AppContextValue {
  repository: SpotConquestRepository;
  snapshot: AppDataSnapshot;
  loading: boolean;
  dbError: string | null;
  activeSpots: Spot[];
  activeCategories: Category[];
  activeIndividualCategories: Category[];
  activeVisitsBySpot: Map<string, Visit[]>;
  titles: TitlesSummary;
  trashCount: number;
  reload: () => Promise<void>;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const emptySnapshot: AppDataSnapshot = {
  spots: [],
  categories: [],
  categorySpots: [],
  compositeLinks: [],
  visits: [],
  csvImportBatches: [],
  lastBackupAt: null,
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{
  repository?: SpotConquestRepository;
  children: React.ReactNode;
}> = ({ repository = defaultRepository, children }) => {
  const [snapshot, setSnapshot] = useState<AppDataSnapshot>(emptySnapshot);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const prevUnlockedTitleIdsRef = useRef<Set<string> | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, text, tone }]);
      window.setTimeout(
        () => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        },
        tone === 'trophy' ? 4600 : 3400,
      );
    },
    [],
  );

  const reload = useCallback(async () => {
    try {
      const data = await repository.loadSnapshot();
      const computedTitles = computeAllTitles(data);
      const nextIds = new Set(computedTitles.allUnlockedIds);

      // 初回読み込み以外のタイミングで新しく獲得した称号があれば、さりげなくお祝い通知
      if (prevUnlockedTitleIdsRef.current !== null) {
        const newlyUnlocked: string[] = [];
        for (const id of nextIds) {
          if (!prevUnlockedTitleIdsRef.current.has(id)) {
            const label = computedTitles.allUnlockedMap.get(id);
            if (label) newlyUnlocked.push(label);
          }
        }
        if (newlyUnlocked.length === 1) {
          notify(`新しい称号を獲得！「${newlyUnlocked[0]}」`, 'trophy');
        } else if (newlyUnlocked.length > 1) {
          notify(
            `新しい称号を${newlyUnlocked.length}個獲得！「${newlyUnlocked[0]}」ほか`,
            'trophy',
          );
        }
      }
      prevUnlockedTitleIdsRef.current = nextIds;

      setSnapshot(data);
      setDbError(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : '端末内データベースの読み込みに失敗しました。';
      setDbError(message);
    } finally {
      setLoading(false);
    }
  }, [repository, notify]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const activeSpots = useMemo(
    () => snapshot.spots.filter((s) => s.deletedAt === null),
    [snapshot.spots],
  );

  const activeCategories = useMemo(
    () =>
      snapshot.categories
        .filter((c) => c.deletedAt === null)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)),
    [snapshot.categories],
  );

  const activeIndividualCategories = useMemo(
    () => activeCategories.filter((c) => c.type === 'individual'),
    [activeCategories],
  );

  const activeVisitsBySpot = useMemo(
    () => groupActiveVisitsBySpot(snapshot.visits),
    [snapshot.visits],
  );

  const titles = useMemo(() => computeAllTitles(snapshot), [snapshot]);

  const trashCount = useMemo(() => {
    const s = snapshot.spots.filter((x) => x.deletedAt !== null).length;
    const c = snapshot.categories.filter((x) => x.deletedAt !== null).length;
    const v = snapshot.visits.filter((x) => x.deletedAt !== null).length;
    return s + c + v;
  }, [snapshot.spots, snapshot.categories, snapshot.visits]);

  const value = useMemo<AppContextValue>(
    () => ({
      repository,
      snapshot,
      loading,
      dbError,
      activeSpots,
      activeCategories,
      activeIndividualCategories,
      activeVisitsBySpot,
      titles,
      trashCount,
      reload,
      notify,
      toasts,
      dismissToast,
    }),
    [
      repository,
      snapshot,
      loading,
      dbError,
      activeSpots,
      activeCategories,
      activeIndividualCategories,
      activeVisitsBySpot,
      titles,
      trashCount,
      reload,
      notify,
      toasts,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
