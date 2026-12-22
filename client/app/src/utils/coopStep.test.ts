import { describe, expect, it } from 'vitest';
import { COOP_STEP } from '@packages/shared';
import {
  coopScreenForStep,
  coopScreenAdvance,
  coopAssignPhase,
  coopInviteActionsOpen,
  coopHrefForScreen,
  coopIntroRoute,
  coopPollIntervalMs,
  COOP_POLL_BACKOFF_MS,
  COOP_POLL_INTERVAL_MS,
} from './coopStep';

describe('협동 미션 v2 단계', () => {
  it('서버의 실제 숫자를 초대·배정, 수행, 완료에 매핑한다', () => {
    expect(COOP_STEP).toEqual({ INVITE: 1, MISSION: 2, COMPLETE: 3 });
    expect([1, 2, 3].map(coopScreenForStep)).toEqual(['invite', 'materials', 'complete']);
  });
  it.each([null, undefined, 0, 4, -1])('알 수 없는 단계 %s는 초대 화면으로 해석한다', (step) => {
    expect(coopScreenForStep(step)).toBe('invite');
  });
  it('앞으로만 이동하고 첫 조회 전이나 늦게 도착한 응답으로 되돌아가지 않는다', () => {
    expect(coopScreenAdvance('invite', 2)).toBe('materials');
    expect(coopScreenAdvance('invite', 3)).toBe('complete');
    expect(coopScreenAdvance('materials', 3)).toBe('complete');
    for (const step of [null, undefined, 1, 2]) expect(coopScreenAdvance('materials', step)).toBeNull();
    expect(coopScreenAdvance('complete', 2)).toBeNull();
  });
  it('배정 요청 동안 잠그고 실패 후 1단계에서 재시도할 수 있다', () => {
    expect(coopAssignPhase(1, true)).toBe('assigning');
    expect(coopInviteActionsOpen(coopAssignPhase(1, true), 1)).toBe(false);
    expect(coopAssignPhase(1, false)).toBe('idle');
    expect(coopInviteActionsOpen(coopAssignPhase(1, false), 1)).toBe(true);
    expect(coopAssignPhase(1, false, true)).toBe('stalled');
    expect(coopInviteActionsOpen(coopAssignPhase(1, false, true), 1)).toBe(true);
  });
  it('조회 전과 수행·완료 단계에서는 초대 조작을 닫는다', () => {
    for (const step of [null, 2, 3]) expect(coopInviteActionsOpen(coopAssignPhase(step, false), step)).toBe(false);
  });
  it('완료에 미션 유형을, 인트로에 공통 미션 ID를 전달한다', () => {
    expect(coopHrefForScreen('complete')).toEqual({ pathname: '/mission/complete', params: { mission: 'coop' } });
    expect(coopIntroRoute(42)).toEqual({ pathname: '/mission/intro', params: { mission: 'coop', missionId: '42' } });
    expect(coopIntroRoute(null)).toEqual({ pathname: '/mission/intro', params: { mission: 'coop' } });
  });
  it('완료·백그라운드는 폴링을 멈추고 429는 간격을 늘린다', () => {
    expect(coopPollIntervalMs(3, { foreground: true, rateLimited: false })).toBe(false);
    expect(coopPollIntervalMs(2, { foreground: false, rateLimited: false })).toBe(false);
    expect(coopPollIntervalMs(2, { foreground: true, rateLimited: true })).toBe(COOP_POLL_BACKOFF_MS);
    expect(coopPollIntervalMs(null, { foreground: true, rateLimited: false })).toBe(COOP_POLL_INTERVAL_MS);
  });
});
