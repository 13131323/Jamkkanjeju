# 지도 모달 조회 API 테스트 계획

- 상태: **완료**
- 실행일: 2026-10-26
- 전체 결과: 지도 모달 단위 48개·통합 15개와 기존 테스트 800개, 총 863개 통과. 최종 실행 실패·오류·건너뜀 0개.
- 대상 API: `GET /api/v2/map/modals`
- 기준 문서: `API_SPEC.md`, `BUISNESS_RULE.md`, `common/docs/commonError.md`

## 진행 방식

| 구분 | 방법 |
| --- | --- |
| 단위 테스트 | Spring·DB 없이 JUnit 5·AssertJ·Mockito로 요청 검증, 응답 변환, 서비스 분기를 검증한다. 공통 픽스처는 `map/support`에 둔다. |
| 통합 테스트 | `MySqlIntegrationTestSupport`를 상속하고 실제 MySQL 임시 DB·Flyway·MockMvc·실제 JWT로 검증한다. 외부 TourAPI만 Mock으로 격리하고 개발 자동 인증은 끈다. |

고정 날짜와 명시적으로 준비한 데이터로 검증한다. 테스트 준비 데이터는 트랜잭션 종료 시 롤백하고 JVM 종료 시 임시 DB와 접근 권한을 제거한다. 조회 API이므로 정상·오류·반복 요청의 DB 상태 보존을 확인한다.

## 단위 테스트 계획

### `GetMapModalRequestTest`

| 구분 | 검증 내용 |
| --- | --- |
| 정상·경계 | 두 대상 유형, 양수 ID, 위도·경도 최소·최대 경계를 허용 |
| 잘못된 요청 | 각 필드 누락, 잘못된 유형·빈 유형, 0·음수 ID, 좌표 범위 초과·NaN·무한대를 거절 |

### `GetMapModalResponseTest`

| 구분 | 검증 내용 |
| --- | --- |
| 보상 | 지급 여부 8가지 조합·상태 없음, 보상 상세 유지, 미설정 항목 null·빈 객체, 0포인트·사용처 없는 쿠폰 유지 |
| 작성자·콘텐츠 | 작성자·닉네임·온보딩·미션의 nullable 조합, 프로필 이미지 출처, 방문일·단일 사진·음성·날씨·색상 변환 |

### `GetMapModalServiceTest`

| 구분 | 검증 내용 |
| --- | --- |
| 사전 검증 | 사용자 없음·대상 없음에서 후속 조회 중단, 대상 유형 간 대체 조회 금지 |
| 장소 조합 | 보물찾기·협동 미션, 보상 상태의 정확한 사용자·미션 키, 완료와 지급 여부 독립, 이미지 없음에도 응답 유지 |
| 완료 판정 | 보물찾기 진행 중·완료·이력 없음, 협동 PENDING·ACCEPTED와 팀 진행 중·완료 조합, 과거 완료 후 재진행 이력 |
| 오류·보존 | 같은 유형·서로 다른 유형의 활성 미션 중복에서 로그·예외·부가 조회 중단, DB 오류 전파, 저장 호출 없음 |

## 통합 테스트 계획

### `GetMapModalApiIntegrationTest`

| 구분 | 요청 및 검증 내용 |
| --- | --- |
| 장소 정상 | 두 미션 유형의 실제 연관 조회·보상 상세·완료와 지급 여부, 장소 기본 정보·정수 거리·시간·TourAPI 이미지 |
| 보상·방문 격리 | 다른 사용자·다른 미션의 방문·지급 상태 분리, 지급 이력 없음·일부·전부 지급, 반복 요청에서 응답과 DB 유지 |
| nullable·부재 | 미션 없음·비활성만 있음·미설정 보상·사용처 없는 쿠폰·이미지 없음에서 200, 빈 보상 객체·방명록 빈 목록 유지 |
| 방명록 | ACTIVE만 전체 집계·최신 최대 3건, 방문일 DESC·동일 날짜 ID DESC, 다른 장소·길바닥·장소 참조 없음 제외, 작성자·온보딩·미션 없어도 목록 유지 |
| 길바닥 | ACTIVE 단건의 정확한 JSON 필드·단일 URL과 nullable 키 유지, 작성자 없음 허용, 미존재·INACTIVE는 동일 404 |
| 오류·인증 | 잘못된 쿼리의 공통 400, 토큰 없음·잘못된 토큰·존재하지 않는 사용자 401, 대상 없음 404, 중복·DB 실패 500 및 내부 메시지 비노출 |
| 조회 전용 | 정상·반복·오류에서 방문·방명록·미션·보상 상태·사용자 보유 보상 유지, 없는 상태 행 미생성 |

## 실행 순서

1. 요청·응답 DTO와 서비스 단위 테스트를 구현하고 실행한다.
2. 임시 MySQL DB에서 통합 테스트를 구현하고 실행한다.
3. 기존 전체 테스트를 실행해 회귀 오류를 확인한다.
4. 임시 DB·권한 정리를 확인하고 결과를 기록한다.

## 완료 조건

- 계획한 단위·통합 테스트와 기존 전체 테스트가 통과한다.
- 두 유형의 응답·사용자별 격리·방명록 정렬과 제한·공통 및 도메인 오류가 검증된다.
- 외부 API·기존 개발 데이터·현재 시각에 의존하지 않는다.
- 개발 DB와 볼륨을 변경하지 않고 테스트 임시 DB와 권한을 정리한다.

## 결과

| 테스트 | 검증 내용 | 개수 | 결과 |
| --- | --- | --- | --- |
| `GetMapModalRequestTest` | 필수값·유형·ID·좌표 경계 | 22 | 통과 |
| `GetMapModalResponseTest` | 보상 조합·nullable·콘텐츠 변환 | 11 | 통과 |
| `GetMapModalServiceTest` | 서비스 분기·완료·오류·조회 전용 | 15 | 통과 |
| `GetMapModalApiIntegrationTest` | HTTP·JWT·JPA·MySQL·격리·상태 보존 | 15 | 통과 |
| 기존 테스트 | 회귀 확인 | 800 | 통과 |

## 발견하고 수정한 점

