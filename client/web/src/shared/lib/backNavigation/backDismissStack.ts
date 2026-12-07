/**
 * 하드웨어 뒤로가기로 닫을 수 있는 열린 모달·시트의 닫기 함수 목록. 나중에 열린 것이 위에 있다.
 * 앱이 HARDWARE_BACK_PRESSED를 보내면 맨 위 것 하나만 닫는다(HardwareBackHandler).
 */
const stack: { id: number; close: () => void }[] = [];
let nextId = 0;

/** 닫기 함수를 맨 위에 올린다. 돌려준 함수로 내린다(모달이 닫히거나 사라질 때) */
export function pushBackDismiss(close: () => void): () => void {
  const id = nextId++;
  stack.push({ id, close });
  return () => {
    const index = stack.findIndex((entry) => entry.id === id);
    if (index !== -1) stack.splice(index, 1);
  };
}

/** 맨 위 모달을 닫는다. 열린 모달이 없으면 false다 */
export function dismissTopmost(): boolean {
  const top = stack.at(-1);
  if (!top) return false;
  top.close();
  return true;
}

/** 모달이 없을 때 뒤로가기가 할 일. 홈에서는 종료 확인, 그 밖에서는 이전 화면(없으면 홈) */
export type HardwareBackAction = 'confirm-exit' | 'history-back' | 'go-home';

export function resolveHardwareBackAction(pathname: string, canGoBack: boolean): HardwareBackAction {
  // 홈은 히스토리가 남아 있어도(홈 > 지도 > 홈) 이전 화면으로 가지 않는다. 앱은 홈에서만 끝난다
  if (pathname === '/') return 'confirm-exit';
  return canGoBack ? 'history-back' : 'go-home';
}
