package com.jamkkanjeju.server.domain.cooperativemission.service;

import static com.jamkkanjeju.server.domain.auth.support.AuthFixtures.activeUser;
import static com.jamkkanjeju.server.domain.cooperativemission.support.CooperativeMissionFixtures.*;
import static com.jamkkanjeju.server.domain.home.support.HomeFixtures.cooperativeMission;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.jamkkanjeju.server.common.exception.BusinessException;
import com.jamkkanjeju.server.common.client.BlobStorageClient;
import com.jamkkanjeju.server.common.image.ImageValidator;
import com.jamkkanjeju.server.domain.auth.repository.UserRepository;
import com.jamkkanjeju.server.domain.cooperativemission.entity.*;
import com.jamkkanjeju.server.domain.cooperativemission.repository.*;
import com.jamkkanjeju.server.domain.mission.entity.MissionActivationStatus;
import com.jamkkanjeju.server.domain.mission.repository.MissionRewardStatusRepository;
import com.jamkkanjeju.server.domain.mission.service.MissionRewardGranter;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

/** DB 없이 협동 미션 검증 순서·신규·이어하기·실패 분기를 검증한다. */
@ExtendWith(MockitoExtension.class)
class StartCooperativeMissionServiceTest {
    @Mock com.jamkkanjeju.server.domain.map.service.VisitedLocationRecorder visits;
    @Mock UserRepository users;
    @Mock CooperativeMissionRepository missions;
    @Mock CooperativeMissionProgressRepository progresses;
    @Mock CooperativeMissionParticipantRepository participants;
    @Mock CooperativeMissionRoleProgressRepository roleProgresses;
    @Mock CooperativeRoleCardRepository cards;
    @Mock MissionRewardStatusRepository rewardStatuses;
    @Mock MissionRewardGranter rewardGranter;
    @Mock ImageValidator imageValidator;
    @Mock BlobStorageClient blobStorageClient;
    @Mock CooperativeMissionPhotoVerifier photoVerifier;
    CooperativeMissionService service;
    final com.jamkkanjeju.server.domain.auth.entity.User user = activeUser(15L);
    final CooperativeMission mission = cooperativeMission(31L, com.jamkkanjeju.server.domain.home.support.HomeFixtures.location(8L, "장소", 33.3, 126.3));
    final com.jamkkanjeju.server.domain.cooperativemission.dto.StartCooperativeMissionLocationRequest location =
            new com.jamkkanjeju.server.domain.cooperativemission.dto.StartCooperativeMissionLocationRequest(33.3, 126.3);

    @BeforeEach
    void setUp() {
        service = new CooperativeMissionService(users, missions, progresses, participants,
                roleProgresses, cards, rewardStatuses, rewardGranter, imageValidator, blobStorageClient, photoVerifier, new com.jamkkanjeju.server.domain.map.service.TravelEstimator(), new com.jamkkanjeju.server.domain.mission.service.MissionCompletionChecker(), CLOCK, visits);
    }

    @Test
    void 없는_사용자는_잠금조회에서_중단한다() {
        error("UNAUTHORIZED");
        verify(users).findByIdForUpdate(15L);
        verifyNoInteractions(missions, progresses, participants);
    }

    @Test
    void 미션이_없으면_참가조회와_생성을_하지_않는다() {
        when(users.findByIdForUpdate(15L)).thenReturn(Optional.of(user));
        error("COOPERATIVE_MISSION_NOT_FOUND");
        verifyNoInteractions(progresses, participants);
    }

    @Test
    void 비활성이면_참가조회와_생성을_하지_않는다() {
        ready();
        mission.changeStatus(MissionActivationStatus.INACTIVE);
        error("COOPERATIVE_MISSION_INACTIVE");
        verifyNoInteractions(progresses, participants);
    }

