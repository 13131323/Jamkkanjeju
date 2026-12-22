package com.jamkkanjeju.server.domain.mission.dto;

import com.jamkkanjeju.server.domain.home.entity.Coupon;
import com.jamkkanjeju.server.domain.mission.entity.Mission;
import com.jamkkanjeju.server.domain.mission.entity.MissionRewardStatus;
import com.jamkkanjeju.server.domain.mission.entity.MissionStep;
import com.jamkkanjeju.server.domain.mission.entity.MissionType;
import com.jamkkanjeju.server.domain.treasurehunt.entity.ArCharacter;
import java.util.List;

/** 미션 홈 조회 응답. 미션 공통 정보와 현재 사용자의 완료 여부, 미션 보상과 항목별 수령 여부, 진행 단계 안내를 담는다. */
public record GetMissionHomeResponse(
        Long id,
        String missionType,
        String missionTitle,
        String description,
        boolean isCompleted,
        Reward reward,
        List<Step> steps
) {

    /** 공통 미션과 단계 번호 오름차순으로 정렬된 안내 목록, 완료 여부와 보상으로 응답을 만든다. */
    public static GetMissionHomeResponse of(Mission mission, List<MissionStep> sortedSteps,
                                            boolean isCompleted, Reward reward) {
        MissionType type = mission.getMissionType();
        return new GetMissionHomeResponse(
                mission.getId(),
                type.getType().name(),
                type.getTitle(),
                type.getDescription(),
                isCompleted,
                reward,
                sortedSteps.stream().map(Step::from).toList()
        );
    }

    /** 미션에 설정된 보상과 항목별 수령 여부. 설정되지 않은 항목만 null이며 객체는 항상 유지한다. */
    public record Reward(
            RewardArCharacter arCharacter,
            RewardPoint point,
            RewardCoupon coupon
    ) {

        /** 설정된 보상마다 현재 사용자의 지급 상태로 수령 여부를 구성한다. 지급 상태 기록이 없으면 모두 미수령이다. */
        public static Reward of(ArCharacter arCharacter, Integer point, Coupon coupon, MissionRewardStatus status) {
            return new Reward(
                    arCharacter == null ? null : RewardArCharacter.of(arCharacter,
                            status != null && status.isArCharacterRewardGranted()),
                    point == null ? null : RewardPoint.of(point, status != null && status.isPointRewardGranted()),
                    coupon == null ? null : RewardCoupon.of(coupon, status != null && status.isCouponRewardGranted())
            );
        }
    }

    /** AR 캐릭터 보상과 해당 미션에서의 수령 여부이다. */
    public record RewardArCharacter(Long id, String name, String imageUrl, boolean isReceived) {

        /** 캐릭터의 ID·이름·이미지 URL과 수령 여부를 구성한다. */
        public static RewardArCharacter of(ArCharacter arCharacter, boolean isReceived) {
            return new RewardArCharacter(arCharacter.getId(), arCharacter.getName(), arCharacter.getImgUrl(), isReceived);
        }
    }

    /** 포인트 보상량과 해당 미션에서의 수령 여부이다. */
    public record RewardPoint(int amount, boolean isReceived) {

        /** 설정된 포인트와 수령 여부를 구성한다. */
        public static RewardPoint of(int amount, boolean isReceived) {
            return new RewardPoint(amount, isReceived);
        }
    }

    /** 쿠폰 사용처·금액과 해당 미션에서의 수령 여부이다. */
    public record RewardCoupon(String couponLocation, int couponPrice, boolean isReceived) {

        /** 연결된 장소가 없어도 쿠폰은 유지하고 사용처만 null로 구성한다. */
        public static RewardCoupon of(Coupon coupon, boolean isReceived) {
            return new RewardCoupon(coupon.getLocation() != null ? coupon.getLocation().getTitle() : null,
                    coupon.getCouponPrice(), isReceived);
        }
    }

    /** 미션 진행 방법을 안내하는 단계이다. */
    public record Step(
            int step,
            String stepTitle,
            String description
    ) {

        /** 저장된 안내 단계를 API의 필드 이름에 맞춰 변환한다. */
        public static Step from(MissionStep step) {
            return new Step(
                    step.step(),
                    step.stepTitle(),
                    step.description()
            );
        }
    }
}