- 운영 코드 추가 수정 없이 새 테스트 63개와 기존 테스트 800개가 최종 전체 실행에서 통과했다.
- 요청 경계·보상 지급 여부 8가지 조합·참가 상태와 팀 상태·유형별 중복은 매개변수화 테스트로 검증했다. 잘못된 쿼리·인증 오류와 nullable 조합은 같은 준비 조건을 공유하는 테스트에서 여러 요청·값을 함께 검증했다.
- 단위 테스트 최초 컴파일에서 AssertJ와 픽스처의 `DATE` 정적 import 충돌을 발견해 필요한 AssertJ 메서드만 import하도록 수정했다.
- NaN·무한대는 기존 `@DecimalMin`·`@DecimalMax` 검증으로 거절됨을 확인했다. 별도 유한성 검증은 추가하지 않았다.
- ACTIVE 방명록 4건 중 방문일·ID 내림차순 최신 3건만 반환하며 전체 개수는 4로 유지됨을 실제 MySQL에서 검증했다. 다른 장소·길바닥·장소 참조 없음·INACTIVE 기록을 제외하고 작성자 없는 기록은 유지했다.
- 사용자별 방문·완료·보상 수령 여부와 다른 미션의 지급 이력이 섞이지 않음을 검증했다. 정상·반복·404·500 요청 전후 DB 스냅샷이 일치하고, 없는 보상 상태 행도 생성되지 않았다.
- 최초 전체 실행은 863개 중 기존 `ServerSpringApplicationTests.contextLoads` 1개가 MySQL `Too many connections`로 오류가 났다. 캐시된 테스트 컨텍스트의 연결 풀이 함께 유지되어 발생했으며, 실행 옵션 `spring.test.context.cache.maxSize=4`로 캐시 크기를 제한한 재실행에서 863개 모두 통과했다. 운영 코드·MySQL 전역 설정·공통 테스트 설정 파일은 변경하지 않았다.
- 별도 통합 실행, 최초 전체 실행, 전체 재실행에서 각각 생성한 `tour_test_dd2967c39a37483e90548ed8f6a756ad`, `tour_test_49f502b83195403aa078cc3b51762278`, `tour_test_08f80eb99b0041a6a4c95ca44c20f660`의 자동 삭제를 확인했다. 실행 종료 후 해당 DB와 접근 권한은 각각 0개이며 개발 DB·컨테이너·볼륨은 변경하지 않았다.

---

# 지도 장소 상세 조회 API 테스트 계획

- 상태: **완료**
- 실행일: 2026-10-26
- 전체 결과: 장소 상세 단위 51개·통합 14개와 기존 테스트 863개, 총 928개 통과. 실패·오류·건너뜀 0개.
- 대상 API: `GET /api/v2/map/locations/{locationId}`
- 기준 문서: `API_SPEC.md`, `BUISNESS_RULE.md`, `common/docs/commonError.md`

## 진행 방식

| 구분 | 방법 |
| --- | --- |
| 단위 테스트 | JUnit 5·AssertJ·Mockito로 요청·응답·추천·서비스를 격리한다. TourAPI 상세 이미지는 기존 클라이언트 테스트처럼 MockRestServiceServer로 외부 통신 없이 검증한다. |
| 통합 테스트 | MySqlIntegrationTestSupport·SpringBootTest·MockMvc·실제 JWT·임시 MySQL을 사용한다. 고정 Clock과 TourAPI Mock을 적용하고 테스트 준비 데이터는 롤백한다. |

지도 모달 계획·결과는 유지한다. 장소 상세의 날짜·좌표·후보·이미지 응답은 테스트가 직접 준비하고, 공통 보상·방명록 변환은 기존 모달 테스트를 재사용한다. 전체 회귀 실행은 앞서 확인한 연결 수 초과를 피하도록 실행 시 테스트 컨텍스트 캐시 크기를 제한한다. 개발 DB와 MySQL 전역 설정은 바꾸지 않는다.

## 단위 테스트 계획

| 테스트 클래스 | 준비 조건과 검증 내용 |
| --- | --- |
| `GetMapLocationDetailRequestTest` | 기본 page=0·size=20, 좌표 경계·필수값, page 음수·size 0/음수·NaN·무한대·범위 초과 거절 |
| `GetMapLocationDetailResponseTest` | 기본 정보·설명·이미지·추천·페이지 변환, null/빈 상세 이미지의 null 유지, 목록 복사, 전체 보상·설명·장소 정보 연결. 거리·시간은 계산된 값으로 전달 |
| `NearbyMissionRecommenderTest` | 두 유형 합계 가까운 3건·한 유형만 3건·후보 부족/없음·사용자 좌표 기준, 완료 제외와 PENDING/ACCEPTED 팀 이력, 공통 ID 중복 제거, ACTIVE·장소 있음 조회 재사용 |
| `GetMapLocationDetailServiceTest` | 사용자/장소 없음에서 중단, 두 유형 추천 보상과 사용자별 지급 상태 연결·순서 보존·선정 대상만 이미지 조회, 미설정/기지급 보상, 이미지 없음 허용, 페이지 hasNext 전달, 현재 장소 미션 완료·중복·DB 오류, 저장 없음 |
| `TourApiDetailImageClientTest` | detailImage2·contentId·imageYN 요청, 객체/배열·숫자 순번·동일/해석 불가 순번의 순서, 중복·빈/잘못된 URL 제외 후 최대 5장, 부족/없음·키 없음·HTTP/통신/JSON/API 오류의 null, 대표 이미지 대체 없음 |

## 통합 테스트 계획

### `GetMapLocationDetailApiIntegrationTest`

| 구분 | 요청 및 검증 내용 |
| --- | --- |
| 전체 응답 | 장소 기본 정보·거리·설명·이미지·방문과 현재 미션, 보상 상세·사용자별 수령 여부를 실제 연관 조회로 검증 |
| 주변 추천 | ACTIVE·장소 있음·미완료만 두 유형 합계 최대 3개, 사용자와 가까운 순서, 현재 장소 후보 허용, 완료/비활성/장소 없음 제외 및 사용자 격리 |
| 방명록 페이징 | ACTIVE 21건의 기본 20건·다음 페이지 1건·범위 밖 빈 페이지, 사용자 size 변경, 정확히 20건일 때 hasNext=false, 방문일/ID DESC와 페이지 간 중복 없음 |
| nullable·필터 | 작성자·온보딩·미션 없는 방명록 유지, INACTIVE·다른 장소·장소 참조 없음·길바닥 제외, 빈 미션/추천/방명록과 이미지 null 허용 |
| 오류 | 인증 없음·잘못된 토큰·존재하지 않는 사용자 401, 잘못된 Path/좌표/page/size의 400, 장소 없음의 정확한 404, 활성 미션 중복·DB 실패의 공통 500과 내부 원인 비노출 |
| 조회 전용 | 반복 응답 동일, 정상/거절/오류 전후 DB 스냅샷 유지, 없는 방문·보상 상태 미생성, 현재 장소의 완료 미션은 표시하고 추천에서는 제외 |

