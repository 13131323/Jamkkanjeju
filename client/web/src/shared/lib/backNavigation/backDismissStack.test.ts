import { describe, expect, it, vi } from 'vitest';
import { dismissTopmost, pushBackDismiss, resolveHardwareBackAction } from './backDismissStack';

describe('하드웨어 뒤로가기', () => {
  it('열린 모달은 나중에 열린 것부터 하나씩 닫는다', () => {
    const closeMap = vi.fn();
    const closeConfirm = vi.fn();
    const removeMap = pushBackDismiss(closeMap);
    const removeConfirm = pushBackDismiss(closeConfirm);

    expect(dismissTopmost()).toBe(true);
    expect(closeConfirm).toHaveBeenCalledOnce();
    expect(closeMap).not.toHaveBeenCalled();
    removeConfirm();

    expect(dismissTopmost()).toBe(true);
    expect(closeMap).toHaveBeenCalledOnce();
    removeMap();

    expect(dismissTopmost()).toBe(false);
  });

  it('홈은 히스토리가 있어도 이전 화면으로 가지 않고 종료를 확인한다', () => {
    expect(resolveHardwareBackAction('/', true)).toBe('confirm-exit');
    expect(resolveHardwareBackAction('/', false)).toBe('confirm-exit');
  });

  it('홈이 아니면 이전 화면으로, 되돌아갈 곳이 없으면 홈으로 간다', () => {
    expect(resolveHardwareBackAction('/map', true)).toBe('history-back');
    expect(resolveHardwareBackAction('/map/12', false)).toBe('go-home');
  });
});
