import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import type { GeneratedApi } from '@packages/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button/Button';
import { FullBleed } from '@/components/FullBleed/FullBleed';
import { MissionCancelModal } from '@/components/Mission/MissionCancelModal/MissionCancelModal';
import { NavigationHeader } from '@/components/NavigationHeader/NavigationHeader';
import { QuizIllustrationCard } from '@/components/Quiz/QuizIllustrationCard/QuizIllustrationCard';
import { QuizOption, QuizOptionState } from '@/components/Quiz/QuizOption/QuizOption';
import { QuizProgressBar } from '@/components/Quiz/QuizProgressBar/QuizProgressBar';
import { QuizSkeleton } from '@/components/Quiz/QuizSkeleton/QuizSkeleton';
import { QuizResultModal, QuizResultVariant } from '@/components/Quiz/QuizResultModal/QuizResultModal';
import { isCorrectAnswer } from '@/constants/cultureQuiz';
import { MISSION_TYPE_INPUT, resolveMissionId } from '@/constants/missionHome';
import { useMissionCancelGuard } from '@/hooks/useMissionCancelGuard';
import { applyAdminPosition } from '@/store/adminLocation';
import { useMissionCompleteStore } from '@/store/missionComplete';
import {
  useSaveCultureMissionProgressApiV1CultureMissionsCultureMissionProgressIdProgressPatch,
  useStartCultureMissionApiV1CultureMissionsCultureMissionIdProgressPost,
  useStopCultureMissionProgressApiV1CultureMissionsCultureMissionProgressIdProgressStopPatch,
} from '@/services/api/culture-mission/culture-mission';
import { useGetMissionHomeApiV1MissionsMissionTypeMissionIdGet } from '@/services/api/mission/mission';
import { navigate } from '@/utils/navigate';
import { CTA_BOTTOM_GAP, ctaBottomPadding } from '@/styles/safeArea';

/** 실제 위치를 읽고 관리자 좌표 변환을 적용한다. 측위 실패 시 요청을 보내지 않는다. */
async function readCoordinates(): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return null;
    // 캐시가 있으면 그대로 쓴다 — GPS 측위는 실외에서도 몇 초가 걸린다
    const last = await Location.getLastKnownPositionAsync();
    if (last) return applyAdminPosition({ latitude: last.coords.latitude, longitude: last.coords.longitude });

    // 캐시가 없을 때만 실제로 측위한다. 거리 표시는 수십 m 오차로 뒤집히지 않으므로 Balanced면 충분하다
    const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return applyAdminPosition({ latitude: current.coords.latitude, longitude: current.coords.longitude });
  } catch {
    // 권한 거부·측위 실패. 호출부가 좌표 없는 상태를 처리한다
    return null;
  }
}

