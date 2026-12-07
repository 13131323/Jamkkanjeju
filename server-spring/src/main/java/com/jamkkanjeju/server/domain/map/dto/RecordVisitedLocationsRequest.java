package com.jamkkanjeju.server.domain.map.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

/** 앱이 측정한 사용자 좌표와 측정 시각(offset 없는 KST)을 전달한다. */
public record RecordVisitedLocationsRequest(
        @NotNull LocalDateTime recordedAt,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude
) {
}
