/** 로그인 응답과 GPS 변환 규칙. 웹과 앱이 같은 계정·좌표 기준을 사용한다. */
export interface LoginUser {
  id: number;
  nickname: string | null;
  role: 'USER' | 'ADMIN';
  onboardingCompleted: boolean;
}
export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresIn: number;
  user: LoginUser;
}
export interface LoginSession {
  accessToken: string;
  tokenType: string;
  expiresAt: number;
  loginUser: LoginUser;
}
// 테스트 기준점. 제주 기준은 기존 장소 시드와 같은 제주시청 좌표를 유지한다.
export const SEOUL_CITY_HALL = { lat: 37.5665, lng: 126.978 } as const;
export const JEJU_CITY_HALL = { lat: 33.4996, lng: 126.5312 } as const;
/** 관리자 계정의 실제 좌표에 더하는 이동량(도). */
export interface AdminOffset {
  lat: number;
  lng: number;
}
/** 관리자 기본 이동량. 서울시청에 서 있으면 제주시청에 있는 것으로 본다. */
export const DEFAULT_ADMIN_OFFSET: AdminOffset = { lat: JEJU_CITY_HALL.lat - SEOUL_CITY_HALL.lat, lng: JEJU_CITY_HALL.lng - SEOUL_CITY_HALL.lng };
/** 관리자 계정이면 실제 좌표에 이동량을 더한다. 일반 사용자와 미로그인은 원본을 그대로 돌려준다. */
export function offsetAdminCoords<T extends { lat: number; lng: number }>(coords: T, role?: string, offset: AdminOffset = DEFAULT_ADMIN_OFFSET): T {
  if (role !== 'ADMIN') return coords;
  return { ...coords, lat: coords.lat + offset.lat, lng: coords.lng + offset.lng };
}
/**
 * 실제 좌표가 목표 지점으로 보이게 하는 이동량을 구한다.
 * 관리자가 지도에서 지점을 길게 눌러 기준 위치를 옮길 때 쓴다. 이후 실제로 움직인 만큼 목표 지점에서 이어 움직인다.
 */
export function adminOffsetFor(actual: { lat: number; lng: number }, target: { lat: number; lng: number }): AdminOffset {
  return { lat: target.lat - actual.lat, lng: target.lng - actual.lng };
}
/** 저장해 둔 이동량 문자열을 읽는다. 형식이 어긋나면 null이다. */
export function parseAdminOffset(value: string | null): AdminOffset | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return null;
    const { lat, lng } = parsed as Record<string, unknown>;
    return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  } catch {
    return null;
  }
}
export function isStoredLoginSession(value: unknown): value is LoginSession {
  if (!value || typeof value !== 'object') return false;
  const s = value as LoginSession;
  return (
    typeof s.accessToken === 'string' &&
    s.accessToken.length > 0 &&
    s.tokenType === 'Bearer' &&
    Number.isFinite(s.expiresAt) &&
    Number.isSafeInteger(s.loginUser?.id) &&
    (s.loginUser?.role === 'ADMIN' || s.loginUser?.role === 'USER')
  );
}
export function isLoginSession(value: unknown): value is LoginSession {
  return isStoredLoginSession(value) && value.expiresAt > Date.now();
}
export type WebLoginResponse = Omit<LoginResponse, 'refreshToken'>;
export function loginSessionFrom(response: WebLoginResponse): LoginSession {
  return { accessToken: response.accessToken, tokenType: response.tokenType, expiresAt: Date.now() + response.accessTokenExpiresIn * 1000, loginUser: response.user };
}
