package com.jamkkanjeju.server.domain.cooperativemission.integration;

import static com.jamkkanjeju.server.domain.auth.support.AuthFixtures.activeUser;
import static com.jamkkanjeju.server.domain.cooperativemission.support.CooperativeMissionFixtures.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jamkkanjeju.server.domain.cooperativemission.entity.*;
import com.jamkkanjeju.server.domain.cooperativemission.repository.CooperativeMissionParticipantRepository;
import com.jamkkanjeju.server.domain.cooperativemission.support.CooperativeMissionIntegrationTestSupport;
import com.jamkkanjeju.server.domain.mission.entity.*;
import com.jamkkanjeju.server.domain.auth.entity.User;
import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** 실제 인증·HTTP·JPA 연결과 상태 보존·저장 실패 롤백을 검증한다. */
@Transactional
class StartCooperativeMissionApiIntegrationTest extends CooperativeMissionIntegrationTestSupport {
    @MockitoSpyBean CooperativeMissionParticipantRepository participants;

    @Test
    void 장소없는_미션_최초는_201_반복은_200이며_ID와_같은_토큰을_반환한다() throws Exception {
        var user = user();
        var mission = mission();
        clear();
        var rewardsBefore = rewardSnapshot(user);
        var rolesBefore = count("cooperative_mission_role_progress");
        Map<String, Object> first = body(start(user, mission.getMissionId()).andExpect(status().isCreated()));
        assertThat(first).containsOnlyKeys("cooperativeMissionProgressId", "teamToken");
        long id = ((Number) first.get("cooperativeMissionProgressId")).longValue();
        assertThat(first.get("teamToken")).isInstanceOf(String.class).asString().matches("[A-Za-z0-9_-]{43}");
        clear();
        var before = snapshot(id);
        assertThat(body(start(user, mission.getMissionId()).andExpect(status().isOk()))).isEqualTo(first);
        clear();
        assertThat(snapshot(id)).isEqualTo(before);
        var progress = em.find(CooperativeMissionProgress.class, id);
        assertThat(progress.getCurrentStep()).isEqualTo(1);
        assertThat(progress.getMissionStatus()).isEqualTo(MissionProgressStatus.IN_PROGRESS);
        assertThat(progress.getCompletedAt()).isNull();
        assertThat(progress.getTeamToken()).matches("[A-Za-z0-9_-]{43}");
        assertThat(first.get("teamToken")).isEqualTo(progress.getTeamToken());
        assertThat(Base64.getUrlDecoder().decode(progress.getTeamToken())).hasSize(32);
        var rows = jdbc.queryForList("select * from cooperative_mission_participant where cooperative_mission_progress_id=?", id);
        assertThat(rows).hasSize(1);
        assertThat(rows.getFirst()).containsEntry("user_id", user.getId())
                .containsEntry("participant_status", "ACCEPTED").containsEntry("participant_role", "HOST");
        assertThat(jdbc.queryForObject("select joined_at from cooperative_mission_participant where cooperative_mission_progress_id=?",
                LocalDateTime.class, id)).isEqualTo(LocalDateTime.now(CLOCK));
        assertThat(teamCount(mission.getMissionId())).isEqualTo(1);
        assertThat(rewardSnapshot(user)).isEqualTo(rewardsBefore);
        assertThat(count("cooperative_mission_role_progress")).isEqualTo(rolesBefore);
    }

    @ParameterizedTest
    @CsvSource({"PENDING,HOST", "PENDING,MEMBER", "ACCEPTED,HOST", "ACCEPTED,MEMBER"})
    void 대기와_수락_방장과_팀원_모두_기존팀_전체를_보존한다(ParticipantStatus status, ParticipantRole role) throws Exception {
        var user = user();
        var other = user();
        var mission = mission();
        var progress = team(user, mission, status, role, false);
        em.persist(participant(other, progress, ParticipantStatus.ACCEPTED, ParticipantRole.MEMBER));
        roleProgress(progress);
        clear();
        var before = snapshot(progress.getId());
        var rewardsBefore = rewardSnapshot(user);
        Map<String, Object> response = body(start(user, mission.getMissionId()).andExpect(status().isOk())
                .andExpect(jsonPath("$.cooperativeMissionProgressId").value(progress.getId())));
        assertThat(response).containsOnlyKeys("cooperativeMissionProgressId", "teamToken");
        assertThat(response.get("teamToken")).isEqualTo(
                status == ParticipantStatus.ACCEPTED && role == ParticipantRole.HOST
                        ? progress.getTeamToken()
                        : null);
        clear();
        assertThat(snapshot(progress.getId())).isEqualTo(before);
        assertThat(rewardSnapshot(user)).isEqualTo(rewardsBefore);
        assertThat(teamCount(mission.getMissionId())).isEqualTo(1);
    }

