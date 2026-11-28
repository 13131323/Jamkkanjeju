/** 협동 미션 v2 시작·이어하기 응답. 상태는 GET progress로 조회한다. */
export interface CooperativeMissionStartResponse {
  cooperativeMissionProgressId: number;
  teamToken: string | null;
}
