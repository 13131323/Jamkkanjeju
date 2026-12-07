import { describe, expect, it } from 'vitest';
import { adminOffsetFor, offsetAdminCoords, parseAdminOffset, SEOUL_CITY_HALL, JEJU_CITY_HALL, isLoginSession, loginSessionFrom, type LoginResponse } from './auth';
describe('관리자 GPS와 로그인 세션', () => {
  it('일반 사용자와 미로그인은 원본을 그대로 사용한다', () => {
    const p = { ...SEOUL_CITY_HALL, accuracy: 10 };
    expect(offsetAdminCoords(p, 'USER')).toBe(p);
    expect(offsetAdminCoords(p)).toBe(p);
  });
  it('서울시청을 제주시청으로 옮긴다', () => {
    const p = offsetAdminCoords(SEOUL_CITY_HALL, 'ADMIN');
    expect(p.lat).toBeCloseTo(JEJU_CITY_HALL.lat);
    expect(p.lng).toBeCloseTo(JEJU_CITY_HALL.lng);
  });
  it('이동량과 GPS 메타데이터를 보존한다', () => {
    const p = offsetAdminCoords({ lat: SEOUL_CITY_HALL.lat + 0.01, lng: SEOUL_CITY_HALL.lng - 0.01, accuracy: 5 }, 'ADMIN');
    expect(p.lat).toBeCloseTo(JEJU_CITY_HALL.lat + 0.01);
    expect(p.lng).toBeCloseTo(JEJU_CITY_HALL.lng - 0.01);
    expect(p.accuracy).toBe(5);
  });
  it('길게 눌러 옮긴 기준점에서 실제로 움직인 만큼 이어 움직인다', () => {
    const SEONGSAN = { lat: 33.4588, lng: 126.9425 };
    // 서울시청에 서서 성산일출봉을 눌렀다
    const offset = adminOffsetFor(SEOUL_CITY_HALL, SEONGSAN);
    const here = offsetAdminCoords(SEOUL_CITY_HALL, 'ADMIN', offset);
    expect(here.lat).toBeCloseTo(SEONGSAN.lat);
    expect(here.lng).toBeCloseTo(SEONGSAN.lng);
    // 서쪽으로 0.005도 움직이면 성산일출봉에서도 서쪽으로 0.005도다
    const moved = offsetAdminCoords({ lat: SEOUL_CITY_HALL.lat, lng: SEOUL_CITY_HALL.lng - 0.005 }, 'ADMIN', offset);
    expect(moved.lat).toBeCloseTo(SEONGSAN.lat);
    expect(moved.lng).toBeCloseTo(SEONGSAN.lng - 0.005);
    // 일반 사용자는 이동량이 있어도 원본 그대로다
    expect(offsetAdminCoords(SEOUL_CITY_HALL, 'USER', offset)).toBe(SEOUL_CITY_HALL);
  });
  it('저장한 이동량은 숫자 두 개일 때만 읽는다', () => {
    expect(parseAdminOffset(JSON.stringify({ lat: -4.1, lng: -0.4 }))).toEqual({ lat: -4.1, lng: -0.4 });
    expect(parseAdminOffset(null)).toBeNull();
    expect(parseAdminOffset('깨진 값')).toBeNull();
    expect(parseAdminOffset(JSON.stringify({ lat: '1', lng: 2 }))).toBeNull();
  });
  it('기존 익명 토큰과 만료된 세션은 복원하지 않는다', () => {
    expect(isLoginSession({ accessToken: 'old', tokenType: 'Bearer' })).toBe(false);
    expect(isLoginSession({ accessToken: 'old', tokenType: 'Bearer', expiresAt: 0, loginUser: { id: 1, role: 'ADMIN' } })).toBe(false);
  });
  it('로그인 응답의 권한과 만료 시간을 세션에 유지한다', () => {
    // 앱 로그인 응답처럼 리프레시 토큰이 함께 와도 웹 세션에는 남기지 않는지 본다
    const response: LoginResponse = {
      accessToken: 'jwt',
      refreshToken: 'refresh',
      tokenType: 'Bearer',
      accessTokenExpiresIn: 1000,
      refreshTokenExpiresIn: 2000,
      user: { id: 4, nickname: '관리자', role: 'ADMIN', onboardingCompleted: true },
    };
    const s = loginSessionFrom(response);
    expect(isLoginSession(s)).toBe(true);
    expect(s.loginUser.role).toBe('ADMIN');
    expect(s).not.toHaveProperty('refreshToken');
  });
});
