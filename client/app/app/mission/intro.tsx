import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Image } from 'react-native';
import { MissionIntroLayout } from '@/components/Mission/MissionIntroLayout/MissionIntroLayout';
import { TreasureMapPrefetch } from '@/components/Treasure/TreasureMapPrefetch/TreasureMapPrefetch';
import { MISSION_INTRO_CONFIG, resolveMissionType } from '@/constants/mission';
import { MISSION_TYPE_INPUT, resolveMissionId, splitMissionTitle, toMissionRewards, toMissionSteps } from '@/constants/missionHome';
import { useEnterCoopRoom } from '@/hooks/useEnterCoopRoom';
import { useMissionLocationPermission } from '@/hooks/useMissionLocationPermission';
import { useGetMissionHomeApiV1MissionsMissionTypeMissionIdGet } from '@/services/api/mission/mission';
import { navigate } from '@/utils/navigate';

/**
 * 번들 보상 배지 이미지.
 *
 * 포인트·쿠폰은 종류가 하나뿐이라 그대로 쓴다. AR 캐릭터는 종류가 늘어나 서버가 준 imageUrl을
 * 쓰지만, 그 URL이 실패했을 때 그릴 그림이 필요하다 — 서버 연결 전 디자인이 쓰던 돌담이 에셋을
 * 폴백으로 넘긴다(교체 시점은 MissionIntroLayout의 RewardImage).
 */
const REWARD_IMAGES = {
  arCharacter: require('@assets/images/reward-dolmeong.png'),
  point: require('@assets/images/reward-point.png'),
  coupon: require('@assets/images/reward-coupon.png'),
};

export default function MissionIntroScreen() {
  const { mission, missionId: rawMissionId } = useLocalSearchParams<{ mission?: string; missionId?: string }>();
  const missionType = resolveMissionType(mission);
  const config = MISSION_INTRO_CONFIG[missionType];
  const missionId = resolveMissionId(rawMissionId, missionType);

  // missionId는 web Home이 브릿지 NAVIGATE로 보낸다. 앱 안에서 되돌아온 경로처럼
  // 파라미터가 없으면 폴백 id를 쓴다(constants/missionHome.ts).
  const { data: missionHome, isPending: isMissionHomePending } = useGetMissionHomeApiV1MissionsMissionTypeMissionIdGet(MISSION_TYPE_INPUT[missionType], missionId);

  // 서버는 문구·단계·보상(수령 여부 포함)·완료 여부를 준다. 색·장식·CTA는 디자인 값이라 config가 계속 들고 있다.
  const missionTitle = missionHome ? splitMissionTitle(missionHome.missionTitle) : null;

  // rewards만 따로 메모이즈한다 — memo 없이 매 렌더 새로 만들면 AR 캐릭터 배지의
  // `{ uri }` 소스 객체도 매번 새 참조가 되어, URL이 그대로여도 Image가 새 소스로 보고
  // 다시 그리며 깜빡인다(위치 권한 effect 등 이미지와 무관한 상태 변화로도 리렌더가 잦다).
  // missionHome은 react-query structural sharing으로 데이터가 안 바뀌면 참조도 유지된다.
  const rewards = useMemo(() => (missionHome ? toMissionRewards(missionHome.reward, REWARD_IMAGES) : []), [missionHome]);

  const serverContent = missionHome
    ? {
        titleLeading: missionTitle?.leading ?? config.titleLeading,
        titleTrailing: missionTitle?.trailing ?? config.titleTrailing,
        subtitle: missionHome.description,
        steps: toMissionSteps(missionHome.steps),
        rewards,
      }
    : null;

  // AR 캐릭터 그림을 받는 즉시 프리페치해 둔다. RewardImage가 실제로 그릴 때는 이미
  // 네이티브 캐시에 있어 공백 없이 바로 뜬다 — 위 memo가 소스 참조를, 이 prefetch가
  // 네트워크 왕복을 각각 없애야 깜빡임이 둘 다 사라진다.
  const arCharacterImageUrl = missionHome?.reward?.arCharacter?.imageUrl;
  useEffect(() => {
    if (arCharacterImageUrl) void Image.prefetch(arCharacterImageUrl);
  }, [arCharacterImageUrl]);

  // 방 열기와 단계별 라우팅은 이어하기와 공유한다(hooks/useEnterCoopRoom.ts)
  const enterCoopRoom = useEnterCoopRoom();

  const isTreasure = missionType === 'treasure';
  // 완료한 미션은 다시 시작할 수 없다. 미션 홈은 그대로 보여주되 CTA를 "미션 완료"로 비활성화한다.
  const isCompleted = missionHome?.isCompleted ?? false;
  const ensureLocationGranted = useMissionLocationPermission(true);

  // 미션 종류와 무관하게 위치 권한을 먼저 받고, 허용된 경우에만 다음 화면으로 넘긴다.
  const handleCtaPress = () => {
    if (isCompleted) return;
    void (async () => {
      if (!(await ensureLocationGranted())) return;

      if (isTreasure) {
        // 보물찾기도 진행도를 만들 때 미션 id가 필요하다(POST .../{treasureMissionId}/progress)
        navigate.push({ pathname: '/mission/treasure', params: { missionId: String(missionId) } });
        return;
      }
      if (missionType === 'coop') {
        await enterCoopRoom(missionId, 'push');
        return;
      }
      // 문화 미션은 진행도를 만들 때 CULTURE_MISSION.id가 필요하다
      navigate.push({ pathname: '/mission/culture', params: { missionId: String(missionId) } });
    })();
  };

  return (
    <>
      <MissionIntroLayout
        {...config}
        {...serverContent}
        loading={isMissionHomePending}
        completed={isCompleted}
        onCtaPress={handleCtaPress}
        // intro의 뒤로가기는 항상 홈이다. 미션을 아직 시작하지 않았으므로 확인 모달도 띄우지 않는다.
        // web Home에서 브릿지로 바로 진입하면 돌아갈 스택이 없기도 하다.
        onBack={() => navigate.dismissTo('/home')}
      />
      {/* 지도 페이지를 미리 받아 둬서 "미션 시작하기" 이후 흰 화면 시간을 줄인다(prompt §9) */}
      {isTreasure && <TreasureMapPrefetch />}
    </>
  );
}
