package com.jamkkanjeju.server.domain.map.controller;

import com.jamkkanjeju.server.domain.auth.security.AuthUser;
import com.jamkkanjeju.server.domain.map.dto.RecordVisitedLocationsRequest;
import com.jamkkanjeju.server.domain.map.service.VisitedLocationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 앱이 보낸 사용자 좌표로 방문 장소를 판정하는 요청을 검증하고 서비스에 전달한다. */
@Tag(name = "map")
@RestController
@RequestMapping("/api/v2/users/me")
@RequiredArgsConstructor
public class VisitedLocationController {

    private final VisitedLocationService visitedLocationService;

    /** 좌표가 인증 반경 안에 들어가는 장소의 방문 기록을 남기고 본문 없이 응답한다. */
    @Operation(summary = "방문 장소 판정")
    @PostMapping("/visited-locations")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void recordVisitedLocations(@AuthenticationPrincipal AuthUser authUser,
                                       @Valid @RequestBody RecordVisitedLocationsRequest request) {
        visitedLocationService.recordVisitedLocations(authUser.userId(), request);
    }
}