    @Test
    void 신규_팀_저장후_고정시각의_방장을_연결한다() {
        ready();
        saveProgress();
        var response = service.startCooperativeMission(15L, 31L, location);
        assertThat(response.cooperativeMissionProgressId()).isEqualTo(72L);
        assertThat(response.created()).isTrue();
        var captor = ArgumentCaptor.forClass(CooperativeMissionParticipant.class);
        var order = inOrder(users, missions, participants, progresses);
        order.verify(users).findByIdForUpdate(15L);
        order.verify(missions).findById(31L);
        // 완료 기록 확인과 이어갈 팀 조회에서 한 번씩 조회한다
        order.verify(participants, times(2)).findAllByUserIdAndMissionId(15L, 31L);
        order.verify(progresses).save(any());
        order.verify(participants).save(captor.capture());
        var host = captor.getValue();
        assertThat(host.getUser()).isSameAs(user);
        assertThat(host.getParticipantRole()).isEqualTo(ParticipantRole.HOST);
        assertThat(host.getParticipantStatus()).isEqualTo(ParticipantStatus.ACCEPTED);
        assertThat(host.getJoinedAt()).isEqualTo(LocalDateTime.now(CLOCK));
        var progress = host.getCooperativeMissionProgress();
        assertThat(progress.getCooperativeMission()).isSameAs(mission);
        assertThat(progress.getCurrentStep()).isEqualTo(1);
        assertThat(progress.getMissionStatus().name()).isEqualTo("IN_PROGRESS");
        assertThat(progress.getCompletedAt()).isNull();
        assertThat(progress.getTeamToken()).matches("[A-Za-z0-9_-]{43}").hasSizeLessThanOrEqualTo(100);
        assertThat(Base64.getUrlDecoder().decode(progress.getTeamToken())).hasSize(32);
        assertThat(response.teamToken()).isEqualTo(progress.getTeamToken());
        // 방문 판정을 통과한 미션 장소를 방문 기록으로 남긴다
        verify(visits).recordIfAbsent(user, mission.getLocation());
    }

    @ParameterizedTest
    @CsvSource({"PENDING,HOST", "PENDING,MEMBER", "ACCEPTED,HOST", "ACCEPTED,MEMBER"})
    void 역할과_무관하게_기존팀을_변경없이_이어간다(ParticipantStatus status, ParticipantRole role) {
        ready();
        var progress = progress(71L, mission);
        var participant = participant(user, progress, status, role);
        when(participants.findAllByUserIdAndMissionId(15L, 31L)).thenReturn(List.of(participant));
        var response = service.startCooperativeMission(15L, 31L, location);
        assertThat(response.cooperativeMissionProgressId()).isEqualTo(71L);
        assertThat(response.created()).isFalse();
        assertThat(response.teamToken()).isEqualTo(
                status == ParticipantStatus.ACCEPTED && role == ParticipantRole.HOST
                        ? progress.getTeamToken()
                        : null);
        assertThat(progress.getCurrentStep()).isEqualTo(2);
        assertThat(progress.getTeamToken()).isEqualTo("existing-team-token-71");
        assertThat(progress.getCompletedAt()).isNull();
        assertThat(participant.getParticipantStatus()).isEqualTo(status);
        assertThat(participant.getParticipantRole()).isEqualTo(role);
        assertThat(participant.getJoinedAt()).isEqualTo(status == ParticipantStatus.PENDING ? null : JOINED_AT);
        verifyNoInteractions(progresses);
        verify(participants, never()).save(any());
    }

    @Test
    void 수락된_참가자로_완료한_기록이_있으면_409이고_새팀을_만들지_않는다() {
        ready();
        var old = progress(71L, mission);
        old.complete(JOINED_AT);
        when(participants.findAllByUserIdAndMissionId(15L, 31L)).thenReturn(
                List.of(participant(user, old, ParticipantStatus.ACCEPTED, ParticipantRole.MEMBER)));
        error("COOPERATIVE_MISSION_ALREADY_COMPLETED");
        assertThat(old.getMissionStatus().name()).isEqualTo("COMPLETED");
        assertThat(old.getCompletedAt()).isEqualTo(JOINED_AT);
        verifyNoInteractions(progresses);
        verify(participants, never()).save(any());
    }

