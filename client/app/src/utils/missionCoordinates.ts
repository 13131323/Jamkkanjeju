import * as Location from 'expo-location';
import { applyAdminPosition } from '@/store/adminLocation';

/**
 * 미션 시작·참여 요청에 보낼 현재 좌표를 읽은 결과.
 *
 * 서버가 이 좌표로 미션 장소 방문 여부를 판정하므로, 아무 값이나 넣어 보내지 않고 실패를 돌려준다.
 * 권한 거부와 측위 실패를 나누는 이유: 권한 거부는 설정에서 허용해야만 풀리므로 안내 문구가 다르다.
 */
export type MissionCoordinatesResult =
  | { ok: true; coords: { latitude: number; longitude: number } }
  | { ok: false; reason: 'permission-denied' | 'unavailable' };

/** 위치 권한을 요청하고 현재 좌표를 한 번 읽는다. 관리자 계정이면 좌표 보정을 적용한다 */
export async function readMissionCoordinates(): Promise<MissionCoordinatesResult> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return { ok: false, reason: 'permission-denied' };
    // 캐시가 있으면 그대로 쓴다 — GPS 측위는 실외에서도 몇 초가 걸린다. 캐시가 없을 때만 실제로 측위한다
    const position = (await Location.getLastKnownPositionAsync())
      ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const coords = applyAdminPosition({ latitude: position.coords.latitude, longitude: position.coords.longitude });
    return { ok: true, coords: { latitude: coords.latitude, longitude: coords.longitude } };
  } catch {
    // 측위 실패. 호출부가 좌표 없는 상태를 처리한다
    return { ok: false, reason: 'unavailable' };
  }
}
