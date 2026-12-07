package com.jamkkanjeju.server.domain.cooperativemission.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/** 협동 미션 시작·이어하기 요청 위치. 미션 장소의 인증 반경 안에 있는지 판정하는 데만 사용한다. */
public record StartCooperativeMissionLocationRequest(
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude
) {
}
