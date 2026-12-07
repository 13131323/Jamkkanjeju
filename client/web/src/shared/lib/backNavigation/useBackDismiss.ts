'use client';

import { useEffect, useRef } from 'react';
import { pushBackDismiss } from './backDismissStack';

/**
 * 열려 있는 동안 하드웨어 뒤로가기가 이 모달·시트를 닫게 한다. 앱 WebView에서만 의미가 있다.
 * enabled가 false면(진행 중이라 닫으면 안 될 때 등) 등록하지 않는다.
 */
export function useBackDismiss(onClose: () => void, enabled = true): void {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!enabled) return;
    return pushBackDismiss(() => onCloseRef.current());
  }, [enabled]);
}
