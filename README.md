# Hanpla Chart

> 국내·미국 주식, 암호화폐, 김치 프리미엄, 매크로 지표를 **로그인 없이 한 화면에서 실시간으로 모니터링·비교**하는 초경량 멀티-에셋 금융 터미널 대시보드

[![Live Demo](https://img.shields.io/badge/Live%20Demo-hanpla--chart.vercel.app-E5A93C?style=flat-square)](https://hanpla-chart.vercel.app/)
[![Region](https://img.shields.io/badge/Vercel%20Region-icn1%20(Seoul)-111216?style=flat-square)](./vercel.json)
[![Next.js](https://img.shields.io/badge/Next.js-16.5.3-000000?style=flat-square)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0.3%20strict-3178C6?style=flat-square)](https://www.typescriptlang.org/)

- **배포 URL:** [https://hanpla-chart.vercel.app/](https://hanpla-chart.vercel.app/) (`icn1` 서울 리전 배포)
- **상세 검증 자료:** [성능 계측 및 QA 리포트](./docs/performance-report.md)

---

## 핵심 기술 스택 (`package.json` 기준)

- **Framework & UI:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `6.0.3` (`strict: true`), Tailwind CSS `v4.3.5`, Radix UI (`dialog`, `tabs`, `tooltip`, `slot`), Lucide React
- **Charts & Visualization:** TradingView `lightweight-charts` `5.4.0`, 자체 구현 Squarified Treemap (`src/features/market/lib/treemap-layout.ts`)
- **State & Data:** Zustand `5.1.0`, TanStack Query `5.108.7`, Zod `4.6.7`, `big.js` `7.0.1`, `yahoo-finance2` `4.0.6`
- **Architecture Enforcement:** ESLint `10.17.0` + `eslint-plugin-boundaries` `7.4.5`

---

## 주요 기능

모든 종목은 자산군 충돌을 방지하기 위해 통합 심볼 규격 **`{MARKET}-{CODE}`**(`CRYPTO-BTC`, `US-NVDA`, `KR-005930`)를 사용한다. 개인화 설정(관심종목, 색상 테마, 알림)은 Zod 스키마 검증을 거쳐 `localStorage`에 안전하게 영속화된다.

### Phase 1: MVP

- **상단 매크로 전광판 (`MacroTickerBar`):** USD/KRW 환율(`KRW=X`, 김치 프리미엄 계산 환율과 동기화), NASDAQ(`^IXIC`), S&P 500(`^GSPC`), KOSPI(`^KS11`), BTC 도미넌스(CoinGecko), 공포·탐욕 지수(Alternative.me) 6종을 `Promise.allSettled` 기반 개별 장애 격리로 노출
- **통합 실시간 시세 테이블 & 김치 프리미엄 (`/`):** `관심종목` / `전체` / `코인`(업비트 KRW 상위 40개) / `미국 주식`(25개) / `국내 주식`(25개) 탭 전환, 실시간 틱 플래시(300ms), 정렬·인라인 필터, 김치 프리미엄 호버 상세 툴팁(업비트 원화가·바이낸스 USDT가·환율·차액)
- **종목 상세 분석 뷰 (`/asset/[symbol]`):**
  - `lightweight-charts` 캔들차트 + 거래량 히스토그램 + `MA5` / `MA20` / `MA60` 토글 + 좌측 스크롤 과거 캔들 백필
  - 코인: 실시간 호가창(Depth Bar + 최우선 스프레드) & 최근 40건 체결 스트림
  - 국내·미국 주식: 장 상태 배지, 시가총액, 52주 범위, 기간별 수익률 스냅샷 패널
- **글로벌 종목 검색 (`⌘K` / `/`) & 테마 토글:** 단축키 검색 다이얼로그, 한국형(상승 빨강/하락 파랑) ↔ 글로벌형(상승 초록/하락 빨강) 색상 컨벤션 즉시 전환, 실시간 WebSocket 연결 상태 배지

### Phase 2: 차별화 기능

- **이종 자산 수익률(%) 오버레이 비교 (`/compare`):** 코인·미국·국내 주식 혼합 **2~5개** 선택, 프리셋 제공, `1W` / `1M` / `3M` / `6M` / `YTD` / `1Y` 기간 선택, **0% 정규화 멀티 라인 차트**, 기간 수익률·최고 수익률·최대 낙폭(MDD) 비교 테이블, URL 쿼리 동기화로 링크 공유 지원
- **실시간 마켓 히트맵 (Squarified Treemap):** 대시보드 내 접기/펼치기 미니 히트맵 + 전체 화면 확대 모달, 거래대금(코인)·시가총액(주식, 미제공 시 거래대금 폴백) 비례 면적, WCAG AA 명암비(`>= 5.0:1`)를 만족하는 색상 단계
- **목표가 도달 브라우저 알림:** 최대 `20개` 등록(`>=` / `<=`), 클라이언트 알림 엔진이 실시간 스토어(코인 WS)와 휴장 완화 폴링(주식)을 구독해 최초 도달 시 1회 트리거(`triggered` 전환), OS Web Notification API + 앱 내 토스트 배너 + 선택적 Web Audio 비프음 지원

---

## 시스템 아키텍처

```mermaid
flowchart LR
  subgraph Client["Browser Client (React 19 / Next.js App Router)"]
    UI["Pages & Features (/, /asset, /compare)"]
    WS["WebSocketManager (150ms / 2000ms Batch)"]
    Store["Zustand Realtime Store (Ring Buffer 40)"]
    RQ["TanStack Query (30s Active / 5m Closed)"]
    LS["localStorage (Zod-validated Watchlist / Alerts)"]
  end

  subgraph BFF["Next.js BFF Route Handlers (Vercel icn1)"]
    API["/api/macro, /api/market/*, /api/assets/*, /api/compare"]
    Cache["ServerTtlCache (TTL + Singleflight + Stale Fallback)"]
    Norm["Domain Normalizer (UnifiedQuote / big.js / Date Union)"]
  end

  subgraph External["External Public Data Sources"]
    UpbitWS["Upbit WebSocket (Ticker / Orderbook / Trade)"]
    BinanceWS["Binance WebSocket (!miniTicker@arr)"]
    UpbitREST["Upbit REST API"]
    BinanceREST["Binance REST API"]
    Yahoo["Yahoo Finance (yahoo-finance2)"]
    CG["CoinGecko Global & Alternative.me FNG"]
  end

  UpbitWS -->|"Binary/JSON Stream"| WS
  BinanceWS -->|"USDT MiniTicker Stream"| WS
  WS -->|"Batched Commits"| Store
  Store -->|"Symbol-scoped Selector"| UI
  RQ -->|"Initial Snapshot / Polling"| API
  RQ -->|"Hydrate"| Store
  LS <-->|"Client Persistence"| UI

  API --> Cache
  Cache --> Norm
  Norm --> UpbitREST
  Norm --> BinanceREST
  Norm --> Yahoo
  Norm --> CG
```

---

## Feature-Sliced 아키텍처 & ESLint 경계 강제

`src/app/`은 얇은 라우팅·조립 레이어로 유지하고, 모든 도메인 로직을 `src/features/<feature>/`로 수직 분리한다. 레이어 위반을 코드 리뷰에만 맡기지 않고 `eslint.config.mjs`의 `eslint-plugin-boundaries`(`boundaries/dependencies: "error"`, `default: "disallow"`)로 CI/로컬 린트 단계에서 자동 차단한다.

### 허용 의존성 방향

```text
src/app/  ──▶  src/features/*  ──▶  src/components/  ──▶  src/hooks/  ──▶  src/lib/
```

| 출발 레이어 (`from`) | 허용 대상 (`allow`) | 차단 사례 (`eslint --stdin` 검증 완료) |
| :--- | :--- | :--- |
| `src/app/` | `app`, `feature`, `components`, `hooks`, `lib` | - |
| `src/features/<A>/` | 동일 `<A>`, `components`, `hooks`, `lib` | `features/market` → `@/features/alerts` (**차단, exit 1**) |
| `src/components/` | `components`, `hooks`, `lib` | `components/common` → `@/features/market` (**차단, exit 1**) |
| `src/hooks/` | `hooks`, `lib` | 상위 레이어(`features`, `app`, `components`) 역참조 차단 |
| `src/lib/` | `lib` | `lib/market` → `@/components/ui/button` (**차단, exit 1**) |

- **교차 Feature 격리:** `features/alerts`와 `features/market` 같은 서로 다른 Feature는 `src/app/layout.tsx`의 `ReactNode` 슬롯으로만 조합하며, 공유 스토어·스키마(`src/lib/alerts/`, `src/lib/market/`, `src/lib/preferences/`)는 하위 `src/lib/`로 승격한다.
- **Barrel File(`index.ts`) 금지:** 모든 디렉토리에서 재export용 `index.ts`를 생성하지 않고 원본 모듈 경로를 직접 import하여 RSC(`"use client"` / `import "server-only"`) 경계 혼입과 번들 비대화를 방지한다.

---

## 핵심 엔지니어링 & 트러블슈팅 케이스 스터디

### 1. 초고빈도 WebSocket 배치 렌더링, Selector 격리 및 비동기 디코딩 레이스 가드
- **문제:** 업비트·바이낸스 실시간 틱마다 즉시 React 상태를 갱신하면 90행 전체 테이블 리렌더로 메인 스레드 병목이 발생하며, 비동기 `Blob` 페이로드 디코딩 도중 구독을 해제하면 잔여 프레임이 스토어에 다시 적재되어 장시간 세션 메모리가 누적된다.
- **해결 전략:**
  - `src/lib/market/ws-manager.ts`: Mutable `Map` 버퍼에 틱을 병합한 뒤 가시 탭 **`150ms`**, 백그라운드 탭 **`2,000ms`** 주기로 일괄 커밋. Watchdog(Upbit `15s` / Binance `20s`) + 지수 백오프(`1s → 30s`, jitter `0~500ms`) + 바이낸스 엔드포인트 로테이션 적용
  - `src/features/market/components/market-row.tsx`: `React.memo` + `useRealtimeQuoteStore((s) => s.quotes[symbol])` 심볼 단위 구독으로 테이블 리렌더를 차단
  - `src/lib/market/realtime-store.ts`: 체결 링 버퍼를 `40건`으로 제한하고, 구독 해제 시 `clearOrderbook` / `clearTrades` 정리 및 `handleUpbitMessage` 내부 참조 카운트 가드로 비동기 레이스 차단(`b89716a`)
- **검증 결과:**
  - **수리 모델(40개 심볼, 100 ticks/sec × 10s = 1,000건):** 스토어 커밋 `1,000 → 66 (-93.4%)` / 백그라운드 `5 (-99.5%)`, 테이블 리렌더 `0회`, 행 리렌더 `40,000 → ~836 (~97.9% 감소)`
  - **브라우저 실측(`1440×900`):** 90행 테이블 `3.655초` 관찰 중 `11/90`행 부분 갱신, `tbody` 행 수 `90` 고정, 콘솔 에러 `0건`

### 2. 이종 자산 거래일 불일치 정렬 & `lightweight-charts` v5 라이브 리사이즈
- **문제:** 365일 24시간 거래되는 코인과 주말·공휴일이 다른 국내/미국 주식의 일봉 날짜가 어긋나 선형 차트가 끊기며, QA 중 뷰포트 축소 시 `lightweight-charts` v5에서 `chart.applyOptions({ width, height })`가 내부 `_internal_resize()`를 호출하지 않아 캔버스가 축소되지 않는 버그가 확인됐다.
- **해결 전략:**
  - `src/features/compare/lib/normalize-returns.ts`: UTC 기준 날짜 합집합(`unionDates`) 캘린더를 생성하고 휴장일은 직전 종가로 **Forward-Fill**(`isCarryForward` 플래그 표시)한 뒤, `big.js`로 기준일 대비 누적 수익률(%)과 최대 낙폭(MDD)을 정밀 계산
  - `candle-chart.tsx` / `compare-chart.tsx`: `ResizeObserver` 콜백을 **`chart.resize(Math.floor(width), Math.floor(height))`** 호출로 교체하고 래퍼를 `overflow-hidden` / `absolute inset-0`로 고정(`cd886a9`, `8bea1fb`, `4eaa931`, `eae6a78`)
- **검증 결과:** 새로고침 없는 라이브 뷰포트 축소 시 `/compare` 차트 폭 `1326px → 650px`(`1440→768`), `/asset/CRYPTO-BTC` `958px → 262px`(`1440→375`), 가로 페이지 오버플로 `0px`

### 3. `big.js` 기반 김치 프리미엄·저가 코인 정밀도 제어
- **문제:** 자바스크립트 기본 IEEE-754 부동소수점 연산은 저가 알트코인 호가 차감(`0.00001426 - 0.00001425`), 김치 프리미엄, 반올림(`1.005`) 등에서 미세 오차를 유발한다.
- **해결 전략:** `src/lib/math/decimal.ts`에서 `big.js` 기반 `toBig`, `calculateChange`, `calculateChangeRate`, `calculateKimchiPremium`, `calculateNormalizedReturn`, `calculateSpread`를 단일 모듈로 제공하고, `Big.roundHalfUp`으로 일관되게 반올림한다.
- **검증 결과 (CLI):** `0.00001426 - 0.00001425` → `0.00000001`(기본 JS: `9.999999999999904e-9`), `1.005` 반올림 → `1.01`(기본 JS: `1`), 김치 프리미엄 → `2.74%`(오차 0건)

### 4. Next.js BFF TTL 캐시 + Singleflight + Stale 폴백 & 휴장 폴링 완화
- **문제:** 무료 공개 API(Yahoo Finance, CoinGecko 등)는 호출 한도와 응답 지연이 크며, 캐시 만료 시 다중 동시 요청이 몰리면 Cache Stampede 및 `429` 오류가 발생한다. 또한 주말·장 마감 시간대에도 30초 간격 폴링은 불필요한 서버 호출을 만든다.
- **해결 전략:**
  - `src/lib/cache/server-ttl-cache.ts`: `globalThis` 기반 `ServerTtlCache`에 소스별 TTL(`10s~10m`), **`inFlight` Map 기반 Singleflight 병합**, 업스트림 장애 시 직전 캐시를 반환하는 Stale 폴백(최대 30분~24시간) 구현
  - `src/lib/market/polling.ts`: 모든 미국·국내 주식이 `marketSession === "closed"`일 때 `30s` 폴링을 **`5m`** 주기로 자동 완화(`cead55f`, `58b5821`, `631cb78`)
- **검증 결과:** Warm 응답 평균 `2.05~4.31 ms` (**최대 -99.83%** 지연 단축), 429/4xx+ 오류 `0건`, 10건 동시 Cold 요청 **90% 업스트림 병합(`10 → 1`)**, 휴장 시간대 주식 폴링 요청 **-90%** 절감

---

## 성능 계측 & QA 요약

> 실측치와 수리 모델, 로컬 DevTools 수동 검증 항목의 전체 상세 내역은 [docs/performance-report.md](./docs/performance-report.md)에서 확인할 수 있다.

| 검증 항목 | 결과 요약 | 구분 |
| :--- | :--- | :--- |
| BFF Warm 평균 응답 (`6`개 엔드포인트) | **`2.05 ~ 4.31 ms`** (Cold 대비 `-91.89% ~ -99.83%`, Hit율 `95.0%`) | 실측 (`next start`) |
| Singleflight 동시 요청 병합 (`10x`) | **`distinct updatedAt = 1`** (업스트림 호출 **-90%**) | 실측 (`Promise.all`) |
| 외부 API Rate Limit 오류 (`429`/4xx+) | **`0건`** | 실측 |
| WS 배치 렌더링 (`150ms` / `2,000ms`) | 스토어 커밋 **`-93.4%`** (백그라운드 **`-99.5%`**), 행 리렌더 **`~-97.9%`** | 수리 모델 |
| 휴장 시간대 주식 폴링 완화 | `30s` (`120 req/hr`) → `5m` (`12 req/hr`, **`-90%`**) | 구현·정적 산출 |
| 금융 수치 정밀도 (`big.js`) | 저가 코인·소수 덧셈·반올림·김프 검증 **IEEE-754 오차 0건** | 실측 (CLI) |
| ESLint 아키텍처 경계 강제 | 교차 Feature·역방향·하위→UI 위반 **3/3 차단 (`exit 1`)** | 실측 (`eslint --stdin`) |
| 반응형 브라우저 QA (`1440`/`768`/`375`) | 4개 라우트 전체 **콘솔 에러 0건, 가로 오버플로 0px** | 실측 (자동 QA) |

---

## 로컬 실행 및 검증 명령어

별도의 유료 API 키나 `.env` 설정 없이 공개 엔드포인트만으로 바로 실행할 수 있다.

```bash
# 의존성 설치
pnpm install

# 로컬 개발 서버 실행 (http://localhost:3000)
pnpm dev

# 타입 체크 & ESLint (아키텍처 경계 검증 포함)
pnpm typecheck
pnpm lint

# 프로덕션 빌드 및 실행
pnpm build
pnpm start
```

---

## 면책 고지 (Disclaimer)

본 서비스의 시세 및 지표는 참고용이며 지연 또는 오차가 발생할 수 있고 투자 권유가 아닙니다. 일부 소형 알트코인은 외부 거래소 간 티커 충돌 또는 유동성 괴리로 인해 비정상적인 김치 프리미엄 수치가 표시될 수 있으며, 목표가 알림은 무로그인 클라이언트 기반으로 동작하므로 **브라우저 탭이 열려 있는 동안**에만 작동합니다.
