package com.jamkkanjeju.server.domain.cooperativemission.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** URL로 협동 미션에 참여를 요청할 때 초대 링크에서 추출한 팀 토큰과, 미션 장소 방문 판정에 쓸 현재 위치를 담는다. */
public record JoinCooperativeMissionRequest(
        @NotBlank @Size(max = 100) String teamToken,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude
) {

    /** 팀 토큰 앞뒤의 불필요한 공백을 제거한다. */
    public JoinCooperativeMissionRequest {
        if (teamToken != null) {
            teamToken = teamToken.trim();
        }
    }
}
