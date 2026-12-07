import * as TaskManager from 'expo-task-manager';

/** 이전 빌드가 OS에 등록한 걸음 수 서버 전송 백그라운드 태스크 이름 */
const STEP_SYNC_TASK = 'STEP_SYNC_TASK';

/**
 * 이전 빌드가 등록해 둔 걸음 수 전송 태스크를 지운다.
 *
 * 걸음 수는 이제 서버로 보내지 않아 태스크 정의도 없다. 앱을 덮어 설치하면 OS에는 등록이 남아
 * 정의 없는 태스크를 계속 깨우므로, 남아 있을 때만 한 번 해제한다.
 */
export async function unregisterStepSyncTask(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(STEP_SYNC_TASK)) {
      await TaskManager.unregisterTaskAsync(STEP_SYNC_TASK);
    }
  } catch (error) {
    console.warn('[StepSyncTaskCleanup] 해제 실패:', error);
  }
}
