'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { dismissTopmost, resolveHardwareBackAction } from '@shared/lib/backNavigation';
import { listenFromApp, sendToApp } from '@shared/lib/bridge/utils';
import { ConfirmModal } from './ConfirmModal';

/**
 * 앱 홈 WebView의 하드웨어 뒤로가기(HARDWARE_BACK_PRESSED)를 처리한다.
 *
 * 1. 열린 모달·시트가 있으면 맨 위 것 하나를 닫는다(useBackDismiss로 등록된 것).
 * 2. 없으면 홈(/)에서는 앱 종료 확인 모달을 띄운다. 앱은 이 모달의 "예"로만 종료된다.
 * 3. 홈이 아니면 이전 화면으로 가고, 되돌아갈 web 히스토리가 없으면 홈으로 간다.
 */
export function HardwareBackHandler() {
  const router = useRouter();
  const pathname = usePathname();
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);

  useEffect(
    () =>
      listenFromApp((message) => {
        if (message.type !== 'HARDWARE_BACK_PRESSED') return;
        if (dismissTopmost()) return;

        const action = resolveHardwareBackAction(window.location.pathname, message.payload.canGoBack ?? false);
        if (action === 'confirm-exit') setIsExitConfirmOpen(true);
        else if (action === 'history-back') router.back();
        else router.replace('/');
      }),
    [router],
  );

  // 홈을 벗어나면(다른 경로로 이동) 종료 확인 모달은 의미가 없다
  if (!isExitConfirmOpen || pathname !== '/') return null;

  return (
    <ConfirmModal
      title="앱을 종료하시겠습니까?"
      cancelLabel="아니요"
      confirmLabel="예"
      pending={false}
      onCancel={() => setIsExitConfirmOpen(false)}
      onConfirm={() => {
        setIsExitConfirmOpen(false);
        sendToApp({ type: 'EXIT_APP', payload: {} });
      }}
    />
  );
}
