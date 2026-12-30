'use client';

import { useId } from 'react';
import { useBackDismiss } from '@shared/lib/backNavigation';

/** 지도에 들어올 때마다 3초 누르기 이동을 안내하는 모달. X 버튼(또는 뒤로가기)으로 닫는다 */
export function LongPressGuideModal({ onClose }: { onClose: () => void }) {
  const messageId = useId();
  useBackDismiss(onClose);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 px-8">
      <div role="dialog" aria-modal="true" aria-labelledby={messageId} className="bg-cool-neutral-white relative w-full max-w-90 rounded-3xl px-6 pt-14 pb-8">
        <button type="button" aria-label="닫기" onClick={onClose} className="text-warm-neutral-900 absolute top-3 right-3 flex h-10 w-10 items-center justify-center">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        <p id={messageId} className="text-label-lg text-warm-neutral-900 text-center font-bold break-keep">
          원하는 위치를 3초 눌러 해당 장소로 이동할 수 있습니다
        </p>
      </div>
    </div>
  );
}
