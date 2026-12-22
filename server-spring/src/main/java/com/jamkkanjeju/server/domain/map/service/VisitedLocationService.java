package com.jamkkanjeju.server.domain.map.service;

import com.jamkkanjeju.server.common.exception.BusinessException;
import com.jamkkanjeju.server.common.exception.CommonErrorCode;
import com.jamkkanjeju.server.domain.auth.entity.User;
import com.jamkkanjeju.server.domain.auth.repository.UserRepository;
import com.jamkkanjeju.server.domain.map.dto.RecordVisitedLocationsRequest;
import com.jamkkanjeju.server.domain.map.entity.Location;
import com.jamkkanjeju.server.domain.map.entity.VisitedLocation;
import com.jamkkanjeju.server.domain.map.repository.LocationRepository;
import com.jamkkanjeju.server.domain.map.repository.VisitedLocationRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 사용자 좌표가 장소별 인증 반경 안에 들어가는 장소를 방문 기록으로 남긴다. 좌표 자체는 저장하지 않는다. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class VisitedLocationService {

    /** 기기와 서버의 시계 차이를 고려해 허용하는 미래 측정 시각의 범위 */
    private static final Duration RECORDED_AT_FUTURE_TOLERANCE = Duration.ofMinutes(1);

    /** 위도 1도에 해당하는 거리(m). 후보 범위 계산에만 쓰고 실제 판정은 TravelEstimator 거리로 한다. */
    private static final double METERS_PER_LATITUDE_DEGREE = 111_320;

    private final UserRepository userRepository;
    private final LocationRepository locationRepository;
    private final VisitedLocationRepository visitedLocationRepository;
    private final TravelEstimator travelEstimator;
    private final Clock clock;

    /** 반경 안의 장소마다 방문 기록을 새로 만들거나, 이미 있으면 더 늦은 측정 시각으로 마지막 방문 시각을 갱신한다. */
    @Transactional
    public void recordVisitedLocations(Long userId, RecordVisitedLocationsRequest request) {
        // 1. 현재 사용자와 측정 시각 확인
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(CommonErrorCode.UNAUTHORIZED));
        LocalDateTime recordedAt = request.recordedAt();
        if (recordedAt.isAfter(LocalDateTime.now(clock).plus(RECORDED_AT_FUTURE_TOLERANCE))) {
            throw new BusinessException(CommonErrorCode.INVALID_REQUEST);
        }

        // 2. 최대 인증 반경으로 계산한 사용자 주변 범위의 후보 장소 조회
        Integer maxRadius = locationRepository.findMaxRadius();
        if (maxRadius == null) {
            return;
        }
        double latitude = request.latitude();
        double longitude = request.longitude();
        double latitudeDelta = maxRadius / METERS_PER_LATITUDE_DEGREE;
        double longitudeDelta = maxRadius / (METERS_PER_LATITUDE_DEGREE * Math.cos(Math.toRadians(latitude)));
        List<Location> candidates = locationRepository.findAllByLatitudeBetweenAndLongitudeBetween(
                latitude - latitudeDelta, latitude + latitudeDelta,
                longitude - longitudeDelta, longitude + longitudeDelta);

        // 3. 장소별 인증 반경 안에 있는 장소만 방문 장소로 판정
        List<Location> visitedLocations = candidates.stream()
                .filter(location -> travelEstimator.distanceMeter(latitude, longitude,
                        location.getLatitude(), location.getLongitude()) <= location.getRadius())
                .toList();
        if (visitedLocations.isEmpty()) {
            return;
        }

        // 4. 기존 방문 기록은 마지막 방문 시각만 갱신하고, 없으면 새로 생성
        Map<Long, VisitedLocation> existingByLocationId = visitedLocationRepository
                .findAllByUserIdAndLocationIdIn(userId, visitedLocations.stream().map(Location::getId).toList())
                .stream()
                .collect(Collectors.toMap(visited -> visited.getLocation().getId(), Function.identity()));
        List<VisitedLocation> newVisits = visitedLocations.stream()
                .filter(location -> !existingByLocationId.containsKey(location.getId()))
                .map(location -> VisitedLocation.builder()
                        .user(user)
                        .location(location)
                        .lastVisitedAt(recordedAt)
                        .build())
                .toList();
        // 늦게 도착한 과거 좌표로 마지막 방문 시각을 되돌리지 않는다.
        existingByLocationId.values().stream()
                .filter(visited -> recordedAt.isAfter(visited.getLastVisitedAt()))
                .forEach(visited -> visited.updateLastVisitedAt(recordedAt));
        visitedLocationRepository.saveAll(newVisits);
    }
}