    @Test
    void 완료한_기록이_있으면_진행중인_팀이_있어도_409다() {
        ready();
        var old = progress(70L, mission);
        old.complete(JOINED_AT);
        var current = progress(71L, mission);
        when(participants.findAllByUserIdAndMissionId(15L, 31L)).thenReturn(List.of(
                participant(user, old, ParticipantStatus.ACCEPTED, ParticipantRole.HOST),
                participant(user, current, ParticipantStatus.PENDING, ParticipantRole.MEMBER)));
        error("COOPERATIVE_MISSION_ALREADY_COMPLETED");
        verifyNoInteractions(progresses);
        verify(participants, never()).save(any());
    }

    @Test
    void 완료된_팀이어도_수락되지_않은_기록은_완료로_보지_않고_새팀을_만든다() {
        ready();
        var old = progress(71L, mission);
        old.complete(JOINED_AT);
        when(participants.findAllByUserIdAndMissionId(15L, 31L)).thenReturn(
                List.of(participant(user, old, ParticipantStatus.PENDING, ParticipantRole.MEMBER)));
        saveProgress();
        assertThat(service.startCooperativeMission(15L, 31L, location).cooperativeMissionProgressId()).isEqualTo(72L);
    }

    @Test
    void 진행도_저장실패는_참가자를_저장하지_않는다() {
        ready();
        var failure = new IllegalStateException("진행도 저장 실패");
        when(progresses.save(any())).thenThrow(failure);
        assertThatThrownBy(() -> service.startCooperativeMission(15L, 31L, location)).isSameAs(failure);
        verify(participants, never()).save(any());
    }

    @Test
    void 참가자_저장실패는_원래예외를_전파한다() {
        ready();
        saveProgress();
        var failure = new IllegalStateException("참가자 저장 실패");
        when(participants.save(any())).thenThrow(failure);
        assertThatThrownBy(() -> service.startCooperativeMission(15L, 31L, location)).isSameAs(failure);
    }

    @Test
    void 장소_반경밖이면_참가조회와_생성을_하지_않는다() {
        ready();
        // 미션 장소(33.3, 126.3, 반경 50m)에서 북쪽으로 약 1.1km 떨어진 위치
        var far = new com.jamkkanjeju.server.domain.cooperativemission.dto.StartCooperativeMissionLocationRequest(33.31, 126.3);
        assertThatThrownBy(() -> service.startCooperativeMission(15L, 31L, far))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode().code()).isEqualTo("COOPERATIVE_LOCATION_NOT_VISITED"));
        verifyNoInteractions(progresses, visits);
        verify(participants, never()).save(any());
    }

    @Test
    void 장소가_없는_미션은_비활성으로_거절한다() {
        ready();
        ReflectionTestUtils.setField(mission, "location", null);
        error("COOPERATIVE_MISSION_INACTIVE");
        verifyNoInteractions(progresses, participants);
    }

    /** 현재 사용자와 활성 미션을 준비한다. */
    private void ready() {
        when(users.findByIdForUpdate(15L)).thenReturn(Optional.of(user));
        when(missions.findById(31L)).thenReturn(Optional.of(mission));
    }

    /** DB 생성 ID를 고정해 신규 저장 결과를 준비한다. */
    private void saveProgress() {
        when(progresses.save(any())).thenAnswer(invocation -> {
            CooperativeMissionProgress progress = invocation.getArgument(0);
            ReflectionTestUtils.setField(progress, "id", 72L);
            return progress;
        });
        when(participants.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
    }

    /** 서비스 오류 코드를 확인한다. */
    private void error(String code) {
        assertThatThrownBy(() -> service.startCooperativeMission(15L, 31L, location))
                .isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.getErrorCode().code()).isEqualTo(code));
    }
}