## 실행 순서

1. 요청·응답·추천·서비스·상세 이미지 단위 테스트를 구현하고 실행한다.
2. 임시 MySQL에서 장소 상세 통합 테스트를 구현하고 실행한다.
3. 기존 전체 테스트와 함께 실행해 회귀 오류를 확인한다.
4. 임시 DB·권한 삭제를 확인하고 실제 결과를 기록한다.

## 완료 조건

- 계획한 단위·통합 테스트 및 기존 테스트가 통과한다.
- 이미지 정렬·추천 조건·페이징 경계·사용자 격리·조회 전용 동작과 오류 계약이 검증된다.
- 외부 API·개발 DB 데이터·무작위 추천·현재 시각에 결과가 의존하지 않는다.
- 사용한 임시 DB·권한이 제거되고 개발 DB·볼륨은 유지된다.

## 결과

| 테스트 | 검증 내용 | 개수 | 결과 |
| --- | --- | --- | --- |
| `GetMapLocationDetailRequestTest` | 요청 기본값·검증 | 16 | 통과 |
| `GetMapLocationDetailResponseTest` | 응답 변환·nullable·목록 | 2 | 통과 |
| `NearbyMissionRecommenderTest` | 거리순 추천·후보·완료·중복 | 10 | 통과 |
| `GetMapLocationDetailServiceTest` | 서비스 조합·분기·오류·조회 전용 | 9 | 통과 |
| `TourApiDetailImageClientTest` | 외부 이미지 정렬·중복·오류 | 14 | 통과 |
| `GetMapLocationDetailApiIntegrationTest` | HTTP·JWT·MySQL·페이징·격리·상태 보존 | 14 | 통과 |
| 기존 테스트 | 회귀 확인 | 863 | 통과 |

## 발견하고 수정한 점

- 새 테스트 65개를 추가했고 운영 코드 추가 수정 없이 기존 테스트를 포함한 928개가 최종 실행에서 모두 통과했다.
- 최초 단위 실행의 이미지 Mock이 보물찾기 장소 ID 한 개만 설정하여, 함께 선정된 협동 장소 ID 호출에서 Mockito 인자 불일치가 발생했다. 두 선정 대상에 맞춰 Mock 응답을 설정하고 엄격한 검증은 유지했다. 수정 후 단위 51개가 모두 통과했다.
- 좌표·페이지 입력과 후보 부족·참가/팀 상태·외부 오류는 매개변수화 테스트로 묶었다. 방명록의 페이지 경계·정렬·크기 변경과 인증·잘못된 요청은 같은 준비 데이터를 사용하는 테스트 안에서 여러 요청으로 확인했다.
- 보상·방명록의 공통 변환 분기는 기존 지도 모달 테스트로 회귀 검증하고, 상세 응답에서는 설명·추천 장소·이미지·페이지 연결을 추가로 검증했다.
- 상세 이미지가 숫자 순번·동일 순번·해석 불가 순번 순서대로 정렬되고 중복 제거 후 최대 다섯 장으로 제한됨을 외부 연결 없이 확인했다. 빈 URL과 숫자 URL은 제외하고 유효한 URL 문자열은 그대로 유지했다.
- 실제 MySQL에서 방명록 21건은 기본 첫 페이지 20건·다음 페이지 1건, 정확히 20건은 다음 페이지 없음, 범위 밖 페이지는 빈 목록임을 확인했다. 사용자 size 변경과 페이지 간 중복 없음, 작성자 없는 ACTIVE 기록 유지·제외 대상 필터도 검증했다.
- 추천은 두 유형 합계 거리순 세 건이며 완료·비활성·장소 없음은 제외했다. 다른 사용자와 PENDING 참가 이력은 해당 사용자의 완료로 잘못 처리되지 않았고, 현재 장소의 완료 미션은 상세에 유지했다.
- 정상·반복·404·500 요청 전후 DB 스냅샷이 일치했다. 조회 중 방문·지급 상태·보유 보상·진행도 데이터를 생성하거나 수정하지 않았다.
- 전체 회귀 실행에는 기존 연결 수 초과 재발을 피하기 위해 실행 옵션 `spring.test.context.cache.maxSize=4`를 사용했다. MySQL 전역 설정이나 공통 테스트 설정 파일은 바꾸지 않았다.
- 별도 통합 실행의 `tour_test_ffa42662b7a74f6195c2a71fb5bc2b41`과 전체 실행의 `tour_test_f15826c3ce9e4de094fee68fd28b37f6`이 자동 삭제되었고, 해당 DB와 접근 권한이 각각 0개임을 확인했다. 개발 DB·컨테이너·볼륨은 변경하지 않았다.

---

# 지도 검색 결과 조회 API 테스트 계획

- 상태: **완료**
- 실행일: 2026-10-26
- 전체 결과: 검색 단위 29개·통합 14개와 기존 테스트 928개, 총 971개 통과. 실패·오류·건너뜀 0개.
- 대상 API: `GET /api/v2/map/search`
- 기준 문서: `API_SPEC.md`, `BUISNESS_RULE.md`, `common/docs/commonError.md`

## 진행 방식

| 구분 | 방법 |
| --- | --- |
| 단위 테스트 | JUnit 5·AssertJ·Mockito로 요청 정규화·검증, 응답 변환, 서비스 분기와 후속 호출 범위를 검증한다. 기존 지도 픽스처를 재사용한다. |
| 통합 테스트 | MySqlIntegrationTestSupport·MockMvc·실제 JWT·임시 MySQL로 포함 검색·이스케이프·Slice·미션 연관 조회·오류·조회 전용을 검증한다. TourAPI와 Clock은 기존 방식대로 고정한다. |

