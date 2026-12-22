import { describe, expect, it } from 'vitest';
import { ADMIN_LONG_PRESS_MOVE_TOLERANCE_PX, exceedsLongPressTolerance } from './useAdminLongPressRelocate';

describe('관리자 길게 눌러 위치 옮기기', () => {
  it('허용 범위 안의 흔들림은 같은 누르기로 본다', () => {
    expect(exceedsLongPressTolerance({ x: 100, y: 100 }, { x: 100 + ADMIN_LONG_PRESS_MOVE_TOLERANCE_PX, y: 100 })).toBe(false);
  });

  it('허용 범위를 넘게 움직이면 지도 끌기로 보고 취소한다', () => {
    expect(exceedsLongPressTolerance({ x: 100, y: 100 }, { x: 108, y: 108 })).toBe(true);
  });
});
