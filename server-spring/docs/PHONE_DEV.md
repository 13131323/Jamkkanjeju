# 휴대폰 실행 연결

USB로 연결한 Android 실기기에서 개발 앱(`com.tamnalog.app.dev`, 잠깐제주 (Dev))을 띄우는 절차. 에뮬레이터는 쓰지 않는다.

## 환경

- adb: `C:\Tools\platform-tools\adb.exe` 또는 `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe` (PATH에 없음. 해당 폴더에서 실행할 때는 `.\adb`)
- JDK 17: `C:\Tools\jdk17.0.17_10`
- 백엔드(8080), 웹(3000)은 Docker로 실행 중이어야 한다. (`docker ps`로 확인)
- 앱 `client/app/.env`: API `http://127.0.0.1:8080`, 웹 `http://127.0.0.1:3000`
- 로컬 계정: `admin` / `12345678`

## 포트

| 포트 | 용도 |
|---|---|
| 8080 | Spring 백엔드 |
| 3000 | 웹 (앱 안에서 웹 화면을 열 때) |
| 8081 | Metro. 개발 앱은 JS 코드를 PC의 Metro에서 받아온다. 꺼져 있으면 흰 화면이나 Development Servers 화면에서 멈춘다. |

## 순서

1. `adb devices -l`로 실기기 확인. `unauthorized`면 폰에서 USB 디버깅 허용 팝업을 승인한다.
2. Docker 백엔드, 웹 실행 확인.
3. reverse 연결. USB를 다시 꽂으면 풀리므로 매번 실행한다.
   ```
   adb reverse tcp:8080 tcp:8080
   adb reverse tcp:8081 tcp:8081
   adb reverse tcp:3000 tcp:3000
   ```
4. 8081에 Metro가 없으면 실행한다.
   ```
   cd C:\Projects\Jamkkanjeju\client
   corepack pnpm --filter @tamnalog/app exec expo start --dev-client --port 8081
   ```
5. 폰에 개발 앱이 없으면 빌드 후 설치한다. 실기기는 arm64라서 x86_64 전용 APK는 설치되지 않는다.
   ```
   cd C:\Projects\Jamkkanjeju\client\app\android
   .\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --console=plain
   adb install -r app\build\outputs\apk\debug\app-debug.apk
   ```
   `client/app`의 `pnpm android:device`(`scripts/run-android-device.js`)도 실기기 선택과 reverse를 처리한다.
6. 앱 실행.
   ```
   adb shell am start -a android.intent.action.VIEW -d "exp+tamnalog://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081" com.tamnalog.app.dev
   ```
   첫 번들은 30초 정도 흰 화면이 정상이다. Metro 로그에 `Android Bundled`가 찍히면 완료.

## 사용자에게 알려줄 것

- Development Servers 화면이 나오면 `exp://` 칸에 `http://127.0.0.1:8081` 입력 후 Connect.
- USB를 다시 꽂으면 reverse 3줄을 다시 실행해야 한다. 명령어는 복붙할 수 있게 주석 없이 준다.
- 앱의 `console.*` 로그는 Docker가 아니라 Metro 터미널에 찍힌다.

## 알려진 이슈

- 앱이 호출하는 `POST /api/v1/users/me/gps`가 현재 백엔드에 없어 404가 난다. (`[gps] 좌표 저장 실패`) Spring은 없는 경로의 404를 로그로 남기지 않아 `docker logs`에는 보이지 않는다.