한글 조합·300ms debounce·이전 요청 취소는 프론트 책임이므로 서버 테스트 대상에 넣지 않는다. 대표 이미지 원본/축소 선택·외부 실패의 null 변환은 기존 TourAPI 테스트로 회귀 검증한다. 개발 DB는 사용하지 않고 임시 DB 준비 데이터는 롤백한다.

## 단위 테스트 계획

| 테스트 클래스 | 준비 조건과 검증 내용 |
| --- | --- |
| `GetMapSearchRequestTest` | 앞뒤 공백만 제거·내부 공백 유지·한 글자 허용, 기본 0/20, 좌표 경계·size 상한 임의 추가 없음, 검색어/좌표 누락·빈 검색어·범위 초과·NaN/무한대·음수 page·0/음수 size 거절 |
| `GetMapSearchResponseTest` | 장소·미션 공통 ID/유형/제목·계산된 거리·페이지 변환, null 키·빈 배열·목록 복사, 보상/완료/시간/전체 개수 필드 비노출 |
| `GetMapSearchServiceTest` | 사용자 없음에서 중단, 정확한 keyword/PageRequest 전달, 빈 페이지 후속 처리 없음, 두 유형/미션 없음 조합·순서/hasNext 유지, 동일 contentId 한 번 조회·이미지 null 유지, 현재 페이지 대상만 조회, 같은/다른 유형 미션 중복 로그·예외·이미지 조회 중단, DB 오류 전파, 진행도/보상/방명록 조회와 저장 없음 |

## 통합 테스트 계획

### `GetMapSearchApiIntegrationTest`

| 구분 | 요청 및 검증 내용 |
| --- | --- |
| 포함 검색 | 이름의 시작·중간·끝과 한 글자 검색, 앞뒤 공백 정리·내부 공백 유지, 주소/분류/미션 제목만 일치한 장소 제외, 검색어 변경 간 독립 |
| 특수문자 | `%`·`_`·역슬래시·SQL 모양 입력을 문자 그대로 비교하고 검색 범위를 넓히지 않음 |
| 페이징 | 21건의 20+1·범위 밖, 정확히 20건/빈 결과의 hasNext=false, size 변경과 페이지 간 중복 없음, ID순 유지·사용자 좌표는 거리만 변경, 다음 페이지 판정용 행은 미션/이미지 처리에서 제외 |
| 미션·응답 | ACTIVE 두 유형·미션 없음·INACTIVE만 존재해도 장소 유지, 완료·기지급 사용자도 활성 미션 표시, 사용자별 상태와 무관한 동일 검색 결과, nullable 키와 계약 필드 유지 |
| 오류 | 누락/변환/범위/페이지 검증의 공통 400, 토큰 없음/잘못된 토큰/없는 사용자 401, 같은/다른 유형 활성 중복과 DB 실패의 공통 500·내부 원인 비노출 |
| 조회 전용 | 정상·반복·검색어 변경·400/401/500 전후 사용자·장소·방명록·방문·진행도·지급 상태·보유 보상 스냅샷 유지 |

## 실행 순서

1. 요청·응답·서비스 단위 테스트를 작성하고 실행한다.
2. 임시 MySQL에서 검색 API 통합 테스트를 작성하고 실행한다.
3. 기존 전체 테스트와 함께 회귀 확인한다. 실행 시 기존과 같이 테스트 컨텍스트 캐시 크기를 제한한다.
4. 임시 DB·권한 정리를 확인하고 실제 결과를 기록한다.

## 완료 조건

- 계획한 단위·통합 테스트와 기존 전체 테스트가 통과한다.
- 포함 검색·문자 이스케이프·Slice 경계·활성 미션 중복·페이지 대상 제한과 조회 전용 동작이 검증된다.
- 외부 API·현재 시각·개발 데이터에 의존하지 않고 임시 DB·권한이 정리된다.

## 결과

| 테스트 | 검증 내용 | 개수 | 결과 |
| --- | --- | --- | --- |
| `GetMapSearchRequestTest` | 정규화·요청 검증 | 19 | 통과 |
| `GetMapSearchResponseTest` | 응답 변환·공개 필드 | 2 | 통과 |
| `GetMapSearchServiceTest` | 서비스 분기·후속 조회 범위 | 8 | 통과 |
| `GetMapSearchApiIntegrationTest` | HTTP·JWT·MySQL·검색·Slice·상태 보존 | 14 | 통과 |
| 기존 테스트 | 회귀 확인 | 928 | 통과 |

## 발견하고 수정한 점

- 새 테스트 43개와 기존 928개가 최종 전체 실행에서 모두 통과했다. 운영 코드는 추가 수정하지 않았다.
- 요청 오류·좌표 경계·특수문자·페이징 경계·두 유형 중복은 매개변수화 테스트 또는 동일 준비 데이터에서의 여러 요청으로 묶었다. 계획한 테스트 클래스·실행 순서를 유지했다.
- 실제 MySQL에서 이름의 연속 부분 문자열만 일치하고 앞뒤 공백만 제거됨을 확인했다. 내부 공백은 유지하며 주소·분류·미션 제목만 일치하는 장소는 제외했다. `%`·`_`·역슬래시·SQL 모양 문자열도 문자 자체로 비교했다.
- 21건의 첫 페이지 20건·다음 페이지 1건, 정확히 20건의 hasNext=false, 빈 결과·범위 밖 페이지·size 변경·페이지 간 중복 없음을 검증했다. 다음 페이지 판정용 장소에 활성 미션이 중복되어도 첫 페이지 응답은 성공하고 그 장소의 이미지는 조회하지 않았다.
- 두 유형의 활성 미션은 공통 ID로 표시하고 비활성만 존재하거나 미션이 없어도 장소는 유지했다. 완료·기지급 상태와 다른 사용자 이력은 검색 결과를 바꾸지 않았으며, 사용자 좌표 변경은 거리에만 반영되었다.
- 같은 요청의 동일 contentId 이미지는 한 번만 조회하고 null 이미지와 null 미션 키를 유지했다. 중복 오류 로그에 장소·미션 ID·유형이 포함되며 이미지 조회 전에 중단됨을 검증했다. 공통 오류 응답에 내부 원인은 노출되지 않았다.
- 정상·반복·검색어 변경·인증/요청 오류·미션 중복·DB 오류 전후 DB 스냅샷이 같았다. 진행도·지급 상태·방명록 등 검색에 불필요한 조회와 저장은 서비스 단위 테스트로 차단 여부를 확인했다.
- 기존과 같이 전체 회귀 실행 시 테스트 컨텍스트 캐시 크기를 4로 제한했다. 별도 통합 실행의 `tour_test_c8c394e5797f4935ad750b7e0fe8b3ba`와 전체 실행의 `tour_test_ed390e62dd904ca496d6d314d47c3e17`은 자동 삭제되었고, 해당 DB·접근 권한이 각각 0개임을 확인했다. 개발 DB·볼륨은 변경하지 않았다.


