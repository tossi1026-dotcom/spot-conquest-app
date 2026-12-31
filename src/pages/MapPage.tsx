import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import {
  StampCelebrationOverlay,
  type StampCelebrationData,
} from '../components/AchievementStamp';
import {
  renderMarkerIconInnerHtml,
  resolveSpotMarkerStyle,
  type ResolvedMarkerStyle,
} from '../data/markerStyles';
import { getCategoryActiveSpots } from '../domain/conquest';
import {
  evaluateGpsCheckIn,
  formatDistanceText,
  getCurrentBrowserPosition,
} from '../domain/gps';
import { formatDisplayDate, getTodayDateString, summarizeSpotVisits } from '../domain/visits';
import { useApp } from '../store/AppContext';
import type { Spot, VisitFilterStatus } from '../types/models';

/**
 * 地図タイル設定（見やすさに応じて国土地理院淡色地図等へ1箇所で差し替え可能）
 */
const TILE_LAYER_CONFIG = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
};

const JAPAN_CENTER: [number, number] = [36.2048, 138.2529];
const JAPAN_ZOOM = 5;

interface MapPageProps {
  initialCategoryId?: string | 'all';
  focusSpotId?: string | null;
  onClearFocusSpot: () => void;
  onOpenSpot: (spotId: string) => void;
}

