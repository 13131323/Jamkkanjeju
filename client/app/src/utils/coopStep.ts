import { COOP_STEP, MISSION_PROGRESS_STATUS, type MissionProgressStatus } from '@packages/shared';

export type CoopScreen = 'invite' | 'materials' | 'complete';

export function coopScreenForStep(currentStep: number | null | undefined): CoopScreen {
  switch (currentStep) {
    case COOP_STEP.INVITE:
      return 'invite';
    case COOP_STEP.MISSION:
      return 'materials';
    case COOP_STEP.COMPLETE:
      return 'complete';
    default:
      return 'invite';
  }
}

export type CoopAssignPhase = 'unknown' | 'idle' | 'assigning' | 'stalled';

export function coopAssignPhase(currentStep: number | null | undefined, inFlightOnThisDevice: boolean, hasSavedAssignments = false): CoopAssignPhase {
  if (inFlightOnThisDevice) return 'assigning';
  if (currentStep === null || currentStep === undefined) return 'unknown';
  return currentStep === COOP_STEP.INVITE && hasSavedAssignments ? 'stalled' : 'idle';
}

export function coopInviteActionsOpen(phase: CoopAssignPhase, currentStep: number | null | undefined): boolean {
  if (coopScreenAdvance('invite', currentStep) !== null) return false;
  return phase === 'idle' || phase === 'stalled';
}

export type CoopInviteNoticeKind = 'ready' | 'assigning' | 'stalled' | 'pending-review';

export function coopInviteNoticeKind(phase: CoopAssignPhase, options: { canRetryAssign: boolean; blockedByPending: boolean }): CoopInviteNoticeKind {
  if (options.canRetryAssign) return options.blockedByPending ? 'pending-review' : 'stalled';
  if (phase === 'assigning' || phase === 'stalled') return 'assigning';
  return 'ready';
}

const COOP_SCREEN_ORDER: readonly CoopScreen[] = ['invite', 'materials', 'complete'];

export function coopScreenAdvance(current: CoopScreen, currentStep: number | null | undefined): CoopScreen | null {
  if (currentStep === null || currentStep === undefined) return null;

  const next = coopScreenForStep(currentStep);
  if (COOP_SCREEN_ORDER.indexOf(next) <= COOP_SCREEN_ORDER.indexOf(current)) return null;
  return next;
}

export type CoopEntryOutcome = 'resume' | 'already-completed';

export function coopEntryOutcome(missionProgressStatus: MissionProgressStatus | null | undefined): CoopEntryOutcome {
  return missionProgressStatus === MISSION_PROGRESS_STATUS.COMPLETED ? 'already-completed' : 'resume';
}

const COOP_SCREEN_ROUTES = {
  invite: '/mission/together',
  materials: '/mission/together-materials',
  complete: '/mission/complete',
} as const;

export function coopRouteForScreen(screen: CoopScreen): (typeof COOP_SCREEN_ROUTES)[CoopScreen] {
  return COOP_SCREEN_ROUTES[screen];
}

export type CoopHref = '/mission/together' | '/mission/together-materials' | { pathname: '/mission/complete'; params: { mission: 'coop' } };

export function coopHrefForScreen(screen: CoopScreen): CoopHref {
  if (screen === 'complete') return { pathname: COOP_SCREEN_ROUTES.complete, params: { mission: 'coop' } };
  return COOP_SCREEN_ROUTES[screen];
}

export function shouldPollCoopStatus(currentStep: number | null | undefined): boolean {
  return currentStep !== COOP_STEP.COMPLETE;
}

export const COOP_POLL_INTERVAL_MS = 2000;

export const COOP_POLL_BACKOFF_MS = 10000;

export function coopPollIntervalMs(currentStep: number | null | undefined, options: { foreground: boolean; rateLimited: boolean }): number | false {
  if (!options.foreground) return false;
  if (!shouldPollCoopStatus(currentStep)) return false;
  return options.rateLimited ? COOP_POLL_BACKOFF_MS : COOP_POLL_INTERVAL_MS;
}

export function coopIntroRoute(missionId: number | null | undefined): { pathname: '/mission/intro'; params: { mission: 'coop'; missionId?: string } } {
  if (missionId === null || missionId === undefined) return { pathname: '/mission/intro', params: { mission: 'coop' } };
  return { pathname: '/mission/intro', params: { mission: 'coop', missionId: String(missionId) } };
}