## 작성자 캐릭터 프로필 이미지 변경 검증 결과 (2026-10-28)

- 상태: **완료**
- 전체 결과: 관련 단위·통합 테스트 44개 통과. 실패·오류·건너뜀 0개. 이번 변경에서는 기존 전체 테스트를 재실행하지 않았다.

| 테스트 | 검증 내용 | 개수 | 결과 |
| --- | --- | --- | --- |
| `GetMapModalResponseTest` | 기존 응답 변환과 길바닥 작성자·온보딩 결과 유무에 따른 프로필 이미지 | 14 | 통과 |
| `GetMapModalServiceTest` | 기존 모달 서비스 분기 회귀 확인 | 15 | 통과 |
| `GetMapModalApiIntegrationTest` | 길바닥 응답의 characterImgUrl과 nullable 키, 기존 HTTP·DB 동작 | 15 | 통과 |

### 발견하고 수정한 점

- 기존 작성자·프로필 nullable 검증 계획에 맞춰 길바닥 방명록 응답 검증을 확장했다. 작성자의 온보딩 결과가 있으면 해당 프로필 URL을 반환하고, 작성자나 온보딩 결과가 없으면 null을 반환한다.
- 모달 조회의 EntityGraph에 작성자 온보딩 결과를 포함했다. 실제 MySQL 임시 DB에서 HTTP 응답과 조회 전후 데이터 유지를 확인하고 종료 시 임시 DB를 제거했다.


# 지도 홈 수령 쿠폰 ID 추가 테스트 계획

- 상태: **완료**
- 실행일: 2026-10-29
- 전체 결과: 백엔드 단위·통합 3개, 프론트 관련 5개 통과. 프론트 빌드 통과. 기존 전체 테스트는 재실행하지 않았다.
- 대상 API: `GET /api/v2/map/contents`
- 기준 문서: `API_SPEC.md`, `BUISNESS_RULE.md`

## 진행 방식

| 구분 | 방법 |
| --- | --- |
| 단위 테스트 | `GetMapContentsCouponResponseTest`에서 쿠폰 ID·금액·주소 변환을 검증한다. |
| 통합 테스트 | `GetMapContentsCouponApiIntegrationTest`에서 실제 JWT·임시 MySQL로 본인 획득 쿠폰의 ID와 동일 금액의 서로 다른 쿠폰 유지, 타 사용자·미획득 쿠폰 제외, 쿠폰 부재 null, 간소 응답의 쿠폰 필드 제외를 검증한다. |
| 프론트 검증 | 쿠폰 선택 기존 테스트의 데이터에 ID를 반영하고 선택 결과에 ID가 유지되는지 검증한다. |

단위 테스트 → 통합 테스트 → 관련 프론트 테스트·빌드 순으로 확인한다. 개발 DB는 변경하지 않으며 임시 DB는 종료 시 제거한다.

## 결과

| 테스트 | 검증 내용 | 개수 | 결과 |
| --- | --- | --- | --- |
| `GetMapContentsCouponResponseTest` | 쿠폰 ID·금액·주소 변환 | 1 | 통과 |
| `GetMapContentsCouponApiIntegrationTest` | 본인 획득 쿠폰·동일 금액의 서로 다른 ID·미획득 및 다른 사용자 제외·null·간소 응답 유지 | 2 | 통과 |
| `placeCouponSelection.test.ts` | ID를 포함한 쿠폰 선택·미사용 우선·전체 사용 상태 | 5 | 통과 |
| 프론트 빌드 | v2 응답 타입과 쿠폰 ID 매핑의 타입 검사 | - | 통과 |

## 발견하고 수정한 점

- 지도 홈 수령 쿠폰에 COUPON.id를 추가했다. 기존 조회·서비스 흐름은 그대로 사용하며 프론트 변환에서도 ID가 누락되지 않도록 응답 타입과 매핑을 수정했다.
- ACQUIRED_COUPON의 별도 PK를 추가하지 않았으며, 사용 여부 필터나 쿠폰 사용 API는 이번 변경에 포함하지 않았다.
- 실제 MySQL 임시 DB에서 변경된 응답을 검증했고 테스트 종료 시 임시 DB를 제거했다. 개발 DB는 변경하지 않았다.


# 지도 홈 수령 쿠폰 사용 시각 추가 테스트 계획

- 상태: **완료**
- 실행일: 2026-10-29
- 전체 결과: 관련 단위·통합 4개 통과. 실패·오류·건너뜀 0개.
- 대상 API: `GET /api/v2/map/contents`

## 진행 방식

| 구분 | 방법 |
| --- | --- |
| 단위 테스트 | `GetMapContentsCouponResponseTest`에서 획득 기록의 usedAt을 null 또는 저장된 시각 그대로 반환하는지 확인한다. |
| 통합 테스트 | `GetMapContentsCouponApiIntegrationTest`에서 미사용·사용 완료 쿠폰을 함께 조회하고 usedAt 키의 null·날짜 문자열, 사용자 격리와 간소 응답 유지를 확인한다. |

단위 테스트 → 임시 MySQL 통합 테스트 순서로 실행한다. 프론트의 localStorage 판단 변경은 다음 작업이며 이번 작업에 포함하지 않는다.

## 결과

| 테스트 | 검증 내용 | 개수 | 결과 |
| --- | --- | --- | --- |
| `GetMapContentsCouponResponseTest` | 미사용 null·사용 시각 변환 | 2 | 통과 |
| `GetMapContentsCouponApiIntegrationTest` | 사용 완료 쿠폰 포함·usedAt JSON 키와 날짜 문자열·null·격리·간소 응답 유지 | 2 | 통과 |