function createSpotIcon(
  isVisited: boolean,
  visitCount: number,
  hasGpsAchieved: boolean,
  style: ResolvedMarkerStyle,
): L.DivIcon {
  const iconHtml = renderMarkerIconInnerHtml(style.icon, isVisited ? 21 : 19);
  if (isVisited) {
    const countLabel = visitCount > 99 ? '99+' : String(visitCount);
    const achievedClass = hasGpsAchieved ? ' spot-pin--achieved' : '';
    const badgeClass = hasGpsAchieved ? 'spot-pin-badge spot-pin-badge--gps' : 'spot-pin-badge';
    return L.divIcon({
      className: '',
      html: `<div class="spot-pin-wrap"><div class="spot-pin spot-pin--visited${achievedClass}" style="background-color:${style.color};">${iconHtml}</div><span class="${badgeClass}">${countLabel}</span></div>`,
      iconSize: [38, 38],
      iconAnchor: [19, 19],
      popupAnchor: [0, -21],
    });
  }
  return L.divIcon({
    className: '',
    html: `<div class="spot-pin-wrap"><div class="spot-pin spot-pin--unvisited" style="color:${style.color};">${iconHtml}</div></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -19],
  });
}

export const MapPage: React.FC<MapPageProps> = ({
  initialCategoryId = 'all',
  focusSpotId = null,
  onClearFocusSpot,
  onOpenSpot,
}) => {
  const {
    repository,
    snapshot,
    activeSpots,
    activeCategories,
    activeVisitsBySpot,
    reload,
    notify,
  } = useApp();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(initialCategoryId);
  const [statusFilter, setStatusFilter] = useState<VisitFilterStatus>('all');
  const [celebration, setCelebration] = useState<StampCelebrationData | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterLayerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const lastFitKeyRef = useRef<string>('');

  useEffect(() => {
    if (initialCategoryId) {
      setSelectedCategoryId(initialCategoryId);
    }
  }, [initialCategoryId]);

  // Target spots based on category & status filter
  const visibleSpots = useMemo<Spot[]>(() => {
    const baseSpots =
      selectedCategoryId === 'all'
        ? activeSpots
        : getCategoryActiveSpots(selectedCategoryId, snapshot);

    return baseSpots.filter((spot) => {
      const visited = (activeVisitsBySpot.get(spot.id)?.length ?? 0) > 0;
      if (statusFilter === 'visited') return visited;
      if (statusFilter === 'unvisited') return !visited;
      return true;
    });
  }, [selectedCategoryId, activeSpots, snapshot, activeVisitsBySpot, statusFilter]);

  const visitedVisibleCount = useMemo(
    () => visibleSpots.filter((s) => (activeVisitsBySpot.get(s.id)?.length ?? 0) > 0).length,
    [visibleSpots, activeVisitsBySpot],
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: JAPAN_CENTER,
      zoom: JAPAN_ZOOM,
      zoomControl: true,
    });

    L.tileLayer(TILE_LAYER_CONFIG.url, {
      attribution: TILE_LAYER_CONFIG.attribution,
      maxZoom: TILE_LAYER_CONFIG.maxZoom,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      clusterLayerRef.current = null;
      markersByIdRef.current.clear();
    };
  }, []);

  // Render markers & clusters whenever spots or visits change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (clusterLayerRef.current) {
      map.removeLayer(clusterLayerRef.current);
      clusterLayerRef.current = null;
    }
    markersByIdRef.current.clear();

    const group: L.LayerGroup =
      typeof L.markerClusterGroup === 'function'
        ? L.markerClusterGroup({
            maxClusterRadius: 44,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
          })
        : L.layerGroup();

    for (const spot of visibleSpots) {
      const visits = activeVisitsBySpot.get(spot.id) ?? [];
      const summary = summarizeSpotVisits(visits);
      const markerStyle = resolveSpotMarkerStyle(spot.id, selectedCategoryId, snapshot);
      const marker = L.marker([spot.latitude, spot.longitude], {
        icon: createSpotIcon(
          summary.isVisited,
          summary.visitCount,
          summary.hasGpsAchieved,
          markerStyle,
        ),
      });

      const popupEl = document.createElement('div');
      popupEl.className = 'min-w-[200px] text-slate-800';

      const titleEl = document.createElement('div');
      titleEl.className = 'text-sm font-extrabold text-slate-900';
      titleEl.textContent = spot.name;
      popupEl.appendChild(titleEl);

      const subEl = document.createElement('div');
      subEl.className = 'mt-0.5 text-[11px] text-slate-500';
      subEl.textContent = markerStyle.sourceCategoryName
        ? `${spot.prefecture}・${markerStyle.sourceCategoryName}`
        : spot.prefecture;
      popupEl.appendChild(subEl);

      const statusEl = document.createElement('div');
      statusEl.className = 'mt-2 flex flex-wrap items-center gap-1.5 text-[11px]';
      const badge = document.createElement('span');
      badge.className = summary.hasGpsAchieved
        ? 'rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-extrabold text-red-700'
        : summary.isVisited
          ? 'rounded-full bg-orange-100 px-2 py-0.5 font-bold text-orange-700'
          : 'rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600';
      badge.textContent = summary.hasGpsAchieved
        ? `現地達成（${summary.visitCount}回）`
        : summary.isVisited
          ? `訪問済み（${summary.visitCount}回）`
          : '未訪問';
      statusEl.appendChild(badge);

      if (summary.isVisited) {
        const lastEl = document.createElement('span');
        lastEl.className = 'text-slate-500';
        lastEl.textContent = `最終：${formatDisplayDate(summary.lastVisitDate)}`;
        statusEl.appendChild(lastEl);
      }
      popupEl.appendChild(statusEl);

      const actionsEl = document.createElement('div');
      actionsEl.className = 'mt-3 flex flex-col gap-1.5';

      const gpsBtn = document.createElement('button');
      gpsBtn.type = 'button';
      gpsBtn.disabled = summary.hasGpsVisitedToday;
      gpsBtn.className = summary.hasGpsVisitedToday
        ? 'w-full rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-bold text-red-600'
        : 'w-full rounded-lg bg-red-600 px-2 py-1.5 text-[11px] font-bold text-white';
      gpsBtn.textContent = summary.hasGpsVisitedToday
        ? '本日 現地達成済み'
        : '現地でチェックイン（GPS）';
      gpsBtn.addEventListener('click', async () => {
        gpsBtn.disabled = true;
        gpsBtn.textContent = '位置情報を取得中...';
        try {
          const pos = await getCurrentBrowserPosition();
          const evalResult = evaluateGpsCheckIn(spot, pos.latitude, pos.longitude);
          if (!evalResult.allowed) {
            notify(
              `現在地から約${formatDistanceText(evalResult.distanceMeters)}離れています（500m以内で達成）`,
              'info',
            );
            gpsBtn.disabled = false;
            gpsBtn.textContent = '現地でチェックイン（GPS）';
            return;
          }
          const { visit, upgraded } = await repository.gpsCheckIn(
            spot.id,
            evalResult.distanceMeters,
          );
          await reload();
          setCelebration({
            spotName: spot.name,
            visitDate: visit.visitDate,
            distanceMeters: evalResult.distanceMeters,
            upgraded,
          });
        } catch (err) {
          notify(err instanceof Error ? err.message : '位置情報の取得に失敗しました', 'error');
          gpsBtn.disabled = false;
          gpsBtn.textContent = '現地でチェックイン（GPS）';
        }
      });
      actionsEl.appendChild(gpsBtn);

      const subActionsEl = document.createElement('div');
      subActionsEl.className = 'flex gap-1.5';

      const todayBtn = document.createElement('button');
      todayBtn.type = 'button';
      todayBtn.disabled = summary.hasVisitedToday;
      todayBtn.className = summary.hasVisitedToday
        ? 'flex-1 rounded-lg bg-orange-100 px-2 py-1.5 text-[11px] font-bold text-orange-700'
        : 'flex-1 rounded-lg bg-orange-500 px-2 py-1.5 text-[11px] font-bold text-white';
      todayBtn.textContent = summary.hasVisitedToday ? '本日訪問済み' : '手動で今日登録';
      todayBtn.addEventListener('click', async () => {
        try {
          await repository.addVisit(spot.id, getTodayDateString(), '');
          await reload();
          notify(`「${spot.name}」の本日訪問（手動）を記録しました`, 'success');
        } catch (err) {
          notify(err instanceof Error ? err.message : '登録に失敗しました', 'error');
        }
      });
      subActionsEl.appendChild(todayBtn);

      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className =
        'rounded-lg border border-teal-700 bg-white px-2.5 py-1.5 text-[11px] font-bold text-teal-800';
      detailBtn.textContent = '詳細を見る';
      detailBtn.addEventListener('click', () => {
        onOpenSpot(spot.id);
      });
      subActionsEl.appendChild(detailBtn);

      actionsEl.appendChild(subActionsEl);

      popupEl.appendChild(actionsEl);
      marker.bindPopup(popupEl);

      group.addLayer(marker);
      markersByIdRef.current.set(spot.id, marker);
    }

    map.addLayer(group);
    clusterLayerRef.current = group;

    // Fit map bounds when category/filter changes (unless focusing on a single spot)
    const fitKey = `${selectedCategoryId}:${statusFilter}:${visibleSpots.length}`;
    if (!focusSpotId && visibleSpots.length > 0 && lastFitKeyRef.current !== fitKey) {
      lastFitKeyRef.current = fitKey;
      const bounds = L.latLngBounds(visibleSpots.map((s) => [s.latitude, s.longitude]));
      if (visibleSpots.length === 1) {
        map.setView([visibleSpots[0].latitude, visibleSpots[0].longitude], 13);
      } else {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
      }
    }
  }, [
    visibleSpots,
    activeVisitsBySpot,
    selectedCategoryId,
    statusFilter,
    focusSpotId,
    snapshot,
    repository,
    reload,
    notify,
    onOpenSpot,
  ]);

  // Focus specific spot when navigated from SpotDetailPage
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusSpotId) return;
    const spot = activeSpots.find((s) => s.id === focusSpotId);
    if (!spot) return;
    map.setView([spot.latitude, spot.longitude], 14, { animate: true });
    const marker = markersByIdRef.current.get(focusSpotId);
    if (marker) {
      window.setTimeout(() => {
        marker.openPopup();
      }, 250);
    }
    onClearFocusSpot();
  }, [focusSpotId, activeSpots, onClearFocusSpot]);

  return (
    <div className="relative flex h-[calc(100dvh-60px)] flex-col bg-slate-100">
      {/* 他タブと統一したヘッダー帯（sticky top-0 ＋ 完全不透明白背景） */}
      <header className="sticky top-0 z-20 shrink-0 border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900">地図</h1>
          <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
            表示 {visibleSpots.length}件
          </span>
        </div>
      </header>

      {/* コントロールバー */}
      <div className="z-20 shrink-0 border-b border-slate-200 bg-white px-3 py-2.5 shadow-xs">
        <div className="mx-auto max-w-lg space-y-2">
          <select
            aria-label="表示対象の制覇リスト"
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">全スポット（{activeSpots.length}件）</option>
            {activeCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.type === 'composite' ? '【複合】' : ''}
                {cat.name}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between gap-2">
            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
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
                  className={`rounded-lg px-2.5 py-1 font-bold transition ${
                    statusFilter === key
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 text-[10px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-700" />
                塗潰=済 ({visitedVisibleCount})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-teal-700 bg-white" />
                白抜=未 ({visibleSpots.length - visitedVisibleCount})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 地図エリア */}
      <div className="relative isolate flex-1 overflow-hidden">
        <div ref={mapContainerRef} className="h-full w-full" />
        {visibleSpots.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-8 z-[400] flex justify-center px-4">
            <div className="rounded-xl bg-white/95 px-4 py-2.5 text-center text-xs font-semibold text-slate-600 shadow-md">
              表示するスポットがありません（リストやフィルタを確認してください）
            </div>
          </div>
        )}
      </div>

      <StampCelebrationOverlay data={celebration} onClose={() => setCelebration(null)} />
    </div>
  );
};
