import * as Location from 'expo-location';
import { adminOffsetFor, DEFAULT_ADMIN_OFFSET, offsetAdminCoords, parseAdminOffset, type AdminOffset } from '@packages/shared';
import { readAppSetting, writeAppSetting } from '@/db/appSetting';
import { getCachedSession } from '@/services/sessionCache';

/** 관리자가 지도에서 옮긴 이동량을 저장하는 AppSetting 키 */
const ADMIN_OFFSET_SETTING_KEY = 'adminCoordOffset';

/** 지금 쓰는 관리자 이동량. 지도에서 옮긴 적이 없으면 서울시청 → 제주시청 기본값이다 */
let currentOffset: AdminOffset = DEFAULT_ADMIN_OFFSET;
/** 마지막으로 변환한 실제 센서 좌표. 길게 눌러 옮길 때 "지금 위치"의 기준이다 */
let lastActualPosition: { lat: number; lng: number } | null = null;
const listeners = new Set<() => void>();

function notifyOffsetChanged(): void {
  listeners.forEach((listener) => listener());
}

function isAdminSession(): boolean {
  return getCachedSession()?.loginUser?.role === 'ADMIN';
}

/** 실제 센서 좌표에 관리자 계정의 이동량을 한 번만 적용한다. 일반 사용자는 원본 그대로다. */
export function applyAdminPosition<T extends { latitude: number; longitude: number }>(position: T): T {
  lastActualPosition = { lat: position.latitude, lng: position.longitude };
  const result = offsetAdminCoords({ lat: position.latitude, lng: position.longitude }, getCachedSession()?.loginUser?.role, currentOffset);
  return { ...position, latitude: result.lat, longitude: result.lng };
}

/**
 * 저장해 둔 관리자 이동량을 불러온다. 앱 시작과 백그라운드 GPS 태스크가 좌표를 쓰기 전에 부른다.
 * 값이 바뀌었으면 구독 중인 화면이 지금 위치를 다시 그린다.
 */
export async function hydrateAdminOffset(): Promise<void> {
  try {
    const saved = parseAdminOffset(await readAppSetting(ADMIN_OFFSET_SETTING_KEY));
    if (!saved || (saved.lat === currentOffset.lat && saved.lng === currentOffset.lng)) return;
    currentOffset = saved;
    notifyOffsetChanged();
  } catch (error) {
    console.warn('[AdminLocation] 이동량 불러오기 실패:', error);
  }
}

/**
 * 관리자 계정의 지금 위치가 목표 지점으로 보이도록 이동량을 바꾼다. 일반 사용자는 무시하고 false를 돌려준다.
 * 실제 위치는 마지막으로 변환한 센서 좌표를 쓰고, 아직 없으면 한 번 측위한다.
 */
export async function moveAdminPositionTo(target: { latitude: number; longitude: number }): Promise<boolean> {
  if (!isAdminSession()) return false;

  let actual = lastActualPosition;
  if (!actual) {
    try {
      const position = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      actual = { lat: position.coords.latitude, lng: position.coords.longitude };
    } catch {
      return false;
    }
  }

  currentOffset = adminOffsetFor(actual, { lat: target.latitude, lng: target.longitude });
  notifyOffsetChanged();
  // 저장이 실패해도 이번 실행 동안은 옮긴 위치를 그대로 쓴다
  await writeAppSetting(ADMIN_OFFSET_SETTING_KEY, JSON.stringify(currentOffset)).catch((error: unknown) => {
    console.warn('[AdminLocation] 이동량 저장 실패:', error);
  });
  return true;
}

/** 관리자 이동량이 바뀔 때마다 불린다. 지도 화면이 지금 위치를 다시 보내는 데 쓴다 */
export function subscribeAdminOffset(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