## 발견하고 수정한 점

- 응답 팩토리가 Coupon 대신 AcquiredCoupon을 받아 현재 사용자의 사용 시각을 보존하도록 변경했다. 서비스의 기존 장소별 묶음 조회를 유지했으며 별도 DB 조회를 추가하지 않았다.
- 미사용 쿠폰은 usedAt 키를 생략하지 않고 null로 반환하며 사용 완료 쿠폰도 목록에 남는다.
- 실제 MySQL 임시 DB에서 검증했고 종료 시 임시 DB를 제거했다. 개발 DB와 프론트 사용 여부 판단은 변경하지 않았다.


---

# 지도 대표 사진 Redis 캐시 테스트 계획

- 상태: 완료
- 실행일: 2026-11-17
- 결과: 관련 단위 65개·Redis 및 지도 HTTP 통합 10개, 총 75개 통과. 실패·오류·건너뜀 0개.
- 범위: 이번 캐시와 기존 지도 대표 사진 호출부만 검증한다. 전체 API 테스트는 실행하지 않는다.

## 진행 방식

| 구분 | 방법 |
| --- | --- |
| 단위 | LocationImageCacheTest: Redis·TourAPI 대역으로 URL/NO_IMAGE hit·miss·TTL, 일시 오류 3회·비일시 오류 1회·성공 복구·실패 비캐싱·Redis 읽기/쓰기 오류 전파 검증 |
| 외부 클라이언트 | TourApiClientTest: MockRestServiceServer로 정상 없음·HTTP/통신/스키마 실패·ID 불일치를 구분. 실제 TourAPI 호출 없음 |
| Redis 통합 | LocationImageCacheRedisTest: 실제 Redis의 격리된 DB 15와 테스트별 고유 contentId를 사용해 값·실제 TTL·만료 후 재조회·동시 요청을 검증. 자기 키만 삭제하며 FLUSH는 금지 |
| HTTP 통합 | GetMapContentsCouponApiIntegrationTest: 기존 쿠폰 응답과 공통 Redis 장애 500, 클러스터의 캐시 생략을 임시 MySQL·실제 보안 체인에서 확인 |
| 지도 회귀 | 기존 GetMapSearchServiceTest·GetMapModalServiceTest·GetMapLocationDetailServiceTest에서 캐시 의존성으로 변경한 사진 Mock과 응답 조합 검증 |

## 실행 순서

1. 캐시·외부 클라이언트·지도 서비스 단위 테스트.
2. 실제 Redis 통합 테스트.
3. 지도 홈 HTTP 통합 테스트 후 결과와 임시 DB·테스트 키 정리 확인.

## 결과

| 클래스 | 개수 | 결과 |
| --- | --- | --- |
| LocationImageCacheTest | 11 | 통과 |
| TourApiClientTest | 22 | 통과 |
| GetMapLocationDetailServiceTest | 9 | 통과 |
| GetMapModalServiceTest | 15 | 통과 |
| GetMapSearchServiceTest | 8 | 통과 |
| LocationImageCacheRedisTest | 6 | 통과 |
| GetMapContentsCouponApiIntegrationTest | 4 | 통과 |
| 합계 | 75 | 전부 통과 |

## 발견하고 수정한 점

- 실제 Redis에서 URL 24시간·NO_IMAGE 1시간 TTL, 다음 요청·다른 캐시 인스턴스의 값 재사용, 만료 후 새 조회, 동시 미스 한 번 조회를 확인했다.
- TourAPI 장애를 NO_IMAGE로 저장하지 않고 일시 오류만 최대 3회 시도하는 것을 검증했다. 실제 TourAPI·LLM은 호출하지 않았다.
- Redis 읽기·쓰기 예외 전파와 실제 지도 HTTP 체인의 공통 500을 확인했다. 클러스터 응답에서는 캐시를 호출하지 않았다.
- 기존 지도 테스트의 대표 이미지 Mock을 LocationImageCache로 옮기고 설명·상세 이미지 Mock은 TourApiClient에 유지했다.
- Redis 테스트는 DB 15의 테스트별 고유 키만 삭제했다. 검증 후 DB 15의 키는 0개다. 임시 MySQL DB tour_test_133974505d584b2cb7270e6e183f5e71는 실행 종료 시 자동 삭제됐다.
- Compose의 Redis 컨테이너를 추가·기동해 정상 상태와 PONG을 확인했다. 기존 Spring·MySQL 컨테이너는 재생성하지 않았다. 전체 API 테스트는 실행하지 않았다.

# 대표 사진 호출 대기열 테스트 계획

- 상태: 완료
- 실행일: 2026-11-17
- 결과: 관련 단위 테스트 71개 통과. 실패·오류·건너뜀 0개.
- 범위: 이미지 대기열·캐시·TourAPI 클라이언트 관련 단위 테스트만 실행한다. 실제 TourAPI와 개발 DB는 호출하지 않는다.

| 클래스 | 검증 항목 |
| --- | --- |
| TourApiImageRequestQueueTest | 최대 5개 동시 처리, 앞 묶음 전체 종료 후 다음 묶음 시작, 묶음 간격, 개별 실패 후 다음 요청 처리, 429 전체 대기 및 대기 종료 후 복구, 종료 시 대기 요청 해제 |
| LocationImageCacheTest | 기존 TTL·실패 비캐싱·Redis 장애 회귀, 429 즉시 재시도 중단 및 다른 장소 호출 차단 |
| TourApiClientTest | HTTP 429 구분과 Retry-After 전달, 기존 이미지 응답 처리 회귀 |

- 실행 순서: 컴파일 → 대기열·캐시 단위 → 클라이언트 회귀. 완료 후 결과를 기록한다.

## 결과

| 클래스 | 개수 | 결과 |
| --- | --- | --- |
| TourApiImageRequestQueueTest | 4 | 통과 |
| LocationImageCacheTest | 12 | 통과 |
| TourApiClientTest | 23 | 통과 |
| GetMapLocationDetailServiceTest | 9 | 통과 |
| GetMapModalServiceTest | 15 | 통과 |
| GetMapSearchServiceTest | 8 | 통과 |
| 합계 | 71 | 전부 통과 |

