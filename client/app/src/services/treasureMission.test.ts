import { beforeEach, describe, expect, it, vi } from 'vitest';
import { orvalClient } from './client';
import {
  startTreasureMissionApiV1TreasureMissionsTreasureMissionIdProgressPost as start,
  saveTreasureMissionProgressApiV1TreasureMissionsTreasureMissionProgressIdProgressPatch as save,
  stopTreasureMissionApiV1TreasureMissionsTreasureMissionProgressIdProgressStopPatch as stop,
  savePictureWithCharacterApiV1TreasureMissionsPicturesWithCharacterPost as upload,
} from './api/treasure-mission/treasure-mission';
import { getMissionHomeApiV1MissionsMissionTypeMissionIdGet as home } from './api/mission/mission';
import { useTreasureProgressStore } from '@/store/treasureProgress';
import { resolveTreasureLocationId } from '@/constants/treasureMission';

vi.mock('./client', () => ({ orvalClient: vi.fn() }));
const request = vi.mocked(orvalClient);
const coords = { latitude: 33.5, longitude: 126.5 };

describe('보물찾기 v2 연결', () => {
  beforeEach(() => {
    request.mockReset();
    useTreasureProgressStore.getState().reset();
  });
  it('공통 미션 ID로 인트로를 조회한다', async () => {
    await home('TREASURE', 12);
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/v2/missions/12', method: 'GET' }), undefined);
  });
  it('현재 좌표로 시작하고 장소가 없는 응답도 유지한다', async () => {
    const response = { treasureMissionProgressId: 31, location: null, treasureCount: 3, treasureItems: [] };
    request.mockResolvedValue(response);
    expect(await start(12, coords)).toEqual(response);
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/v2/treasure-missions/12/progress', method: 'POST', params: coords }), undefined);
    expect(resolveTreasureLocationId(null)).toBeNull();
  });
  it('보물 번호를 진행도 ID로 저장하고 지급 응답을 그대로 반환한다', async () => {
    const response = { missionProgressStatus: 'IN_PROGRESS', treasureCount: 3, foundTreasureIndexes: [2], reward: { point: 100 }, nextLocation: null };
    request.mockResolvedValue(response);
    expect(await save(31, { treasureIndex: 2 }, coords)).toEqual(response);
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/v2/treasure-missions/31/progress', data: { treasureIndex: 2 }, params: coords }), undefined);
  });
  it('중단은 보상 없는 서버 응답을 그대로 전달한다', async () => {
    const response = { missionProgressStatus: 'COMPLETED', foundTreasureIndexes: [2], treasureCount: 3, nextLocation: { id: 39 } };
    request.mockResolvedValue(response);
    expect(await stop(31, coords)).toEqual(response);
    expect(request).toHaveBeenCalledWith({ url: '/api/v2/treasure-missions/31/progress/stop', method: 'PATCH', params: coords }, undefined);
  });
  it('사진은 picture 한 개만 multipart로 전송한다', async () => {
    await upload({ picture: new Blob(['photo'], { type: 'image/jpeg' }) });
    const config = request.mock.calls[0][0];
    expect(config.url).toBe('/api/v2/treasure-missions/pictures-with-character');
    // 테스트는 Node FormData를 사용한다. RN의 FormData 타입에는 keys가 없다.
    expect(Array.from((config.data as { keys(): IterableIterator<string> }).keys())).toEqual(['picture']);
  });
  it('같은 ID로 재시작해도 이전 회차의 보상을 비운다', () => {
    const store = useTreasureProgressStore.getState();
    store.syncStarted(31, 3, []);
    store.syncSaved([1], { point: 100, arCharacter: null, coupon: null });
    store.syncStarted(31, 3, [1]);
    expect(useTreasureProgressStore.getState().grantedReward?.point).toBe(100);
    store.syncStarted(31, 3, []);
    expect(useTreasureProgressStore.getState().grantedReward).toBeNull();
  });
});
