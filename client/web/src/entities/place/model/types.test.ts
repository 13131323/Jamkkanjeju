import { describe, expect, it } from 'vitest';
import { toClusteredPlaceLocation } from './types';

describe('toClusteredPlaceLocation', () => {
  it('간소 응답의 쿠폰 사용처 여부를 그대로 옮긴다', () => {
    const location = toClusteredPlaceLocation({ id: 1, latitude: 33.5, longitude: 126.5, missionId: null, missionType: null, hasReceivedCoupon: true });
    expect(location.hasReceivedCoupon).toBe(true);
  });

  it('필드가 없는 응답은 쿠폰 사용처가 아닌 것으로 본다', () => {
    const location = toClusteredPlaceLocation({ id: 1, latitude: 33.5, longitude: 126.5 });
    expect(location.hasReceivedCoupon).toBe(false);
  });
});