    @Test
    void 완료이력이_있으면_409이고_기존팀과_보상을_유지한다() throws Exception {
        var user = user();
        var mission = mission();
        var old = team(user, mission, ParticipantStatus.ACCEPTED, ParticipantRole.HOST, true);
        roleProgress(old);
        var reward = MissionRewardStatus.builder().mission(mission.getMission()).user(user).build();
        reward.grantArCharacterReward(); reward.grantPointReward(); reward.grantCouponReward();
        em.persist(reward);
        clear();
        var before = snapshot(old.getId());
        var rewardsBefore = rewardSnapshot(user);
        // 장소 반경 밖이어도 완료 오류를 먼저 반환한다
        for (double latitude : new double[]{PLACE_LATITUDE, PLACE_LATITUDE + 0.001}) {
            error(start(user, mission.getMissionId(), latitude, PLACE_LONGITUDE), 409,
                    "COOPERATIVE_MISSION_ALREADY_COMPLETED", "이미 완료한 협동 미션에는 다시 참여할 수 없습니다.");
        }
        clear();
        assertThat(snapshot(old.getId())).isEqualTo(before);
        assertThat(rewardSnapshot(user)).isEqualTo(rewardsBefore);
        assertThat(teamCount(mission.getMissionId())).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PENDING", "ACCEPTED"})
    void 타인팀과_다른미션_참가는_현재미션_생성을_막지_않는다(ParticipantStatus status) throws Exception {
        var user = user();
        var other = user();
        var mission = mission();
        var anotherMission = mission();
        var otherTeam = team(other, mission, ParticipantStatus.ACCEPTED, ParticipantRole.HOST, false);
        var anotherTeam = team(user, anotherMission, status, ParticipantRole.MEMBER, false);
        clear();
        var beforeOther = snapshot(otherTeam.getId());
        var beforeAnother = snapshot(anotherTeam.getId());
        start(user, mission.getMissionId()).andExpect(status().isCreated());
        clear();
        assertThat(snapshot(otherTeam.getId())).isEqualTo(beforeOther);
        assertThat(snapshot(anotherTeam.getId())).isEqualTo(beforeAnother);
        assertThat(teamCount(mission.getMissionId())).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from cooperative_mission_participant where cooperative_mission_progress_id=?",
                Long.class, otherTeam.getId())).isEqualTo(1);
    }

    @Test
    void 비정수_경로는_공통400이며_변경하지_않는다() throws Exception {
        var user = user();
        var mission = mission();
        var old = team(user, mission, ParticipantStatus.PENDING, ParticipantRole.MEMBER, false);
        clear();
        var before = snapshot(old.getId());
        error(start(user, "abc"), 400, "INVALID_REQUEST", "요청값이 올바르지 않습니다.");
        assertThat(snapshot(old.getId())).isEqualTo(before);
    }

    @Test
    void 미인증과_없는사용자_토큰은_401이며_생성하지_않는다() throws Exception {
        var mission = mission();
        clear();
        long before = count("cooperative_mission_progress");
        error(mvc.perform(post(URL, mission.getMissionId())), 401, "UNAUTHORIZED", "인증이 필요합니다.");
        error(start(activeUser(Long.MAX_VALUE), mission.getMissionId()), 401, "UNAUTHORIZED", "인증이 필요합니다.");
        assertThat(count("cooperative_mission_progress")).isEqualTo(before);
    }

    @Test
    void 없는미션과_다른유형_ID는_같은404다() throws Exception {
        var user = user();
        var wrongType = commonMission(MissionTypeCode.CULTURE);
        clear();
        long before = count("cooperative_mission_progress");
        for (long id : List.of(Long.MAX_VALUE, wrongType.getId())) {
            error(start(user, id), 404, "COOPERATIVE_MISSION_NOT_FOUND", "협동 미션을 찾을 수 없습니다.");
        }
        assertThat(count("cooperative_mission_progress")).isEqualTo(before);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void 비활성은_신규와_이어하기_모두404이며_기록을_유지한다(boolean resume) throws Exception {
        var user = user();
        var mission = mission();
        var old = resume ? team(user, mission, ParticipantStatus.PENDING, ParticipantRole.MEMBER, false) : null;
        mission.changeStatus(MissionActivationStatus.INACTIVE);
        clear();
        var before = old == null ? List.of() : snapshot(old.getId());
        long rows = teamCount(mission.getMissionId());
        error(start(user, mission.getMissionId()), 404, "COOPERATIVE_MISSION_INACTIVE", "비활성화된 협동 미션입니다.");
        clear();
        assertThat(teamCount(mission.getMissionId())).isEqualTo(rows);
        if (old != null) assertThat(snapshot(old.getId())).isEqualTo(before);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void 장소반경밖은_신규와_이어하기_모두403이며_기록을_유지한다(boolean resume) throws Exception {
        var user = user();
        var mission = mission();
        var old = resume ? team(user, mission, ParticipantStatus.ACCEPTED, ParticipantRole.HOST, false) : null;
        clear();
        var before = old == null ? List.of() : snapshot(old.getId());
        long rows = teamCount(mission.getMissionId());
        // 장소(반경 100m)에서 북쪽으로 약 111m 떨어진 위치
        error(start(user, mission.getMissionId(), PLACE_LATITUDE + 0.001, PLACE_LONGITUDE), 403,
                "COOPERATIVE_LOCATION_NOT_VISITED", "장소에 방문해야 협동 미션을 시작할 수 있습니다.");
        clear();
        assertThat(teamCount(mission.getMissionId())).isEqualTo(rows);
        if (old != null) assertThat(snapshot(old.getId())).isEqualTo(before);
        assertThat(visitedRows(user.getId(), mission.getLocation().getId())).isZero();
    }

    @Test
    void 시작하면_미션장소_방문기록을_한번만_만든다() throws Exception {
        var user = user();
        var mission = mission();
        clear();
        start(user, mission.getMissionId()).andExpect(status().isCreated());
        start(user, mission.getMissionId()).andExpect(status().isOk());
        clear();
        assertThat(visitedRows(user.getId(), mission.getLocation().getId())).isOne();
    }

    /** 사용자·장소 조합의 방문 기록 행 수를 센다. */
    private long visitedRows(Long userId, Long locationId) {
        return jdbc.queryForObject("select count(*) from visited_location where user_id=? and location_id=?",
                Long.class, userId, locationId);
    }

    @Test
    void 장소가_없는_미션은_404이고_팀을_만들지_않는다() throws Exception {
        var user = user();
        var mission = CooperativeMission.builder().mission(commonMission(MissionTypeCode.COOPERATIVE))
                .status(MissionActivationStatus.ACTIVE).point(100).build();
        em.persist(mission);
        clear();
        error(start(user, mission.getMissionId()), 404, "COOPERATIVE_MISSION_INACTIVE", "비활성화된 협동 미션입니다.");
        assertThat(teamCount(mission.getMissionId())).isZero();
    }

    @Test
    void Swagger는_인증필요_POST와_ID_팀토큰_응답만_노출한다() throws Exception {
        String json = mvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        Map<String, Object> operation = JsonPath.read(json, "$['paths']['" + URL + "']['post']");
        assertThat(operation).doesNotContainKey("requestBody");
        List<Map<String, Object>> security = JsonPath.read(json, "$.security");
        assertThat(security).anySatisfy(requirement -> assertThat(requirement).containsKey("bearerAuth"));
        Map<String, Object> properties = JsonPath.read(json, "$.components.schemas.StartCooperativeMissionResponse.properties");
        assertThat(properties).containsOnlyKeys("cooperativeMissionProgressId", "teamToken");
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void 참가자_저장후_실패하면_전체롤백하고_재요청으로_잠금해제를_확인한다() throws Exception {
        var data = transactions.execute(tx -> {
            var user = user();
            var mission = mission();
            // 완료된 팀이지만 수락되지 않은 기록이라 완료로 보지 않으므로 새 팀 생성 경로를 탄다
            var old = team(user, mission, ParticipantStatus.PENDING, ParticipantRole.MEMBER, true);
            roleProgress(old);
            var reward = MissionRewardStatus.builder().user(user).mission(mission.getMission()).build();
            reward.grantPointReward();
            em.persist(reward);
            em.flush();
            return new Committed(user, mission.getMissionId(), old.getId());
        });
        var before = snapshot(data.progressId());
        var rewardsBefore = rewardSnapshot(data.user());
        doAnswer(invocation -> {
            invocation.callRealMethod();
            em.flush();
            throw new IllegalStateException("테스트 참가자 저장 후 실패");
        }).when(participants).save(any(CooperativeMissionParticipant.class));
        try {
            error(start(data.user(), data.missionId()), 500, "INTERNAL_SERVER_ERROR", "서버 내부 오류가 발생했습니다.");
            assertThat(teamCount(data.missionId())).isEqualTo(1);
            assertThat(snapshot(data.progressId())).isEqualTo(before);
            assertThat(rewardSnapshot(data.user())).isEqualTo(rewardsBefore);
            assertThat(jdbc.queryForObject("select count(*) from cooperative_mission_participant where user_id=?", Long.class,
                    data.user().getId())).isEqualTo(1);
        } finally {
            reset(participants);
        }
        start(data.user(), data.missionId()).andExpect(status().isCreated());
        assertThat(teamCount(data.missionId())).isEqualTo(2);
        assertThat(snapshot(data.progressId())).isEqualTo(before);
        assertThat(rewardSnapshot(data.user())).isEqualTo(rewardsBefore);
    }

    /** 오류 응답이 명세의 상태·코드·메시지와 일치하는지 확인한다. */
    private void error(org.springframework.test.web.servlet.ResultActions result, int code, String error, String message) throws Exception {
        result.andExpect(status().is(code)).andExpect(jsonPath("$.code").value(error))
                .andExpect(jsonPath("$.message").value(message));
        assertThat(body(result)).containsOnlyKeys("code", "message");
    }

    /** 실제 롤백을 확인할 커밋된 준비 데이터의 식별자이다. */
    private record Committed(User user, Long missionId, Long progressId) { }
}
