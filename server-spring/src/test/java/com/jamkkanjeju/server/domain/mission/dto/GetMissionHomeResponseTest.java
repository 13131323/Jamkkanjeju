package com.jamkkanjeju.server.domain.mission.dto;

import static com.jamkkanjeju.server.domain.mission.support.MissionFixtures.*;
import static org.assertj.core.api.Assertions.assertThat;

import com.jamkkanjeju.server.domain.mission.dto.GetMissionHomeResponse.Reward;
import com.jamkkanjeju.server.domain.mission.entity.MissionRewardStatus;
import com.jamkkanjeju.server.domain.mission.entity.MissionTypeCode;
import org.junit.jupiter.api.Test;

/** 미션 홈 응답의 공개 정보 변환과 보상·수령 여부·완료 여부 구성을 검증한다. */
class GetMissionHomeResponseTest {

    @Test
    void 공통_미션과_완료여부와_보상을_응답으로_변환한다() {
        var mission = mission(MissionTypeCode.CULTURE);
        var status = MissionRewardStatus.builder().mission(mission)
                .user(com.jamkkanjeju.server.domain.auth.support.AuthFixtures.activeUser(15L)).build();
        status.grantPointReward();
        var response = GetMissionHomeResponse.of(mission, mission.getMissionType().getSteps(), true,
                Reward.of(character(), 100, coupon(true), status));

        assertThat(response.id()).isEqualTo(31L);
        assertThat(response.missionType()).isEqualTo("CULTURE");
        assertThat(response.missionTitle()).isEqualTo("미션 제목");
        assertThat(response.description()).isEqualTo("미션 설명");
        assertThat(response.isCompleted()).isTrue();
        assertThat(response.steps()).extracting(GetMissionHomeResponse.Step::step).containsExactly(2, 1);
        assertThat(response.steps().get(0).stepTitle()).isEqualTo("두 번째");
        assertThat(response.steps().get(0).description()).isEqualTo("설명2");
        assertThat(response.reward().arCharacter())
                .isEqualTo(new GetMissionHomeResponse.RewardArCharacter(9L, "돌담이", "https://example.com/character.png", false));
        assertThat(response.reward().point()).isEqualTo(new GetMissionHomeResponse.RewardPoint(100, true));
        assertThat(response.reward().coupon())
                .isEqualTo(new GetMissionHomeResponse.RewardCoupon("쿠폰 사용처", 3000, false));
    }

    @Test
    void 미설정_보상만_null이고_지급상태가_없으면_모두_미수령이다() {
        var empty = Reward.of(null, null, null, null);
        assertThat(empty).isNotNull();
        assertThat(empty.arCharacter()).isNull();
        assertThat(empty.point()).isNull();
        assertThat(empty.coupon()).isNull();
        var reward = Reward.of(null, 0, coupon(false), null);
        assertThat(reward.point()).isEqualTo(new GetMissionHomeResponse.RewardPoint(0, false));
        assertThat(reward.coupon()).isEqualTo(new GetMissionHomeResponse.RewardCoupon(null, 3000, false));
    }
}