## 발견하고 수정한 점

- 기존 사진 루프는 한 HTTP 요청 안에서 순차 조회하므로 대기열에만 제한을 두면 5개 묶음을 채우지 못했다. JPA 정보는 부모 스레드에서 읽고 contentId만 최대 5개씩 사진 조회 작업으로 전달하도록 변경했다.
- 검색 테스트는 두 번째 사진 없음 응답을 Mock 기본값에 의존해 첫 번째 stub 사용 순서에 영향을 받았다. 동시 조회 순서와 무관하게 의도대로 검증하도록 두 번째 null 응답도 명시했다.
- 실제 TourAPI·LLM·개발 DB는 테스트에서 호출하지 않았다. 전체 API 테스트는 실행하지 않았다.

# 지도 홈 사진 비동기 응답 테스트 계획

- 상태: 완료
- 실행일: 2026-11-17
- 결과: 관련 백엔드 단위 79개·프론트 단위 4개 통과. Next.js 프로덕션 빌드 및 TypeScript 검사 통과.
- 범위: LocationImageCacheBackgroundTest에서 외부 호출을 latch로 멈춰도 즉시 반환, 동일 장소 중복 등록 방지, 백그라운드 정상 URL·없음 저장, 준비 상태 구분, Redis 읽기 장애 전파를 검증한다.
- TourApiImageRequestQueueTest·LocationImageCacheTest·TourApiClientTest와 지도 서비스 관련 단위 테스트를 회귀 실행한다. HTTP 통합의 Redis 장애 Mock도 캐시 전용 경로로 변경한다.
- 프론트 mapImageRefresh.test.ts에서 준비 중만 갱신·준비 완료 중단·클러스터 생략·시간 제한을 검증하고 TypeScript 검사를 실행한다.
- 실제 TourAPI·LLM 호출 없이 검증한다. 전체 API 테스트는 실행하지 않는다.

- GetMapContentsImageServiceTest: 실제 지도 홈 서비스가 대기형 사진 조회를 호출하지 않고 null+준비 중 ID 또는 캐시 URL을 반환하는지 검증한다.

## 결과

| 검증 | 개수 | 결과 |
| --- | --- | --- |
| LocationImageCacheBackgroundTest | 4 | 통과 |
| GetMapContentsImageServiceTest | 2 | 통과 |
| GetMapContentsCouponResponseTest | 2 | 통과 |
| 기존 사진 대기열·캐시·클라이언트·지도 서비스 회귀 | 71 | 통과 |
| mapImageRefresh.test.ts | 4 | 통과 |
| Next.js 프로덕션 빌드 및 TypeScript 검사 | - | 통과 |

## 발견하고 수정한 점

- 기존 지도 홈은 대기열을 동기 호출했으므로 외부 API가 느리면 HTTP 응답도 느려졌다. 캐시 전용 조회와 백그라운드 적재 경로를 분리했다. 외부 조회를 latch로 멈춰도 홈 조회 경로가 반환되고 중복 등록되지 않는 것을 검증했다.
- 최초 응답의 null을 정상 사진 없음으로 오인하지 않도록 pendingLocationImageIds를 추가하고 프론트의 한시적 현재 화면 갱신에 연결했다.
- 다른 지도 API의 기존 대표 사진 조회 동작은 유지했다. 사진 갱신 완료 시 마커의 기존 signature 비교로 이미지가 변경된 마커만 갱신한다.
- 프론트 로컬에는 pnpm·node_modules가 없어 Docker의 빌더 이미지에서 관련 Vitest를 실행했다. 개발 DB와 실제 TourAPI·LLM 호출을 테스트에 사용하지 않았다.

# 서버 기동 사진 사전 적재 변경 테스트 계획

- 상태: 완료
- 실행일: 2026-11-18
- 결과: 관련 단위 테스트 111개 통과. 실패·오류·건너뜀 0개. 전체 API 테스트는 실행하지 않았다.
- 범위: 서버 기동 작업·홈 서비스·기존 사진 캐시 관련 테스트만 실행한다. 실제 TourAPI는 단위 테스트에서 Mock으로 대체한다.

| 클래스 | 검증 |
| --- | --- |
| LocationImageCacheWarmupTest | 기동 이벤트 비동기 반환·중복 방지, DB 빈 목록/캐시 전체 hit 시 외부 호출 생략, miss만 적재, NX로 기존 값 유지, URL 부재 생략, 잠금 소유권·실패 격리 |
| LocationImageCacheBackgroundTest | 만료/없는 키 판별, 유효 URL·NO_IMAGE 보존, 빈 목록에서 Redis 조회 생략, SET NX 및 24시간 TTL, 기존 miss 비동기 처리 회귀 |
| HomeServiceTest | 홈 사진 갱신 의존성 제거 후 기존 홈 응답 회귀 |

- 실행: 컴파일 → 위 단위 → 목록 클라이언트·기존 캐시·지도 서비스 관련 회귀. 전체 API 테스트는 실행하지 않는다.

## 결과

| 클래스 | 개수 | 결과 |
| --- | --- | --- |
| LocationImageCacheWarmupTest | 9 | 통과 |
| LocationImageCacheWarmupConfigurationTest | 2 | 통과 |
| LocationImageCacheBackgroundTest | 7 | 통과 |
| HomeServiceTest | 13 | 통과 |
| LocationImageCacheTest | 12 | 통과 |
| TourApiImageRequestQueueTest | 4 | 통과 |
| TourApiLocationImageClientTest | 7 | 통과 |
| TourApiClientTest | 23 | 통과 |
| GetMapContentsImageServiceTest | 2 | 통과 |
| GetMapLocationDetailServiceTest | 9 | 통과 |
| GetMapModalServiceTest | 15 | 통과 |
| GetMapSearchServiceTest | 8 | 통과 |
| 합계 | 111 | 전부 통과 |

## 발견하고 수정한 점

