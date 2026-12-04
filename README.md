# LOOP AI 2.0 · AI 기반 전공 학습 이력 관리 시스템

FastAPI, PostgreSQL, HTML/CSS/JavaScript로 구현한 **데이터베이스 실무 기말 프로젝트**입니다.

LOOP AI는 전공 학습을 지원하는 AI 학습 서비스로, **학습 주제 선택 → 학습 세션 생성 → AI 대화 → 문제 풀이 → 학습 기록 및 통계 조회**의 과정을 하나의 시스템으로 연결합니다.

학습 과정에서 발생하는 데이터는 관계형 데이터베이스에 저장되며, 프롬프트 A/B 실험 기능을 통해 서로 다른 지시 방식의 응답도 비교할 수 있습니다.

## 서비스 바로가기

- **[LOOP AI 웹사이트](https://loop-ai-db.onrender.com)**
- [API 서버 상태 확인](https://loop-ai-db.onrender.com/api/health)
- [FastAPI API 문서](https://loop-ai-db.onrender.com/docs)
- [GitHub Repository](https://github.com/seeun-jang/LOOP-AI-DB)

**배포 환경:** Render Web Service + Supabase PostgreSQL

> Render 무료 인스턴스는 일정 시간 사용하지 않으면 비활성 상태로 전환될 수 있어 첫 접속에 시간이 걸릴 수 있습니다. Supabase 무료 프로젝트도 비활성 기간에 따라 일시 중지될 수 있습니다.

로컬 개발 서버는 `http://127.0.0.1:8000`에서 실행할 수 있습니다. 이 주소는 서버를 실행한 컴퓨터에서만 접근할 수 있으며, 외부에서는 위의 Render 배포 주소를 사용합니다.

![LOOP AI 학습 화면](docs/screenshots-bw/03-learning-start.jpg)

## 1. 프로젝트 개요

| 구분 | 내용 |
|---|---|
| 프로젝트명 | LOOP AI 2.0 |
| 프로젝트 주제 | AI 기반 전공 학습 이력 관리 시스템 |
| 교과목 | 데이터베이스 실무 |
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| 클라우드 DB | Supabase |
| 웹 배포 | Render |
| 로컬 개발 DB | Docker + PostgreSQL 17 |
| AI 연동 | Demo Mode / Gemini API |
| 데이터베이스 구성 | 8개 테이블 |

### 주제 선정 이유

기존의 AI 학습 도구는 질문에 대한 답변을 제공하는 데 집중하는 경우가 많습니다. 그러나 학습자의 질문, 문제 풀이 결과, 학습 진행 상태가 데이터베이스에 체계적으로 기록된다면 학습 과정을 지속적으로 관리할 수 있습니다.

LOOP AI는 이러한 관점에서 **AI와의 상호작용을 실제 학습 데이터로 저장하고, 관계형 데이터베이스를 활용하여 조회·수정·분석할 수 있는 시스템**을 목표로 개발했습니다.

특히 회원, 학습 주제, 학습 세션, 메시지, 문제 풀이, 프롬프트 실험 등의 데이터를 관계형 구조로 설계하여 데이터 무결성과 확장성을 고려했습니다.

## 2. 주요 기능

| 기능 | 설명 |
|---|---|
| 회원 관리 | 회원가입, 로그인, 회원 정보 관리 |
| 학습 주제 선택 | 데이터베이스 등 전공 학습 주제 선택 |
| 학습 세션 관리 | 세션 생성, 제목·상태 수정, 기록 조회 및 삭제 |
| AI 학습 대화 | 학습 질문과 AI 응답 저장 |
| 문제 풀이 | 학습 문제 생성, 답안 제출, 채점 결과 기록 |
| 학습 통계 | 세션 수, 문제 제출 수, 정답률 조회 |
| 프롬프트 A/B 실험 | 동일 질문에 대한 서로 다른 지시 방식 비교 |
| 학습 이력 관리 | 이전 대화와 풀이 결과 재조회 |

**참고:** AI 기능은 설정된 실행 모드에 따라 동작합니다. 데모 모드에서는 사전에 정의된 학습 응답과 문제를 제공하며, Gemini 모드에서는 외부 생성형 AI API를 사용합니다.

## 3. 시스템 아키텍처

```text
                  사용자
                    │
                    ▼
          LOOP AI 웹 애플리케이션
          HTML / CSS / JavaScript
                    │
               HTTPS 요청
                    │
                    ▼
             FastAPI 서버
               Render 배포
                    │
          ┌─────────┴─────────┐
          │                   │
          ▼                   ▼
    PostgreSQL DB          AI Provider
       Supabase          Demo / Gemini
          │
          ▼
    회원 / 학습 세션
    메시지 / 학습 문제
    풀이 기록 / 실험 결과
```

### 클라우드 운영 구조

- **Render:** FastAPI 웹 서버 실행 및 정적 프런트엔드 제공
- **Supabase:** PostgreSQL 데이터베이스 호스팅
- **GitHub:** 소스코드 및 프로젝트 문서 관리
- **Gemini API:** 선택적으로 생성형 AI 기능 제공

현재 클라우드 DB와 웹 서버는 별도 서비스로 구성되어 있습니다.

Render 서버는 환경변수 `DATABASE_URL`을 통해 Supabase PostgreSQL에 연결하며, 데이터베이스 연결 시 Session pooler를 사용할 수 있습니다.

## 4. 데이터베이스 설계

LOOP AI의 데이터베이스는 **8개 테이블, 8개 기본키(PK), 7개 외래키(FK)**로 구성되어 있습니다.

### 주요 테이블

| 테이블 | 역할 |
|---|---|
| `users` | 회원 정보 |
| `topics` | 학습 주제 |
| `sessions` | 회원별 학습 세션 |
| `messages` | 사용자 및 AI 메시지 |
| `questions` | 학습 문제 |
| `attempts` | 문제 풀이 결과 |
| `prompt_experiments` | 프롬프트 실험 정보 |
| `experiment_results` | 프롬프트 실험 결과 |

### 데이터베이스 설계 문서

- [요구사항 명세](docs/requirements.md)
- [관계형 스키마](docs/relational_schema.md)
- [테이블 명세서](docs/table_spec.md)
- [설계 및 구현 조정 내역](docs/implementation_notes.md)

회원과 학습 세션은 1:N 관계이며, 학습 세션은 메시지, 문제 풀이 기록, 프롬프트 실험과 연결됩니다.

회원별 데이터 접근은 인증된 사용자를 기준으로 제한합니다.

공용 학습 주제는 SQL로 관리하며, 일반 회원에게 학습 주제를 임의로 변경하는 API는 제공하지 않습니다.

## 5. 프로젝트 폴더 구조

```text
LOOP-AI-DB/
│
├── backend/
│   ├── main.py
│   └── ...                # 인증, AI, DB 관련 모듈
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── favicon.svg
│
├── database/
│   ├── schema.sql
│   ├── seed.sql
│   └── queries.sql
│
├── docs/
│   ├── storyboard.md
│   ├── requirements.md
│   ├── relational_schema.md
│   ├── table_spec.md
│   ├── validation.md
│   └── screenshots-bw/
│
├── scripts/
├── tests/
├── compose.yaml
├── requirements.txt
├── requirements-dev.txt
├── .env.example
└── START_LOOP_AI.cmd
```

### 주요 구성 파일

| 파일 | 설명 |
|---|---|
| `backend/main.py` | FastAPI 애플리케이션 |
| `frontend/` | 사용자 인터페이스 |
| `database/schema.sql` | DB 테이블 및 제약조건 |
| `database/seed.sql` | 초기 데이터 |
| `database/queries.sql` | SQL CRUD 검증 |
| `docs/storyboard.md` | 주요 화면 및 실행 흐름 |
| `compose.yaml` | 로컬 PostgreSQL 실행 구성 |
| `START_LOOP_AI.cmd` | Windows 로컬 실행 보조 파일 |

프로젝트의 최신 화면 설명은 [스토리보드](docs/storyboard.md)와 [스크린샷](docs/screenshots-bw/)에서 확인할 수 있습니다.

## 6. 실행 방법

### 방법 A. 배포된 웹사이트 이용

별도의 Python, Docker, PostgreSQL 설치 없이 웹브라우저에서 접속할 수 있습니다.

**[LOOP AI 실행하기](https://loop-ai-db.onrender.com)**

웹사이트에서 제공하는 회원가입 또는 시연 로그인 기능을 통해 학습 서비스를 이용할 수 있습니다.

공개 시연 환경에서는 실제 개인정보 대신 테스트 데이터를 사용해 주세요.

### 방법 B. Windows 로컬 실행

**준비물**

- Python 3.12 이상
- Git
- Docker Desktop (Linux containers 모드)

저장소를 다운로드하거나 다음 명령으로 복제합니다.

```powershell
git clone https://github.com/seeun-jang/LOOP-AI-DB.git
cd LOOP-AI-DB
```

가상환경을 생성하고 의존성을 설치합니다.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

환경 설정 파일을 생성합니다.

```powershell
.venv\Scripts\python.exe scripts/setup_env.py
```

Docker Desktop을 실행한 뒤 PostgreSQL 컨테이너를 시작합니다.

```powershell
docker compose up -d --wait
```

FastAPI 서버를 실행합니다.

```powershell
.venv\Scripts\python.exe -m uvicorn backend.main:create_app --factory --host 127.0.0.1 --port 8000
```

브라우저에서 다음 주소를 엽니다.

- 웹 화면: http://127.0.0.1:8000
- API 문서: http://127.0.0.1:8000/docs
- 서버 상태: http://127.0.0.1:8000/api/health

Windows에서는 `START_LOOP_AI.cmd`를 이용한 실행 방식도 제공합니다.

처음 실행 시 패키지 설치와 DB 초기화에 인터넷 연결이 필요할 수 있습니다. 시작 스크립트는 기존 환경 설정을 보존하도록 구성되어 있습니다.

macOS/Linux에서는 가상환경 실행 경로를 `.venv/bin/python`으로 변경합니다.

서버 종료는 `Ctrl+C`, 로컬 Docker DB 정지는 `docker compose stop`입니다.

### 방법 C. 기존 Supabase PostgreSQL 사용

로컬 Docker 데이터베이스 대신 Supabase PostgreSQL을 사용할 수도 있습니다.

이 경우 로컬 환경변수 `DATABASE_URL`을 Supabase 연결 주소로 설정합니다.

```env
DATABASE_URL=postgresql://...
```

위 값은 설명용 예시입니다. 실제 접속 주소와 DB 암호는 각자의 `.env`에만 설정해야 합니다.

Supabase 환경에서는 클라우드 데이터베이스가 이미 구성되어 있다면 `docker compose up`을 실행할 필요가 없습니다.

**주의:** 데이터베이스가 비어 있는 경우 SQL 스키마를 먼저 적용해야 합니다. 서버는 기존 테이블을 자동으로 생성하거나 임의로 변경하지 않습니다.

## 7. Render 배포 설정

LOOP AI는 GitHub 저장소와 연결된 Render Web Service에서 실행됩니다.

### 배포 구성

| 항목 | 설정 |
|---|---|
| Hosting | Render Web Service |
| Runtime | Python |
| Branch | `main` |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn backend.main:create_app --factory --host 0.0.0.0 --port $PORT` |
| Database | Supabase PostgreSQL |

### 주요 환경변수

| 환경변수 | 용도 |
|---|---|
| `DATABASE_URL` | Supabase PostgreSQL 연결 주소 |
| `JWT_SECRET` | 인증 토큰 서명 키 |
| `AI_PROVIDER` | `demo` 또는 `gemini` |
| `GEMINI_API_KEY` | Gemini API 인증 키 |
| `GEMINI_MODEL` | Gemini 모델 식별자 |
| `AI_TIMEOUT_SECONDS` | AI API 응답 제한 시간(기본 90초, 최대 120초) |
| `GEMINI_MAX_OUTPUT_TOKENS` | 응답 최대 토큰(기본 8192, 사고 토큰 포함) |
| `GEMINI_THINKING_LEVEL` | 사고 깊이 `MINIMAL`/`LOW`/`MEDIUM`/`HIGH`(기본 `LOW`, 빠른 응답). 빈 값이면 모델 기본값. 지원하지 않는 모델은 자동으로 기본값 사용 |
| `AI_REQUESTS_PER_MINUTE` | 회원 1명당 분당 AI 호출 수 제한(기본 12) |
| `ACCESS_TOKEN_MINUTES` | 인증 토큰 만료 시간 |

**보안상 실제 환경변수 값은 GitHub에 업로드하지 않습니다.**

특히 `DATABASE_URL`, 데이터베이스 비밀번호, `JWT_SECRET`, `GEMINI_API_KEY`는 Render 환경변수에서 별도로 관리해야 합니다.

Supabase와 연결할 때는 배포 환경의 네트워크 지원 여부를 고려해야 합니다. IPv4 연결이 필요한 환경에서는 Supabase의 **Session pooler** 연결 문자열을 사용할 수 있습니다.

## 8. AI 실행 모드

### Demo Mode

```env
AI_PROVIDER=demo
```

외부 AI API 키 없이 실행 가능한 데모 모드입니다.

- 주제별 고정 개념 설명
- 단답형 연습문제 제공
- 공백·대소문자 정규화 기반 정답 채점
- 학습 세션과 풀이 결과 DB 저장
- 화면과 저장된 응답에 데모 모드 표시

이 모드는 **실제 생성형 AI가 자유 대화를 수행하거나 프롬프트 A/B 효과를 검증하는 환경이 아닙니다.**

### Gemini Mode

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=실제_API_키
GEMINI_MODEL=사용_가능한_모델_ID
```

Gemini API를 이용하여 다음 기능을 수행합니다.

- 이전 대화를 기억하는 자유 학습 대화(최근 메시지 16개 + 새 질문, 메시지당 4,000자까지 전송)
- AI 답변 아래 학습 보조 버튼: 더 쉽게 설명하기 · 예시 보여주기 · 핵심 내용 요약하기 · 연습문제 만들기 · 이어서 질문하기
- 대화 내용을 반영한 연습문제 생성(같은 세션의 이전 문제와 중복 방지)
- 의미 기반 답안 채점과 오답 이유·올바른 개념 피드백
- 프롬프트 A/B 실제 응답 생성(두 요청 병렬 실행)

문제 생성과 채점은 `responseMimeType=application/json` + `responseJsonSchema`로 구조화 응답을 요청하고, 서버에서 Pydantic으로 다시 검증합니다. 형식이 맞지 않으면 저장하지 않고 `[GEMINI_FORMAT]` 오류를 반환합니다.

#### 모델 ID 확인 (근거 없이 하드코딩하지 않음)

모델 ID는 코드에 고정하지 않고 `GEMINI_MODEL` 환경변수로만 지정합니다. 사용할 키로 실제 사용 가능한 모델을 공식 API(`models.list`)에서 확인하세요.

```bash
# .env 또는 환경변수의 GEMINI_API_KEY 사용, 키는 출력하지 않음
python scripts/check_gemini.py                                  # generateContent 지원 모델 목록
python scripts/check_gemini.py --model <모델ID>                 # 특정 모델 사용 가능 여부(무료 메타데이터 호출)
python scripts/check_gemini.py --model <모델ID> --generate      # 실제 생성 1회(할당량 사용)
```

2026년 12월 기준 공식 모델 문서는 신규 프로젝트에 `gemini-3.8-flash` 또는 `gemini-3.5-flash-lite`를 권장하며, `gemini-2.0-flash`·`gemini-2.0-flash-lite`·`gemini-3-pro-preview` 등은 종료(Shut down)되었습니다. 종료된 ID를 쓰면 `[GEMINI_MODEL_NOT_FOUND]` 오류가 납니다. 모델 목록은 바뀌므로 위 스크립트 결과를 우선합니다.

#### 오류 진단

Gemini 요청이 실패하면 데모 응답으로 바꾸지 않고, 관련 DB 작업을 롤백한 뒤 원인 코드를 화면과 Render Logs에 남깁니다(키·질문 본문은 기록하지 않음).

| 코드 | 의미 / 조치 |
|---|---|
| `GEMINI_KEY_INVALID` | 키가 틀리거나 만료됨 → `GEMINI_API_KEY` 재발급·재입력 |
| `GEMINI_MODEL_NOT_FOUND` | 모델 ID 오타·종료 → `check_gemini.py`로 확인 후 `GEMINI_MODEL` 수정 |
| `GEMINI_PERMISSION` | 키 프로젝트에서 API 비활성·키 제한 |
| `GEMINI_QUOTA` | 분당 요청·무료 할당량 초과 → 잠시 후 재시도 |
| `GEMINI_BAD_REQUEST` | 요청 설정 거부(Google 오류 문구가 함께 표시됨) |
| `GEMINI_TRUNCATED` | 출력 한도 도달 → `GEMINI_MAX_OUTPUT_TOKENS` 증가 또는 사고 수준 낮춤 |
| `GEMINI_BLOCKED` | 안전 정책 등으로 응답 중단 |
| `AI_TIMEOUT` | `AI_TIMEOUT_SECONDS` 초과 → `GEMINI_THINKING_LEVEL=LOW`(또는 `MINIMAL`) 확인, 더 빠른 Flash-Lite 모델 고려 |
| `GEMINI_FORMAT` | 문제·채점 JSON 형식 불일치 |

로그인 후 화면 오른쪽 위 배지가 `/api/ai/status`(모델 메타데이터 조회, 생성 비용 없음)로 키·모델을 확인해 `Gemini 설정 확인 필요`를 표시합니다.

프롬프트 A/B 실험은 두 응답이 모두 성공한 경우에만 실험 1건과 결과 2건을 저장하도록 설계했습니다.

비용 관리를 위해 회원 1명당 분당 AI 호출 수(`AI_REQUESTS_PER_MINUTE`)를 제한하고, 전송 문맥 길이와 출력 토큰을 제한합니다. 이 제한은 단일 서버 프로세스 메모리 기준입니다.

Gemini 모드에서는 질문과 필요한 대화 문맥이 외부 Gemini API로 전송되므로 실제 개인정보나 기밀자료를 입력하지 않아야 합니다.

## 9. SQL 파일 구성 및 실행

### `schema.sql`

- 8개 테이블 생성
- 기본키 및 외래키 설정
- 데이터 무결성 제약조건 구성

### `seed.sql`

- 학습 및 시연용 초기 데이터 구성
- 기존 데이터의 비밀번호와 기록 보존
- 재실행을 고려한 초기 데이터 처리

### `queries.sql`

- 데이터 조회
- 데이터 등록
- 데이터 수정
- 데이터 삭제
- 관련 테이블 JOIN
- 트랜잭션 검증

SQL 실습은 마지막에 `ROLLBACK`하여 원본 데이터를 보존하도록 구성했습니다.

### 로컬 PostgreSQL에서 SQL 실행

```powershell
psql -v ON_ERROR_STOP=1 -d loop_ai -f database/schema.sql
psql -v ON_ERROR_STOP=1 -d loop_ai -f database/seed.sql
psql -v ON_ERROR_STOP=1 -d loop_ai -f database/queries.sql
```

Docker 환경에서는 다음과 같이 실행할 수 있습니다.

```powershell
docker compose cp database/queries.sql db:/tmp/loop-queries.sql
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -f /tmp/loop-queries.sql'
```

`schema.sql`은 새로운 데이터베이스의 초기 구축에 사용합니다.

**기존 Supabase 운영 DB에는 초기화 SQL을 무조건 재실행하지 않아야 합니다.** 운영 데이터베이스의 구조를 변경할 때는 백업과 별도 마이그레이션 절차가 필요합니다.

## 10. 프로젝트 시연 시나리오

**1단계 — 회원 로그인 및 학습 시작**

시연 계정으로 로그인하거나 회원가입한 뒤, 데이터베이스 학습 주제를 선택하고 세션을 생성합니다.

**2단계 — AI 학습 대화**

‘기본키와 외래키의 차이를 설명해줘’라는 질문을 입력합니다. 사용자 메시지와 AI 응답이 데이터베이스에 저장되는지 확인합니다.

**3단계 — 연습문제 풀이**

문제를 생성한 뒤 오답과 정답을 차례로 제출합니다. 각각의 제출 답안과 채점 결과가 저장되는지 확인합니다.

**4단계 — 학습 이력 수정**

세션 제목을 변경하고 상태를 완료로 수정합니다. 페이지를 새로고침한 뒤에도 기록이 유지되는지 확인합니다.

**5단계 — 학습 통계 확인**

세션 수, 문제 제출 수, 정답률 등의 통계를 확인합니다.

**6단계 — 프롬프트 A/B 실험**

같은 질문에 서로 다른 지시문을 적용하고 응답 결과를 비교합니다. 데모 모드와 Gemini 모드의 기능 차이를 구분하여 시연합니다.

**7단계 — 데이터 접근 권한 확인**

다른 회원으로 로그인하여 이전 회원의 학습 기록이 표시되지 않는지 확인합니다. 삭제 기능은 별도의 테스트 데이터로 검증합니다.

시연 흐름과 실제 화면은 [스토리보드](docs/storyboard.md)를 참고할 수 있습니다.

## 11. 테스트 및 검증

로컬 개발 환경에서 테스트 의존성을 설치한 뒤 검증을 수행할 수 있습니다.

```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe -m pytest -q --tb=short
```

검증에 사용한 의존성 버전은 `requirements-dev.lock.txt`를 참고할 수 있습니다.

통합 테스트는 별도의 `loop_test_*` 스키마를 생성하여 데이터를 처리한 뒤 제거하도록 구성되어 있습니다.

테스트 DB 계정에는 `CREATE SCHEMA` 권한이 필요하며, 테스트 실행 시 운영용 Supabase 데이터베이스를 사용하지 않도록 주의해야 합니다.

실제 수행한 테스트 범위와 제한 사항은 [검증 결과 문서](docs/validation.md)에 기록했습니다.

**Render 배포 성공과 모든 기능의 정상 작동은 별개이므로**, 실제 서비스의 로그인·CRUD·AI 모드별 동작은 배포 환경에서 개별적으로 확인해야 합니다.

## 12. 보안 설계

LOOP AI는 다음 보안 요소를 적용하도록 설계했습니다.

- Argon2id 기반 비밀번호 해시
- HS256 서명 토큰 및 만료 검증
- 로그인 회원 기준 학습 기록 소유권 검사
- SQL 매개변수 바인딩을 통한 SQL Injection 방어
- 프런트엔드의 사용자 입력 텍스트 안전한 표시
- API 키와 데이터베이스 비밀번호의 환경변수 관리
- 회원별 학습 기록 접근 분리
- 인증·가입 요청에 대한 기본적인 요청 횟수 제한

인증 토큰은 브라우저의 `sessionStorage`를 사용합니다.

일반 로그아웃 시 해당 탭의 토큰이 삭제되며, 비밀번호 변경 및 회원 탈퇴 시 기존 토큰을 무효화하도록 구성되어 있습니다.

서버는 `frontend/` 디렉터리만 정적 파일로 제공하며, `.env`, 데이터베이스 SQL 파일, 개발 로그 등의 비공개 파일을 웹으로 직접 제공하지 않습니다.

**공개 배포 시 추가 고려 사항**

- 시연 계정 및 테스트 데이터 관리
- API 사용량과 요금 제한
- 최소 권한 DB 계정 사용
- 데이터베이스 백업 정책
- 외부 API 키 노출 방지
- 분산 환경에 적합한 Rate Limiting
- Supabase 및 Render 서비스 상태 모니터링

## 13. 문제 해결

| 증상 | 확인 사항 |
|---|---|
| Render에서 배포 실패 | Deploys 및 Logs에서 오류 확인 |
| Render에서 DB 연결 실패 | `DATABASE_URL`, Supabase 상태, Session pooler 연결 확인 |
| 첫 접속이 느림 | Render Free 인스턴스 비활성 상태 여부 확인 |
| 데이터베이스 연결 불가 | Supabase 프로젝트가 Paused 상태인지 확인 |
| `127.0.0.1:8000` 접속 불가 | 로컬 FastAPI 서버 실행 여부 확인 |
| Docker 연결 오류 | Docker Desktop 및 Linux containers 모드 확인 |
| 포트 5433 사용 중 | `POSTGRES_PORT`, `DATABASE_URL` 설정 확인 |
| DB 인증 실패 | 현재 DB 계정 및 비밀번호 일치 여부 확인 |
| 테이블 없음 | SQL 스키마 생성 여부 확인 |
| AI 응답 502/504 | 화면의 `[코드]`와 8장 오류 진단 표 확인, Render Logs의 `Gemini failure` 줄 확인 |
| 화면에 `데모 모드` 표시 | Render 환경변수 `AI_PROVIDER=gemini` 설정 후 재배포 |

기존 Docker 데이터 볼륨에 저장된 DB 비밀번호는 `.env` 파일만 변경한다고 자동으로 변경되지 않습니다.

문제를 해결하기 위해 운영 데이터나 Docker 볼륨을 임의로 삭제하지 않아야 합니다.

## 14. 프로젝트 문서

| 문서 | 설명 |
|---|---|
| [요구사항 명세](docs/requirements.md) | 기능 및 데이터 요구사항 |
| [관계형 스키마](docs/relational_schema.md) | 테이블 관계 및 키 구조 |
| [테이블 명세서](docs/table_spec.md) | 속성과 제약조건 |
| [설계 조정 내역](docs/implementation_notes.md) | 설계와 구현의 차이 |
| [스토리보드](docs/storyboard.md) | 주요 화면과 시연 흐름 |
| [검증 결과](docs/validation.md) | 테스트 및 검증 기록 |

`docs/reports/`에는 프로젝트 보고서 자료를 보관하며, 최신 실행 화면은 스토리보드와 스크린샷 디렉터리에서 확인할 수 있습니다.

## 15. 참고 자료

- [FastAPI 공식 문서](https://fastapi.tiangolo.com/)
- [PostgreSQL 공식 문서](https://www.postgresql.org/docs/)
- [Supabase 공식 문서](https://supabase.com/docs)
- [Render 공식 문서](https://render.com/docs)
- [Gemini API 공식 문서](https://ai.google.dev/gemini-api/docs)

---

**LOOP AI — 질문에서 이해까지, 배움을 연결하다.**

AI를 활용한 학습 경험을 관계형 데이터베이스에 기록하고, 학습 이력과 문제 풀이 결과를 지속적으로 관리할 수 있는 시스템을 구현했습니다.
