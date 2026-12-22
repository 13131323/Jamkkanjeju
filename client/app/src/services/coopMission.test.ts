import { beforeEach, describe, expect, it, vi } from 'vitest';
import { orvalClient } from './client';
import {
  startCooperativeMissionApiV1CooperativeMissionsCooperativeMissionIdProgressPost as start,
  joinCooperativeMissionApiV1CooperativeMissionsJoinRequestsPost as join,
  acceptJoinRequestApiV1CooperativeMissionsMissionProgressIdParticipantsParticipantIdAcceptPatch as accept,
  rejectJoinRequestApiV1CooperativeMissionsMissionProgressIdParticipantsParticipantIdDelete as reject,
  getCooperativeMissionStatusApiV1CooperativeMissionsMissionProgressIdProgressGet as status,
  saveCooperativeMissionProgressApiV1CooperativeMissionsMissionProgressIdProgressPatch as save,
  saveRoleAssignmentApiV1CooperativeMissionsMissionProgressIdRoleAssignmentsRoleCardIdPut as assign,
  verifyRoleProgressApiV1CooperativeMissionsMissionProgressIdRoleProgressesRoleProgressIdVerificationPost as verify,
  leaveCooperativeMissionApiV1CooperativeMissionsMissionProgressIdParticipantsMeDelete as leave,
} from './api/cooperative-mission/cooperative-mission';
import { getMissionHomeApiV1MissionsMissionTypeMissionIdGet as home } from './api/mission/mission';

vi.mock('./client', () => ({ orvalClient: vi.fn() }));
const request = vi.mocked(orvalClient);
describe('협동 미션 v2 API 계약', () => {
  beforeEach(() => {
    request.mockReset();
  });
  it('공통 미션 ID로 인트로와 시작 API를 호출하고 방문 판정 좌표를 전송한다', async () => {
    await home('COOPERATIVE', 42);
    expect(request.mock.calls[0][0].url).toBe('/api/v2/missions/42');
    request.mockResolvedValue({ cooperativeMissionProgressId: 91, teamToken: null });
    expect(await start(42, { latitude: 33.5, longitude: 126.5 })).toEqual({ cooperativeMissionProgressId: 91, teamToken: null });
    expect(request.mock.calls[1][0]).toEqual({ url: '/api/v2/cooperative-missions/42/progress', method: 'POST', params: { latitude: 33.5, longitude: 126.5 }, signal: undefined });
  });
  it('초대 토큰과 방문 판정 좌표를 전송하고 새 진행도 필드를 받는다', async () => {
    request.mockResolvedValue({ cooperativeMissionProgressId: 91, participantId: 7, participantStatus: 'PENDING' });
    expect(await join({ teamToken: 'invite-token', latitude: 33.5, longitude: 126.5 })).toEqual({ cooperativeMissionProgressId: 91, participantId: 7, participantStatus: 'PENDING' });
    expect(request.mock.calls[0][0]).toMatchObject({ url: '/api/v2/cooperative-missions/join-requests', method: 'POST', data: { teamToken: 'invite-token', latitude: 33.5, longitude: 126.5 } });
  });
  it('수락과 거절 모두 같은 PATCH 주소에 decision을 전송한다', async () => {
    await accept(91, 7);
    await reject(91, 8);
    expect(request.mock.calls.map(([config]) => [config.url, config.method, config.data])).toEqual([
      ['/api/v2/cooperative-missions/91/participants/7', 'PATCH', { decision: 'ACCEPT' }],
      ['/api/v2/cooperative-missions/91/participants/8', 'PATCH', { decision: 'REJECT' }],
    ]);
  });
  it('상태 조회에 필수 좌표를 전송한다', async () => {
    await status(91, { latitude: 33.5, longitude: 126.5 });
    expect(request.mock.calls[0][0]).toMatchObject({ url: '/api/v2/cooperative-missions/91/progress', method: 'GET', params: { latitude: 33.5, longitude: 126.5 } });
  });
  it('역할 카드에 참여자를 배정하고 수행·완료 단계를 저장한다', async () => {
    await assign(91, 12, { participantId: 7 });
    await save(91, { currentStep: 2 });
    await save(91, { currentStep: 3 });
    expect(request.mock.calls[0][0]).toMatchObject({ url: '/api/v2/cooperative-missions/91/role-assignments/12', method: 'PUT', data: { participantId: 7 } });
    expect(request.mock.calls.slice(1).map(([config]) => config.data)).toEqual([{ currentStep: 2 }, { currentStep: 3 }]);
  });
  it.each([false, true])('역할 카드 ID로 사진을 인증하고 판정 %s를 보존한다', async (isVerified) => {
    request.mockResolvedValue({ isVerified });
    expect(await verify(91, 12, { itemImage: new Blob(['photo'], { type: 'image/jpeg' }) })).toEqual({ isVerified });
    const config = request.mock.calls[0][0];
    expect(config.url).toBe('/api/v2/cooperative-missions/91/role-progresses/12/verification');
    expect(Array.from((config.data as { keys(): IterableIterator<string> }).keys())).toEqual(['itemImage']);
  });
  it('나가기는 본문과 좌표 없이 PATCH stop을 호출한다', async () => {
    await leave(91);
    expect(request.mock.calls[0][0]).toEqual({ url: '/api/v2/cooperative-missions/91/progress/stop', method: 'PATCH' });
  });
});
