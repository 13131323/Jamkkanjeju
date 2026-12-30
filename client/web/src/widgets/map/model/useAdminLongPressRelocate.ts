'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { readLoginSession } from '@shared/api/auth/session';
import { isAppWebView, sendToApp } from '@shared/lib/bridge/utils';

/** 이만큼 누르고 있어야 기준 위치를 옮긴다(ms) */
export const ADMIN_LONG_PRESS_MS = 3000;

/** 누르는 동안 이보다 멀리 움직이면 지도 끌기로 보고 취소한다(px) */
export const ADMIN_LONG_PRESS_MOVE_TOLERANCE_PX = 10;

/** 마커·클러스터처럼 누를 수 있는 지도 요소. 이 위에서 시작한 누르기는 빈 구역이 아니다 */
const PRESSABLE_SELECTOR = '.js-pressable';

/** 누르기 시작점과 지금 위치의 거리가 허용 범위를 넘었는지 판단한다 */
export function exceedsLongPressTolerance(start: { x: number; y: number }, current: { x: number; y: number }): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) > ADMIN_LONG_PRESS_MOVE_TOLERANCE_PX;
}

/** 3초 누르기 이동을 쓸 수 있는지 판단한다. 앱 WebView 안의 관리자 세션만 해당한다 */
export function canRelocateByLongPress(): boolean {
  return isAppWebView() && readLoginSession()?.loginUser.role === 'ADMIN';
}

/**
 * 관리자 계정 전용: 지도의 빈 구역을 3초 누르면 그 지점을 앱에 보내 관리자 기준 위치를 옮긴다.
 *
 * 앱 WebView 안의 관리자 세션에서만 동작한다. 좌표 이동량은 앱이 계산하고 저장하므로(app/src/store/adminLocation.ts)
 * web은 누른 지점의 위경도만 보낸다. 손을 떼면 브라우저가 click을 만들어 지도 클릭 동작(시트 닫기 등)이
 * 함께 일어나므로, 옮긴 직후의 click 한 번은 삼킨다.
 */
export function useAdminLongPressRelocate(map: kakao.maps.Map | null, containerRef: RefObject<HTMLDivElement | null>, onRelocated: () => void): void {
  const onRelocatedRef = useRef(onRelocated);

  useEffect(() => {
    onRelocatedRef.current = onRelocated;
  }, [onRelocated]);

  useEffect(() => {
    const container = containerRef.current;
    if (!map || !container) return;
    if (!canRelocateByLongPress()) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let start: { x: number; y: number } | null = null;
    let activePointers = 0;
    let suppressNextClick = false;

    const cancel = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      start = null;
    };

    const handlePointerDown = (event: PointerEvent) => {
      activePointers += 1;
      // 두 손가락(확대·축소)이나 마커 위에서 시작한 누르기는 대상이 아니다
      if (activePointers > 1 || (event.target instanceof Element && event.target.closest(PRESSABLE_SELECTOR))) {
        cancel();
        return;
      }
      start = { x: event.clientX, y: event.clientY };
      const pressedAt = start;
      timer = setTimeout(() => {
        timer = null;
        const rect = container.getBoundingClientRect();
        const latLng = map.getProjection().coordsFromContainerPoint(new window.kakao.maps.Point(pressedAt.x - rect.left, pressedAt.y - rect.top));
        sendToApp({ type: 'ADMIN_POSITION_SET', payload: { latitude: latLng.getLat(), longitude: latLng.getLng() } });
        suppressNextClick = true;
        navigator.vibrate?.(50);
        onRelocatedRef.current();
      }, ADMIN_LONG_PRESS_MS);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (start && exceedsLongPressTolerance(start, { x: event.clientX, y: event.clientY })) cancel();
    };

    const handlePointerEnd = () => {
      activePointers = Math.max(0, activePointers - 1);
      cancel();
    };

    const handleClick = (event: MouseEvent) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      event.stopPropagation();
      event.preventDefault();
    };

    container.addEventListener('pointerdown', handlePointerDown, true);
    container.addEventListener('pointermove', handlePointerMove, true);
    container.addEventListener('pointerup', handlePointerEnd, true);
    container.addEventListener('pointercancel', handlePointerEnd, true);
    container.addEventListener('click', handleClick, true);

    return () => {
      cancel();
      container.removeEventListener('pointerdown', handlePointerDown, true);
      container.removeEventListener('pointermove', handlePointerMove, true);
      container.removeEventListener('pointerup', handlePointerEnd, true);
      container.removeEventListener('pointercancel', handlePointerEnd, true);
      container.removeEventListener('click', handleClick, true);
    };
  }, [map, containerRef]);
}