export default function CultureMissionScreen() {
  const insets = useSafeAreaInsets();
  const { missionId: rawMissionId } = useLocalSearchParams<{ missionId?: string }>();
  const submitting = useRef(false);
  const cancelGuard = useMissionCancelGuard({ onHardwareBack: () => submitting.current });
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const cultureMissionId = resolveMissionId(rawMissionId, 'culture');
  // 완료 화면은 보상·다음 장소를 조회할 API가 없다. 미션을 끝내는 응답을 그대로 넘겨준다
  const saveCompleteResult = useMissionCompleteStore((state) => state.save);

  /**
   * 사용자가 실제로 넘긴 문제 위치. 아직 한 문제도 넘기지 않았으면 `null`이고,
   * 그 동안은 서버가 준 이어하기 위치가 곧 현재 위치다(아래 `currentIndex`).
   */
  const [visitedIndex, setVisitedIndex] = useState<number | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [graded, setGraded] = useState<GeneratedApi.CultureMissionProgressSaveResponse | null>(null);
  const [modal, setModal] = useState<QuizResultVariant | null>(null);
  /**
   * 좌표를 못 얻어 저장을 보내지 못한 상태.
   *
   * 진행도 API가 위경도를 필수로 받으므로 측위가 실패하면 요청 자체를 만들 수 없다.
   * 지어낸 좌표로 채우지 않는 대신(readCoordinates 주석) 사용자에게 알리고,
   * "다음"을 다시 누르면 측위부터 재시도가 된다.
   */
  const [hasLocationFailed, setHasLocationFailed] = useState(false);

  // 진입 시 1회만 진행도를 만든다(이미 진행 중이면 서버가 기존 것을 돌려준다).
  const { mutate: startMission, data: started, isPending: isStarting, isError: hasStartFailed } = useStartCultureMissionApiV1CultureMissionsCultureMissionIdProgressPost();
  const saveProgress = useSaveCultureMissionProgressApiV1CultureMissionsCultureMissionProgressIdProgressPatch();
  const stopProgress = useStopCultureMissionProgressApiV1CultureMissionsCultureMissionProgressIdProgressStopPatch();

  // 헤더 제목은 서버의 missionTitle이다. 인트로(app/mission/intro.tsx)가 같은 키로 이미 조회해 둬서
  // 정상 진입에서는 react-query 캐시가 그대로 맞고 추가 요청이 나가지 않는다.
  const { data: missionHome } = useGetMissionHomeApiV1MissionsMissionTypeMissionIdGet(MISSION_TYPE_INPUT.culture, cultureMissionId);

  const requested = useRef(false);
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    startMission({ cultureMissionId });
  }, [cultureMissionId, startMission]);

  const quizzes = started ? [...started.quizDetails].sort((a, b) => a.quizIndex - b.quizIndex) : [];

  /**
   * 지금 그릴 문제의 위치. 이어하기 위치는 **파생 값**이다(constants/cultureQuiz.ts).
   *
   * 예전에는 응답이 온 뒤 effect가 `setCurrentIndex`로 옮겼는데, 그러면 응답이 도착한 프레임에
   * 1번 문제가 먼저 그려지고 다음 프레임에 이어할 문제로 바뀌었다 — 홈의 "진행중인 미션"으로
   * 들어온 사용자에게 이미 푼 문제가 한 번 스쳐 지나갔다(사용자 지시: 바로 해당 단계로 가야 한다).
   *
   * `started`는 진입 시 한 번만 보내는 요청의 응답이라 이후 바뀌지 않는다. 그래서 사용자가
   * 한 문제라도 넘기면(`visitedIndex`) 그 값이 계속 이긴다.
   */
  const currentIndex = visitedIndex ?? quizzes.findIndex((quiz) => quiz.quizIndex === started?.currentQuizNumber);

  const currentQuestion = quizzes[currentIndex];
  const total = quizzes.length;

  /**
   * 시작 응답을 기다리는 중인지.
   *
   * 요청은 아래 effect에서 나가므로 **첫 렌더에서는 아직 `isPending`이 false다.** 그 한 프레임을
   * 로딩으로 덮지 않으면 문제 목록이 비어 있어 "풀 수 있는 문제가 없어요"가 스쳐 지나간다.
   */
  const isPreparing = isStarting || (!started && !hasStartFailed);

  const goToNextQuestion = () => {
    setVisitedIndex(quizzes.findIndex((quiz) => quiz.quizIndex === graded?.currentQuizNumber));
    setGraded(null);
    setTypedAnswer('');
    setSelectedOption(null);
  };

  /** 답변 문자열을 전송하고 서버 채점 결과를 표시한다. */
  const submitQuiz = async () => {
    if (!started || !currentQuestion || graded || submitting.current) return;
    if (selectedOption === null && !typedAnswer.trim()) return;
    submitting.current = true;
    setBusy(true);
    try {
      const coords = await readCoordinates();
      // 좌표가 없으면 요청을 만들 수 없다. 안내만 띄우고 답은 화면에 그대로 둔다 —
      // 사용자가 위치를 켜고 "다음"을 다시 누르는 것이 곧 재시도다.
      if (!coords) {
        setHasLocationFailed(true);
        return;
      }
      setHasLocationFailed(false);

      const result = await saveProgress.mutateAsync({
        cultureMissionProgressId: started.cultureMissionProgressId,
        data: { quizIndex: currentQuestion.quizIndex, answer: selectedOption === null ? typedAnswer : currentQuestion.options![selectedOption] },
        params: coords,
      });

      setGraded(result);
      // 채점 결과는 정답·오답 모달로 알린다. 모달의 버튼이 다음 문제(또는 완료 화면)로 넘긴다
      setModal(result.isCorrect ? 'success' : 'fail');
      void queryClient.invalidateQueries();
    } catch {
      Alert.alert('답변을 저장하지 못했어요', '네트워크와 위치 권한을 확인한 뒤 다시 시도해주세요.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const advance = () => {
    if (!graded) return;
    const result = graded;
    switch (result.missionProgressStatus) {
      case 'COMPLETED':
        // 완료 응답에서만 nextLocation/reward가 채워져 온다(진행 중에는 둘 다 null)
        // 문화 미션은 장소에 묶이지 않아 완료 장소 id가 없다(방명록은 좌표만으로 열린다)
        saveCompleteResult('culture', { reward: result.reward ?? null, nextLocation: result.nextLocation ?? null, completedLocationId: null });
        navigate.replace({ pathname: '/mission/complete', params: { mission: 'culture' } });
        return;
      default:
        goToNextQuestion();
        return;
    }
  };

  /** 중단 성공 응답의 보상과 다음 장소를 완료 화면으로 전달한다. 실패하면 현재 화면을 유지한다. */
  const finishByStopping = async () => {
    if (submitting.current || !started) return;
    if (graded?.missionProgressStatus === 'COMPLETED') {
      advance();
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const coords = await readCoordinates();
      if (!coords) {
        setHasLocationFailed(true);
        cancelGuard.dismiss();
        return;
      }
      const stopped = await stopProgress.mutateAsync({ cultureMissionProgressId: started.cultureMissionProgressId, params: coords });
      saveCompleteResult('culture', { reward: stopped.reward, nextLocation: stopped.nextLocation, completedLocationId: null });
      void queryClient.invalidateQueries();
      navigate.replace({ pathname: '/mission/complete', params: { mission: 'culture' } });
    } catch {
      cancelGuard.dismiss();
      Alert.alert('중단하지 못했어요', '네트워크를 확인한 뒤 다시 시도해주세요.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const handleNext = () => {
    if (graded) {
      advance();
      return;
    }
    void submitQuiz();
  };

  /** 힌트를 닫아도 작성한 답변을 유지한다. */
  const handleRetry = () => {
    setModal(null);
  };

  /** 채점 결과 모달을 닫고 다음 문제 또는 완료 화면으로 넘긴다. */
  const handleSuccessConfirm = () => {
    setModal(null);
    advance();
  };

  const optionState = (index: number): QuizOptionState => {
    if (!currentQuestion) return 'default';
    if (graded) {
      if (graded && isCorrectAnswer(currentQuestion.options?.[index] ?? null, graded.answer)) return 'selected';
      if (index === selectedOption) return 'wrong';
      return 'default';
    }
    return selectedOption === index ? 'selected' : 'default';
  };

  // 성공 모달에는 배지를 두지 않는다(undefined면 모달이 배지 자체를 그리지 않는다)
  const badgeText = currentQuestion?.hint ?? '등록된 힌트가 없어요.';

  // 그라디언트와 하단 버튼 바 배경이 네비게이션바 뒤까지 이어져야 해서 루트 padding을 취소한다
  return (
    <FullBleed>
      <LinearGradient colors={['#ffffff', '#f6f6f6']} style={{ flex: 1, paddingTop: insets.top }}>
        {/* 캐시가 아직 없는 첫 프레임과 인트로를 건너뛴 딥링크 진입에서는 제목이 비지 않게 디자인 문구로 받친다 */}
        <NavigationHeader
          title={missionHome?.missionTitle ?? '오늘의 제주 퀴즈'}
          onBack={() => {
            if (!submitting.current) cancelGuard.requestExit();
          }}
        />

        {/* 시작 응답을 기다리는 동안에는 **곧 나타날 화면의 모양**을 그대로 그린다(QuizSkeleton).
            예전에는 가운데 스피너 하나여서, 응답이 오는 순간 진행바·이미지·문제·보기가 한꺼번에 나타났다 */}
        {isPreparing ? (
          <QuizSkeleton ctaBottomPadding={ctaBottomPadding(insets.bottom)} />
        ) : !currentQuestion ? (
          // 기다려도 바뀌지 않는 상태(시작 실패 · 풀 수 있는 문제 없음)는 자리표시가 아니라 문구로 말한다 —
          // 기다리면 채워지는 자리에만 스켈레톤을 둔다(together-materials.tsx의 같은 구분).
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-center font-pretendard-regular text-body-md text-cool-neutral-500">
              {hasStartFailed ? '퀴즈를 불러오지 못했어요.\n잠시 후 다시 시도해주세요.' : '풀 수 있는 문제가 없어요.'}
            </Text>
            {hasStartFailed && <Button text="다시 시도" onPress={() => startMission({ cultureMissionId })} />}
          </View>
        ) : (
          <>
            {/* paddingTop 10 = 디자인상 헤더 끝(100)과 진행바(110)의 간격 */}
            <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 120 }}>
              {/* 주관식을 포함한 전체 문제 진행도를 표시한다. */}
              <QuizProgressBar current={currentIndex + 1} total={total} label={`Q${currentIndex + 1}.`} />

              {/* 서버는 카테고리 없이 문제별 이미지만 준다. 이미지가 없는 문제는 카드를 그리지 않는다 */}
              {currentQuestion.imgUrl ? (
                <View className="mt-5">
                  <QuizIllustrationCard imageUri={currentQuestion.imgUrl} />
                </View>
              ) : null}

              <View className="mt-5">
                <Text className="font-pretendard-bold text-heading-h4 text-cool-neutral-950">{currentQuestion.question}</Text>
              </View>

              <View className="mt-5 gap-2.5">
                {/* 서버 보기에는 번호가 없다. 디자인처럼 "1. 하르방" 형태로 앞에 붙인다 */}
                {currentQuestion.options?.map((option, index) => (
                  <QuizOption
                    key={`${currentQuestion.quizIndex}-${index}`}
                    label={`${index + 1}. ${option}`}
                    state={optionState(index)}
                    disabled={!!graded || busy}
                    onPress={() => setSelectedOption(index)}
                  />
                ))}
                {!currentQuestion.options?.length && (
                  <TextInput
                    accessibilityLabel="퀴즈 답변"
                    placeholder="답변을 입력해주세요"
                    value={typedAnswer}
                    onChangeText={setTypedAnswer}
                    editable={!graded && !busy}
                    className="rounded-xl border border-gray-300 bg-white p-4"
                  />
                )}
              </View>
            </ScrollView>

            {/* 디자인 CTA 영역 699~800: 위 16 + 버튼 52 + 아래 33(홈 인디케이터 영역).
                디자인의 33은 iOS 홈 인디케이터 자리라 그대로 못 쓴다 — 위아래를 같은 값으로 두고
                시스템 바는 ctaBottomPadding이 따로 비켜 준다(사용자 지시: 상단 여백과 동일하게) */}
            {/* 측위 실패 안내. 저장을 보내지 못했으므로 답은 그대로 두고 이 자리에만 상태를 띄운다 */}
            {hasLocationFailed && (
              <View className="bg-[#fcfcfd] px-4 pt-3">
                <Text className="text-center font-pretendard-regular text-body-md text-cool-neutral-500">{'현재 위치를 확인하지 못했어요.\n위치를 켠 뒤 다시 시도해주세요.'}</Text>
              </View>
            )}

            <View className="flex-row gap-3 bg-[#fcfcfd] px-4" style={{ paddingTop: CTA_BOTTOM_GAP, paddingBottom: ctaBottomPadding(insets.bottom) }}>
              <View className="flex-1">
                <Button type="outline" color="primary" text="힌트" disabled={busy || !!graded} onPress={() => setModal('hint')} />
              </View>
              <View className="flex-1">
                {/* 제출 후에는 서버 채점 결과를 확인하고 다음 단계로 이동한다. */}
                <Button color="primary" text={graded ? '다음' : '답변 제출'} disabled={(!graded && selectedOption === null && !typedAnswer.trim()) || busy} onPress={handleNext} />
              </View>
            </View>
          </>
        )}

        {/* 닫힐 때 variant가 기본값으로 되돌아가며 내용이 깜빡이지 않도록 열려 있을 때만 마운트한다 */}
        {modal === 'hint' && <QuizResultModal visible variant="hint" badgeText={badgeText ?? undefined} onConfirm={handleRetry} />}
        {/* 채점 결과 모달. 오답이면 정답을 배지로 보여 주고, 해설이 있으면 본문으로 보여 준다.
            서버는 한 문제를 한 번만 채점하고 다음 문제로 넘기므로 오답이어도 다시 풀지 않고 넘어간다 */}
        {(modal === 'success' || modal === 'fail') && graded && (
          <QuizResultModal
            visible
            variant={modal}
            badgeText={modal === 'fail' ? `정답: ${graded.answer}` : undefined}
            description={graded.explanation ?? undefined}
            confirmText={graded.missionProgressStatus === 'COMPLETED' ? '결과 보기' : '다음 문제'}
            onConfirm={handleSuccessConfirm}
          />
        )}

        <MissionCancelModal
          abandonEndsMission
          visible={cancelGuard.visible && !busy && !isStarting}
          // "잠깐 쉴게요" — 서버가 문제마다 진행도를 이미 저장해 두므로 그대로 나가면 이어서 할 수 있다
          onPause={() => {
            if (submitting.current) return;
            if (graded?.missionProgressStatus === 'COMPLETED') {
              advance();
              return;
            }
            navigate.replace({ pathname: '/mission/intro', params: { mission: 'culture', missionId: String(cultureMissionId) } });
          }}
          // "포기 할래요" — 서버는 중단도 완료로 처리해 맞힌 개수만큼 보상을 준다
          onAbandon={() => void finishByStopping()}
          onClose={cancelGuard.dismiss}
        />
      </LinearGradient>
    </FullBleed>
  );
}
