import { haversineDistanceMeters } from './csv';
import type { Spot } from '../types/models';

/** 確定仕様（1：A）：現地チェックイン許容距離（メートル） */
export const GPS_CHECKIN_RADIUS_METERS = 500;

export interface GpsEvaluationResult {
  allowed: boolean;
  distanceMeters: number;
  radiusMeters: number;
  message: string;
}

export function formatDistanceText(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)}m`;
  }
  return `${(meters / 1000).toFixed(1)}km`;
}

export function evaluateGpsCheckIn(
  spot: Pick<Spot, 'name' | 'latitude' | 'longitude'>,
  userLatitude: number,
  userLongitude: number,
  radiusMeters: number = GPS_CHECKIN_RADIUS_METERS,
  accuracyMeters?: number,
): GpsEvaluationResult {
  const distanceMeters = haversineDistanceMeters(
    spot.latitude,
    spot.longitude,
    userLatitude,
    userLongitude,
  );
  const rounded = Math.round(distanceMeters);
  const accNote =
    accuracyMeters && Number.isFinite(accuracyMeters)
      ? `（GPS精度 ±${Math.round(accuracyMeters)}m）`
      : '';
  if (distanceMeters <= radiusMeters) {
    return {
      allowed: true,
      distanceMeters: rounded,
      radiusMeters,
      message: `現在地から約${formatDistanceText(rounded)}（現地チェックイン可能）`,
    };
  }
  return {
    allowed: false,
    distanceMeters: rounded,
    radiusMeters,
    message: `現在地から約${formatDistanceText(rounded)}離れています${accNote}（${radiusMeters}m以内で現地チェックインできます）。手動で記録する場合は「今日訪問した」をご利用ください。`,
  };
}

export interface NearbySpotItem {
  spot: Spot;
  distanceMeters: number;
  withinRadius: boolean;
}

export interface NearbySpotsResult {
  checkInReady: NearbySpotItem[];
  nearestOutside: NearbySpotItem[];
}

export function findNearbySpots(
  spots: Spot[],
  userLatitude: number,
  userLongitude: number,
  radiusMeters: number = GPS_CHECKIN_RADIUS_METERS,
  maxOutsideCount = 3,
): NearbySpotsResult {
  const withDist: NearbySpotItem[] = spots
    .map((spot) => {
      const distanceMeters = Math.round(
        haversineDistanceMeters(spot.latitude, spot.longitude, userLatitude, userLongitude),
      );
      return {
        spot,
        distanceMeters,
        withinRadius: distanceMeters <= radiusMeters,
      };
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  const checkInReady = withDist.filter((item) => item.withinRadius);
  const nearestOutside = withDist.filter((item) => !item.withinRadius).slice(0, maxOutsideCount);

  return { checkInReady, nearestOutside };
}

export interface BrowserPositionResult {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export function getCurrentBrowserPosition(): Promise<BrowserPositionResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('お使いのブラウザは位置情報（GPS）に対応していません。'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              '位置情報の利用が許可されていません。ブラウザの設定で位置情報を許可してから再度お試しください。',
            ),
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(
            new Error(
              '現在地を取得できませんでした。屋外など電波状況の良い場所でもう一度お試しください。',
            ),
          );
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('位置情報の取得がタイムアウトしました。もう一度お試しください。'));
        } else {
          reject(new Error('現在地の取得に失敗しました。'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000,
      },
    );
  });
}
