# 배포 (CI/CD)

## 흐름

| 트리거 | 워크플로 | 하는 일 |
|---|---|---|
| `dev`로 PR | `.github/workflows/ci.yml` | 바뀐 쪽만 검사. `server-spring/**` → Maven verify(MySQL/Redis 서비스 컨테이너), `client/**` → lint, typecheck, test(app/web), web build |
| `main`에 push (`server-spring/**`) | `cd-server.yml` | 서버 이미지 빌드 → GHCR push → VM의 `backend`만 교체 |
| `main`에 push (`client/web/**`, `client/packages/**`, lock 파일) | `cd-web.yml` | 웹 이미지 빌드 → GHCR push → VM의 `frontend`만 교체 |

- `mysql`, `redis`, `caddy`는 CD 대상이 아니다. 최초 1회 띄운 뒤 그대로 둔다.
- DB 스키마는 백엔드 기동 시 Flyway가 적용한다.
- `VM_HOST` secret이 없으면 CD는 이미지 push까지만 하고 배포 단계는 건너뛴다.
- app(Expo)은 EAS로 빌드하므로 CD 대상이 아니다.

## GitHub 설정

**Settings → Secrets and variables → Actions**

| 종류 | 이름 | 설명 |
|---|---|---|
| Secret | `VM_HOST` | VM 공인 IP 또는 도메인 |
| Secret | `VM_USER` | SSH 사용자 |
| Secret | `VM_SSH_KEY` | SSH 개인키(전체 내용) |
| Secret | `VM_SSH_PORT` | 선택, 기본 22 |
| Secret | `SENTRY_AUTH_TOKEN` | 선택, 웹 소스맵 업로드용 |
| Variable | `NEXT_PUBLIC_API_BASE_URL` | 예: `https://<도메인>` (Caddy가 `/api/*`를 백엔드로 보냄) |
| Variable | `NEXT_PUBLIC_KAKAO_MAP_KEY` | 카카오 지도 키 |
| Variable | `NEXT_PUBLIC_SENTRY_DSN` | 선택 |

`NEXT_PUBLIC_*`는 빌드 시점에 웹 이미지에 들어간다. 값을 바꾸면 `CD Web`을 수동 실행(workflow_dispatch)해서 다시 빌드한다.

**Settings → Branches → `dev` 브랜치 보호 규칙**
- Require status checks to pass → `ci-result` 하나만 등록한다(건너뛴 job은 통과로 처리됨).

운영 비밀값(MySQL, JWT 등)은 GitHub에 넣지 않고 VM의 `.env`에만 둔다.

## VM 최초 세팅

1. Docker와 Docker Compose 플러그인을 설치하고, 방화벽에서 22, 80, 443 포트를 연다.
2. 파일을 복사한다.
   ```bash
   mkdir -p ~/jamkkanjeju && cd ~/jamkkanjeju
   # 이 폴더의 docker-compose.yml, Caddyfile, .env.example을 복사한 뒤
   cp .env.example .env   # 실제 값으로 채운다
   ```
3. GHCR 패키지가 private이면 로그인한다(`read:packages` 권한의 PAT).
   ```bash
   echo <PAT> | docker login ghcr.io -u <github-id> --password-stdin
   ```
4. 기동한다.
   ```bash
   docker compose up -d
   docker compose ps
   ```
5. GitHub에 `VM_HOST`, `VM_USER`, `VM_SSH_KEY` secret을 등록하면, 이후 `main` push부터 자동 배포된다.

## 롤백

```bash
cd ~/jamkkanjeju
sed -i "s/^BACKEND_TAG=.*/BACKEND_TAG=<이전 커밋 SHA>/" .env   # 웹은 FRONTEND_TAG
docker compose up -d backend
```
