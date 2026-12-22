import { wasApiErrorNotified } from '@packages/shared';
import { useCallback } from 'react';
import { useToast } from '@/components/Toast/Toast';
import { TOAST_COOP_CTA_CLEARANCE } from '@/components/Toast/styles';
import { useStartCoopMission } from '@/hooks/useCoopMission';
import { describeApiError } from '@/utils/apiError';
import { coopFailureMessage, resolveCoopFailure } from '@/utils/coopFailure';
import { coopTrace } from '@/utils/coopTrace';
import { coopHrefForScreen, coopScreenForStep } from '@/utils/coopStep';
import { navigate } from '@/utils/navigate';

export type CoopEnterResult = 'entered' | 'already-completed' | 'failed';

export function useEnterCoopRoom(): (cooperativeMissionId: number, mode: 'push' | 'replace') => Promise<CoopEnterResult> {
  const { show } = useToast();
  const { start } = useStartCoopMission();

  return useCallback(
    async (cooperativeMissionId, mode) => {
      try {
        const started = await start(cooperativeMissionId);

        const screen = coopScreenForStep(started.currentStep);
        const route = coopHrefForScreen(screen === 'complete' ? 'materials' : screen);

        if (mode === 'replace') navigate.replaceProgrammatic(route);
        else navigate.pushProgrammatic(route);
        return 'entered';
      } catch (error) {
        const failure = resolveCoopFailure(error);
        coopTrace('방열기:실패', { failure, detail: describeApiError(error) });

        if (!wasApiErrorNotified(error)) show(coopFailureMessage(failure), { bottomClearance: TOAST_COOP_CTA_CLEARANCE });
        return 'failed';
      }
    },
    [start, show],
  );
}
