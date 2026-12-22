package com.jamkkanjeju.server.domain.map.service;

import com.jamkkanjeju.server.domain.auth.entity.User;
import com.jamkkanjeju.server.domain.map.entity.Location;
import com.jamkkanjeju.server.domain.map.entity.VisitedLocation;
import com.jamkkanjeju.server.domain.map.repository.VisitedLocationRepository;
import java.time.Clock;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** 장소 방문이 확인된 기능에서 방문 기록을 남긴다. 미션 시작처럼 서버가 방문을 판정한 모든 기능이 같은 기준으로 쓴다. */
@Component
@RequiredArgsConstructor
public class VisitedLocationRecorder {

    private final VisitedLocationRepository visitedLocationRepository;
    private final Clock clock;

    /** 사용자의 장소 방문 기록이 없을 때만 현재 시각으로 새로 만든다. 이미 있으면 마지막 방문 시각을 포함해 변경하지 않는다. */
    public void recordIfAbsent(User user, Location location) {
        if (visitedLocationRepository.existsByUserIdAndLocationId(user.getId(), location.getId())) {
            return;
        }
        visitedLocationRepository.save(VisitedLocation.builder()
                .user(user)
                .location(location)
                .lastVisitedAt(LocalDateTime.now(clock))
                .build());
    }
}
