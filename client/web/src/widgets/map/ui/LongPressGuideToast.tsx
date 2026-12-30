'use client';

/**
 * 지도에 들어올 때마다 3초 누르기 이동을 알리는 상단 알림. X 버튼으로 닫는다.
 * 알림 영역 밖의 지도와 버튼은 떠 있는 동안에도 그대로 쓸 수 있다.
 */
export function LongPressGuideToast({ top, onClose }: { top: string; onClose: () => void }) {
  return (
    <div
      role="status"
      className="bg-cool-neutral-white absolute left-1/2 z-20 flex h-9 w-max -translate-x-1/2 items-center gap-1 rounded-full pr-1 pl-3.5 shadow-[0_6px_16px_rgba(0,0,0,0.12),0_3px_6px_-4px_rgba(0,0,0,0.16)]"
      style={{ top }}
    >
      <p className="text-warm-neutral-900 text-[12px] font-medium whitespace-nowrap">원하는 위치를 3초 눌러 해당 장소로 이동할 수 있습니다</p>
      <button type="button" aria-label="닫기" onClick={onClose} className="text-warm-neutral-900 flex h-7 w-7 items-center justify-center">
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
