import { describe, expect, it } from 'vitest';
import type { ClusteredPlaceLocation } from '@entities/place';
import { buildWideGroups, buildWideSplitClusters } from './usePlaceGroups';

// 장소끼리 1km 클러스터 거리보다 충분히 떨어지게 위도를 0.1도씩 벌린다 — 한 장소가 원 하나가 된다
function place(id: number, missionType: ClusteredPlaceLocation['missionType'], hasReceivedCoupon: boolean): ClusteredPlaceLocation {
  return { id, coords: { lat: 33.2 + id * 0.1, lng: 126.5 }, missionId: missionType ? id * 10 : null, missionType, hasReceivedCoupon };
}

const treasure = place(1, 'TREASURE', false);
const coop = place(2, 'COOPERATIVE', false);
const couponOnly = place(3, null, true);
const treasureWithCoupon = place(4, 'TREASURE', true);
const nothing = place(5, null, false);
const all = [treasure, coop, couponOnly, treasureWithCoupon, nothing];

function countsByKind(filter: Parameters<typeof buildWideSplitClusters>[1]) {
  const counts: Record<string, number> = {};
  for (const cluster of buildWideSplitClusters(all, filter)) counts[cluster.missionType] = (counts[cluster.missionType] ?? 0) + cluster.count;
  return counts;
}

describe('buildWideSplitClusters', () => {
  it('전체 필터에서는 쿠폰 사용처를 미션보다 우선해 연분홍(coupon) 원으로 분리한다', () => {
    expect(countsByKind('all')).toEqual({ treasure: 1, coop: 1, coupon: 2 });
  });

  it('쿠폰 필터에서는 미션 유무와 상관없이 쿠폰 사용처만 연분홍 원으로 묶는다', () => {
    expect(countsByKind('coupon')).toEqual({ coupon: 2 });
  });

  it('보물찾기 필터에서는 쿠폰이 있어도 보물찾기 원에 센다', () => {
    expect(countsByKind('treasure')).toEqual({ treasure: 2 });
  });

  it('미션·쿠폰이 모두 없는 장소는 원에 넣지 않는다', () => {
    expect(buildWideSplitClusters([nothing], 'all')).toEqual([]);
  });
});

describe('buildWideGroups', () => {
  it('검은 원은 미션 장소와 쿠폰 사용처를 함께 세고 둘 다 없는 장소는 제외한다', () => {
    expect(buildWideGroups(all, 'all').reduce((sum, group) => sum + group.count, 0)).toBe(4);
  });

  it('쿠폰 필터에서는 쿠폰 사용처만 센다', () => {
    expect(buildWideGroups(all, 'coupon').reduce((sum, group) => sum + group.count, 0)).toBe(2);
  });
});
