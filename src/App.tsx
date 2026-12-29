import React, { useCallback, useState } from 'react';
import { BottomNav, type MainTab } from './components/BottomNav';
import { DbErrorScreen } from './components/DbErrorScreen';
import { ToastContainer } from './components/Toast';
import { AdminPage } from './pages/AdminPage';
import { BackupPage } from './pages/BackupPage';
import { CsvHistoryPage } from './pages/CsvHistoryPage';
import { CsvImportPage } from './pages/CsvImportPage';
import { HomePage } from './pages/HomePage';
import { ListDetailPage } from './pages/ListDetailPage';
import { ListsPage } from './pages/ListsPage';
import { MapPage } from './pages/MapPage';
import { SpotDetailPage } from './pages/SpotDetailPage';
import { SpotsPage } from './pages/SpotsPage';
import { TitlesPage } from './pages/TitlesPage';
import { TrashPage } from './pages/TrashPage';
import { AppProvider, useApp } from './store/AppContext';

type RouteView =
  | { name: 'home' }
  | { name: 'lists' }
  | { name: 'listDetail'; categoryId: string }
  | { name: 'map'; categoryId?: string | 'all'; focusSpotId?: string | null }
  | { name: 'spots' }
  | { name: 'spotDetail'; spotId: string }
  | { name: 'admin' }
  | { name: 'titles' }
  | { name: 'csvImport'; categoryId?: string }
  | { name: 'csvHistory' }
  | { name: 'trash' }
  | { name: 'backup' };

function getActiveTab(view: RouteView): MainTab {
  switch (view.name) {
    case 'home':
      return 'home';
    case 'lists':
    case 'listDetail':
      return 'lists';
    case 'map':
      return 'map';
    case 'spots':
    case 'spotDetail':
      return 'spots';
    case 'admin':
    case 'titles':
    case 'csvImport':
    case 'csvHistory':
    case 'trash':
    case 'backup':
      return 'admin';
  }
}

const AppShell: React.FC = () => {
  const { repository, loading, dbError, trashCount, reload, toasts, dismissToast } = useApp();
  const [stack, setStack] = useState<RouteView[]>([{ name: 'home' }]);

  const current = stack[stack.length - 1];
  const activeTab = getActiveTab(current);

  const push = useCallback((next: RouteView) => {
    setStack((prev) => [...prev, next]);
    window.scrollTo({ top: 0 });
  }, []);

  const pop = useCallback(() => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ name: 'home' }]));
    window.scrollTo({ top: 0 });
  }, []);

  const switchTab = useCallback((tab: MainTab) => {
    if (tab === 'home') setStack([{ name: 'home' }]);
    else if (tab === 'lists') setStack([{ name: 'lists' }]);
    else if (tab === 'map') setStack([{ name: 'map', categoryId: 'all' }]);
    else if (tab === 'spots') setStack([{ name: 'spots' }]);
    else setStack([{ name: 'admin' }]);
    window.scrollTo({ top: 0 });
  }, []);

  const clearFocusSpot = useCallback(() => {
    setStack((prev) => {
      const top = prev[prev.length - 1];
      if (top.name !== 'map' || !top.focusSpotId) return prev;
      return [...prev.slice(0, -1), { ...top, focusSpotId: null }];
    });
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">
        データを読み込み中...
      </div>
    );
  }

  if (dbError) {
    return <DbErrorScreen message={dbError} repository={repository} onRecovered={reload} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {current.name === 'home' && (
        <HomePage
          onOpenSpot={(spotId) => push({ name: 'spotDetail', spotId })}
          onGoLists={() => switchTab('lists')}
          onGoTitles={() => push({ name: 'titles' })}
        />
      )}

      {current.name === 'lists' && (
        <ListsPage
          onOpenList={(categoryId) => push({ name: 'listDetail', categoryId })}
          onGoCsvImport={() => push({ name: 'csvImport' })}
          onGoTitles={() => push({ name: 'titles' })}
        />
      )}

      {current.name === 'listDetail' && (
        <ListDetailPage
          categoryId={current.categoryId}
          onBack={pop}
          onOpenSpot={(spotId) => push({ name: 'spotDetail', spotId })}
          onOpenMapWithCategory={(categoryId) =>
            setStack([{ name: 'map', categoryId, focusSpotId: null }])
          }
          onOpenCsvImport={(categoryId) => push({ name: 'csvImport', categoryId })}
        />
      )}

      {current.name === 'map' && (
        <MapPage
          initialCategoryId={current.categoryId ?? 'all'}
          focusSpotId={current.focusSpotId ?? null}
          onClearFocusSpot={clearFocusSpot}
          onOpenSpot={(spotId) => push({ name: 'spotDetail', spotId })}
        />
      )}

      {current.name === 'spots' && (
        <SpotsPage onOpenSpot={(spotId) => push({ name: 'spotDetail', spotId })} />
      )}

      {current.name === 'spotDetail' && (
        <SpotDetailPage
          spotId={current.spotId}
          onBack={pop}
          onOpenList={(categoryId) => push({ name: 'listDetail', categoryId })}
          onFocusOnMap={(spotId) =>
            setStack([{ name: 'map', categoryId: 'all', focusSpotId: spotId }])
          }
        />
      )}

      {current.name === 'admin' && (
        <AdminPage
          onGoTitles={() => push({ name: 'titles' })}
          onGoCsvImport={() => push({ name: 'csvImport' })}
          onGoCsvHistory={() => push({ name: 'csvHistory' })}
          onGoTrash={() => push({ name: 'trash' })}
          onGoBackup={() => push({ name: 'backup' })}
        />
      )}

      {current.name === 'titles' && (
        <TitlesPage
          onBack={pop}
          onOpenSpot={(spotId) => push({ name: 'spotDetail', spotId })}
          onOpenList={(categoryId) => push({ name: 'listDetail', categoryId })}
        />
      )}

      {current.name === 'csvImport' && (
        <CsvImportPage
          initialCategoryId={current.categoryId}
          onBack={pop}
          onGoHistory={() => push({ name: 'csvHistory' })}
          onOpenList={(categoryId) => setStack([{ name: 'lists' }, { name: 'listDetail', categoryId }])}
        />
      )}

      {current.name === 'csvHistory' && <CsvHistoryPage onBack={pop} />}
      {current.name === 'trash' && <TrashPage onBack={pop} />}
      {current.name === 'backup' && <BackupPage onBack={pop} />}

      <BottomNav activeTab={activeTab} onSelectTab={switchTab} trashCount={trashCount} />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
};

export default App;