- 홈 적재기·GPS 우선순위·전체 삭제·세대 교체·전역 만료 메타데이터를 제거하고 ApplicationReadyEvent를 사용하는 지도 기동 적재기로 교체했다.
- MGET으로 없는 키만 판별하고 SET NX로 다른 조회가 먼저 저장한 값도 유지한다. 유효한 NO_IMAGE도 miss로 간주하지 않는다.
- 목록에 URL이 없는 대상은 기존 5개 묶음 대기열로 확인하여 정상 사진 없음과 호출 오류를 계속 구분한다. 실패 결과는 캐싱하지 않는다.
- 2026-12-06 실제 TourAPI 제주 목록 2페이지에 contentid가 빈 행(제주베니스랜드)이 섞여 와 `Long.parseLong("")`의 NumberFormatException으로 기동 적재 전체가 실패하는 것을 확인했다. contentid가 비었거나 양의 정수가 아닌 행만 건너뛰고 건수를 경고로 남기도록 바꾸고, `TourApiLocationImageClientTest`에 빈 값·문자 ID 행을 건너뛰고 나머지를 유지하는 검증을 추가했다. 중복 ID·다른 지역·건수 불일치는 계속 전체 실패다. 변경 후 `TourApiLocationImageClientTest` 8개 포함 공통 클라이언트·지도 테스트 305개 통과.
- HTTP 통합 테스트의 Mock 대상을 새 기동 적재기로 변경해 향후 실행 시 실제 외부 API·개발 Redis에 접근하지 않도록 했다. 이번에는 HTTP 통합 테스트를 실행하지 않았다.
- 단위 테스트는 실제 TourAPI·개발 DB에 접근하지 않았다.

### 기동·기존 캐시 보존 확인

- 앱 컨테이너 재빌드·기동 후 health UP을 확인했다. 기동 전후 기존 사진 값이 같고 TTL이 초기화되지 않고 감소한 것을 확인했다.
- 기동 작업의 잠금이 정상 해제됐고 DB 장소 1,528개에 대한 캐시 키가 준비됐다. 실제 이 확인에서는 목록 및 개별 사진 API를 사용했다. 장소 데이터는 그대로 1,528개다.
- 공통 MySQL 통합 테스트 설정에서 app.location-image-cache.warmup-enabled=false로 기동 작업을 비활성화한다. ApplicationContextRunner 두 테스트로 운영 기본 활성화·테스트 비활성화를 확인했다.

# 지도 홈 간소 응답 쿠폰 사용처 여부 추가 테스트 계획

- 상태: **완료**
- 실행일: 2026-12-11
- 전체 결과: 백엔드 단위 2개·통합 1개 추가 통과, 지도 도메인 전체 196개 통과. 프론트 추가 8개 포함 관련 56개 통과, 타입 검사 통과.
- 대상 API: `GET /api/v2/map/contents` (`isClustered=true`)
- 기준 문서: `API_SPEC.md`, `BUISNESS_RULE.md`

## 진행 방식

| 구분 | 방법 |
| --- | --- |
| 단위 테스트 | `GetMapContentsCouponResponseTest`에서 간소 응답 장소 변환이 쿠폰 사용처 여부를 그대로 유지하고, 미션이 없어도 함께 반환하는지 검증한다. |
| 통합 테스트 | `GetMapContentsCouponApiIntegrationTest`에서 실제 JWT·임시 MySQL로 본인의 미사용·사용 완료 쿠폰 사용처는 true, 다른 사용자만 획득했거나 아무도 획득하지 않은 쿠폰의 사용처·쿠폰 없는 장소는 false인지 검증한다. 같은 장소에 대해 상세 응답 receivedCoupons 존재 여부와 간소 응답 hasReceivedCoupon이 일치하고, 간소 응답에 쿠폰 목록 필드가 없는지 함께 확인한다. |
| 프론트 검증 | `usePlaceGroups.test.ts`에서 축소 티어의 원마커 구성을 검증한다. wideSplit은 전체·쿠폰 필터에서 쿠폰 사용처를 연분홍 원으로 분리하고 보물찾기·협동 필터에서는 해당 미션 원에 세며, wide는 미션 장소와 쿠폰 사용처를 한 원에 함께 센다. 미션·쿠폰이 모두 없는 장소는 제외한다. `types.test.ts`에서 필드가 없는 응답을 false로 변환하는지 확인한다. |

단위 테스트 → 통합 테스트 → 지도 도메인 기존 테스트 회귀 → 관련 프론트 테스트·타입 검사 순으로 확인한다. 개발 DB는 변경하지 않으며 임시 DB는 종료 시 제거한다.

## 결과

| 테스트 | 검증 내용 | 개수 | 결과 |
| --- | --- | --- | --- |
| `GetMapContentsCouponResponseTest` | 간소 응답 장소 변환의 쿠폰 사용처 여부 true/false 유지, 미션 없음 | 2 | 통과 |
| `GetMapContentsCouponApiIntegrationTest` | 본인 미사용·사용 완료 쿠폰 사용처 true, 타 사용자·미획득·쿠폰 없음 false, 상세 응답과 일치, 간소 응답 쿠폰 목록 제외 | 1 | 통과 |
| 지도 도메인 기존 테스트 | `domain.map` 전체 회귀 | 196 | 통과 |
| `usePlaceGroups.test.ts` | wideSplit 필터별 원 종류, wide 미션·쿠폰 합산, 대상 없는 장소 제외 | 6 | 통과 |
| `types.test.ts` | 쿠폰 사용처 여부 변환, 필드 없음 false | 2 | 통과 |
| 프론트 타입 검사 | `tsc --noEmit` | - | 통과 |

## 발견하고 수정한 점

- 축소 지도(레벨 6~9)가 쓰는 간소 응답에 쿠폰 정보가 없어 '쿠폰 사용처' 필터가 축소 상태에서 항상 비어 있었다. 간소 응답에 hasReceivedCoupon을 추가하고 사용자의 쿠폰 사용처 장소 ID를 한 번만 조회하도록 했다.
- 프론트의 축소 티어 원 구성 로직을 훅에서 순수 함수(buildWideSplitClusters·buildWideGroups)로 분리하여 테스트했다. 동작은 바꾸지 않았다.
- 기존 통합 테스트의 간소 응답 쿠폰 목록 제외 검증은 그대로 유지했다. 새 필드명이 기존 검사 문자열과 겹치지 않아 수정하지 않았다.
- 실제 MySQL 임시 DB에서 검증했고 테스트 종료 시 임시 DB를 제거했다. 개발 DB는 변경하지 않았다.
