package com.jamkkanjeju.server.domain.mission.service;

import com.jamkkanjeju.server.common.exception.BusinessException;
import com.jamkkanjeju.server.common.exception.CommonErrorCode;
import com.jamkkanjeju.server.domain.auth.repository.UserRepository;
import com.jamkkanjeju.server.domain.cooperativemission.entity.CooperativeMission;
import com.jamkkanjeju.server.domain.cooperativemission.repository.CooperativeMissionRepository;
import com.jamkkanjeju.server.domain.culturemission.entity.CultureMission;
import com.jamkkanjeju.server.domain.culturemission.repository.CultureMissionRepository;
import com.jamkkanjeju.server.domain.home.entity.Coupon;
import com.jamkkanjeju.server.domain.mission.dto.GetMissionHomeResponse;
import com.jamkkanjeju.server.domain.mission.dto.GetMissionHomeResponse.Reward;
import com.jamkkanjeju.server.domain.mission.entity.Mission;
import com.jamkkanjeju.server.domain.mission.entity.MissionActivationStatus;
import com.jamkkanjeju.server.domain.mission.entity.MissionRewardStatus;
import com.jamkkanjeju.server.domain.mission.entity.MissionRewardStatusId;
import com.jamkkanjeju.server.domain.mission.entity.MissionStep;
import com.jamkkanjeju.server.domain.mission.exception.MissionErrorCode;
import com.jamkkanjeju.server.domain.mission.repository.MissionRepository;
import com.jamkkanjeju.server.domain.mission.repository.MissionRewardStatusRepository;
import com.jamkkanjeju.server.domain.treasurehunt.entity.ArCharacter;
import com.jamkkanjeju.server.domain.treasurehunt.entity.TreasureMission;
import com.jamkkanjeju.server.domain.treasurehunt.repository.TreasureMissionRepository;
import com.jamkkanjeju.server.domain.treasurehunt.repository.TreasureMissionProgressRepository;
import com.jamkkanjeju.server.domain.culturemission.repository.CultureMissionProgressRepository;
import com.jamkkanjeju.server.domain.cooperativemission.repository.CooperativeMissionParticipantRepository;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 미션의 공통 정보와 현재 사용자의 완료 여부, 미션 보상과 항목별 수령 여부를 조회한다. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MissionService {

    private final UserRepository userRepository;
    private final MissionRepository missionRepository;
    private final CultureMissionRepository cultureMissionRepository;
    private final CooperativeMissionRepository cooperativeMissionRepository;
    private final TreasureMissionRepository treasureMissionRepository;
    private final MissionRewardStatusRepository missionRewardStatusRepository;
    private final CultureMissionProgressRepository cultureMissionProgressRepository;
    private final TreasureMissionProgressRepository treasureMissionProgressRepository;
    private final CooperativeMissionParticipantRepository cooperativeMissionParticipantRepository;
    private final MissionCompletionChecker missionCompletionChecker;

    /** 사용자·미션·활성 상태를 확인한 뒤 저장 상태를 변경하지 않고 미션 홈을 구성한다. */
    public GetMissionHomeResponse getMissionHome(Long userId, Long missionId) {
        // 1. 현재 사용자 확인
        userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(CommonErrorCode.UNAUTHORIZED));

        // 2. 미션 식별 및 활성 상태 확인
        Mission mission = missionRepository.findById(missionId)
                .orElseThrow(() -> new BusinessException(MissionErrorCode.MISSION_NOT_FOUND));
        RewardSettings settings = findRewardSettings(mission);
        if (settings.status() == MissionActivationStatus.INACTIVE) {
            throw new BusinessException(MissionErrorCode.MISSION_INACTIVE);
        }

        // 3. 미션 공통 정보 구성
        List<MissionStep> steps = mission.getMissionType().getSteps().stream()
                .sorted(Comparator.comparingInt(MissionStep::step))
                .toList();

        // 4. 보상 설정 및 사용자별 지급 상태 확인 (기록이 없어도 새로 만들지 않는다)
        MissionRewardStatus rewardStatus = missionRewardStatusRepository
                .findById(new MissionRewardStatusId(missionId, userId))
                .orElse(null);

        // 5. 설정된 보상마다 수령 여부를 구성한다 (설정되지 않은 항목만 null이다)
        Reward reward = Reward.of(settings.arCharacter(), settings.point(), settings.coupon(), rewardStatus);

        // 6. 현재 사용자의 미션 완료 여부 (중단으로 끝낸 미션과 보상 0개로 끝난 협동 미션도 완료다)
        return GetMissionHomeResponse.of(mission, steps, isCompleted(userId, mission), reward);
    }

    /** 미션 유형별 진행 기록으로 완료 여부를 판정한다. 판정 기준은 공통 MissionCompletionChecker를 따른다. */
    private boolean isCompleted(Long userId, Mission mission) {
        Long missionId = mission.getId();
        return switch (mission.getMissionType().getType()) {
            case CULTURE -> cultureMissionProgressRepository.findByUserIdAndCultureMissionMissionId(userId, missionId)
                    .filter(missionCompletionChecker::isCompleted)
                    .isPresent();
            case TREASURE -> treasureMissionProgressRepository.findByUserIdAndTreasureMissionMissionId(userId, missionId)
                    .filter(missionCompletionChecker::isCompleted)
                    .isPresent();
            case COOPERATIVE -> cooperativeMissionParticipantRepository.findAllByUserIdAndMissionId(userId, missionId).stream()
                    .anyMatch(missionCompletionChecker::isCompleted);
        };
    }

    /** 공통 미션의 유형에 해당하는 상세 한 건에서 활성 상태와 보상 설정을 가져온다. */
    private RewardSettings findRewardSettings(Mission mission) {
        Long missionId = mission.getId();
        return switch (mission.getMissionType().getType()) {
            case CULTURE -> {
                CultureMission detail = cultureMissionRepository.findByMissionId(missionId)
                        .orElseThrow(() -> new BusinessException(MissionErrorCode.MISSION_NOT_FOUND));
                yield new RewardSettings(
                        detail.getStatus(), detail.getArCharacter(), detail.getPoint(), detail.getCoupon());
            }
            case COOPERATIVE -> {
                CooperativeMission detail = cooperativeMissionRepository.findByMissionId(missionId)
                        .orElseThrow(() -> new BusinessException(MissionErrorCode.MISSION_NOT_FOUND));
                yield new RewardSettings(
                        detail.getStatus(), detail.getArCharacter(), detail.getPoint(), detail.getCoupon());
            }
            case TREASURE -> {
                TreasureMission detail = treasureMissionRepository.findByMissionId(missionId)
                        .orElseThrow(() -> new BusinessException(MissionErrorCode.MISSION_NOT_FOUND));
                yield new RewardSettings(
                        detail.getStatus(), detail.getArCharacter(), detail.getPoint(), detail.getCoupon());
            }
        };
    }

    /** 유형별 상세에서 가져온 활성 상태와 보상 설정을 동일한 형태로 전달한다. */
    private record RewardSettings(
            MissionActivationStatus status, ArCharacter arCharacter, Integer point, Coupon coupon) {
    }
}
