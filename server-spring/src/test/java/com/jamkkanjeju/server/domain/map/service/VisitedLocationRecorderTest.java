package com.jamkkanjeju.server.domain.map.service;

import static com.jamkkanjeju.server.domain.auth.support.AuthFixtures.activeUser;
import static com.jamkkanjeju.server.domain.map.support.MapLocationDetailFixtures.locationAt;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.jamkkanjeju.server.domain.map.entity.VisitedLocation;
import com.jamkkanjeju.server.domain.map.repository.VisitedLocationRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class VisitedLocationRecorderTest {

    static final Clock CLOCK = Clock.fixed(Instant.parse("2026-10-16T03:00:00Z"), ZoneOffset.UTC);

    @Mock VisitedLocationRepository visits;
    VisitedLocationRecorder recorder;
    final com.jamkkanjeju.server.domain.auth.entity.User user = activeUser(15L);
    final com.jamkkanjeju.server.domain.map.entity.Location location = locationAt(21L, 126.3);

    @BeforeEach
    void setUp() {
        recorder = new VisitedLocationRecorder(visits, CLOCK);
    }

    @Test
    void 방문기록이_없으면_현재시각으로_새로_만든다() {
        when(visits.existsByUserIdAndLocationId(15L, 21L)).thenReturn(false);

        recorder.recordIfAbsent(user, location);

        var captor = ArgumentCaptor.forClass(VisitedLocation.class);
        verify(visits).save(captor.capture());
        assertThat(captor.getValue().getUser()).isSameAs(user);
        assertThat(captor.getValue().getLocation()).isSameAs(location);
        assertThat(captor.getValue().getLastVisitedAt()).isEqualTo(LocalDateTime.now(CLOCK));
    }

    @Test
    void 방문기록이_있으면_저장하지_않는다() {
        when(visits.existsByUserIdAndLocationId(15L, 21L)).thenReturn(true);

        recorder.recordIfAbsent(user, location);

        verify(visits, never()).save(any());
    }
}
