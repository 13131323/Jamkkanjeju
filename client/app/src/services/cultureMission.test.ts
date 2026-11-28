import { beforeEach, describe, expect, it, vi } from 'vitest';
import { orvalClient } from './client';
import {
  startCultureMissionApiV1CultureMissionsCultureMissionIdProgressPost as start,
  saveCultureMissionProgressApiV1CultureMissionsCultureMissionProgressIdProgressPatch as save,
  stopCultureMissionProgressApiV1CultureMissionsCultureMissionProgressIdProgressStopPatch as stop,
} from './api/culture-mission/culture-mission';

vi.mock('./client', () => ({ orvalClient: vi.fn() }));
const request = vi.mocked(orvalClient);
const coords = { latitude: 33.5, longitude: 126.5 };

describe('문화 미션 v2 계약', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('공통 미션 ID로 시작하고 진행도 ID를 반환한다', async () => {
    const response = { cultureMissionProgressId: 31, currentQuizNumber: 2, quizCount: 3, quizDetails: [] };
    request.mockResolvedValue(response);
    expect(await start(12)).toEqual(response);
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/v2/culture-missions/12/progress', method: 'POST' }), undefined);
  });

  it.each(['하르방', '많이'])('답변 문자열 %s과 좌표를 진행도 ID로 제출한다', async (answer) => {
    const response = {
      isCorrect: false,
      answer: '많이',
      explanation: null,
      missionProgressStatus: 'COMPLETED',
      currentQuizNumber: 3,
      correctNumber: 1,
      quizCount: 3,
      reward: { point: 100 },
      nextLocation: { id: 39 },
    };
    request.mockResolvedValue(response);
    expect(await save(31, { quizIndex: 3, answer }, coords)).toEqual(response);
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/v2/culture-missions/31/progress', method: 'PATCH', data: { quizIndex: 3, answer }, params: coords }), undefined);
  });

  it('중단은 답변 본문 없이 좌표를 전달한다', async () => {
    await stop(31, coords);
    expect(request).toHaveBeenCalledWith({ url: '/api/v2/culture-missions/31/progress/stop', method: 'PATCH', params: coords }, undefined);
  });

  it('서버 실패를 완료 응답으로 바꾸지 않는다', async () => {
    request.mockRejectedValue(new Error('연결 실패'));
    await expect(stop(31, coords)).rejects.toThrow('연결 실패');
  });
});
