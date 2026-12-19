# Hanpla Chart 성능 계측 및 QA 리포트

> **대상 서비스:** [https://hanpla-chart.vercel.app/](https://hanpla-chart.vercel.app/)  
> **배포 리전:** Vercel `icn1` (서울, `vercel.json`)  
> **작성 기준일:** 2026-12-19

본 문서는 `hanpla-chart`의 정량적 성능 계측 결과, 아키텍처 경계 검증, 크로스 뷰포트 QA 내역 및 발견·해결한 결함을 기록한다. **사실과 추정을 혼동하지 않기 위해** 모든 항목을 다음 세 가지 범주로 명확히 구분한다.

- **실측 (Measured):** 프로덕션 빌드 서버(`next start`) 대상 CLI 벤치마크, 동시성 요청 테스트, 정밀 연산 CLI 검증, ESLint 경계 검증, 브라우저 자동 QA 관찰 결과
- **수리 모델 (Analytical Model):** 코드에 구현된 배치 주기·선택자 격리 상수를 기준으로 산출한 이론적 감소율 모델
- **수동 검증 체크리스트 (Manual Check):** 자동화 샌드박스 브라우저 제약으로 인해 로컬 Chrome DevTools에서 직접 확인해야 하는 항목

---

## 1. 측정 환경 및 검증 범위

### 1.1 런타임 및 스택 (`package.json` 기준)

| 구분 | 항목 |
| :--- | :--- |
| 프레임워크 / 런타임 | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1` |
| 언어 / 타입 시스템 | TypeScript `6.0.3` (`strict: true`) |
| 스타일 / UI | Tailwind CSS `v4.3.5`, Radix UI (`dialog`, `tabs`, `tooltip`, `slot`), Lucide React |
| 차트 / 상태 관리 | `lightweight-charts` `5.4.0`, Zustand `5.1.0`, TanStack Query `5.108.7` |
| 검증 / 수치 / 데이터 | Zod `4.6.7`, `big.js` `7.0.1`, `yahoo-finance2` `4.0.6` |
| 정적 분석 / 경계 강제 | ESLint `10.17.0`, `eslint-plugin-boundaries` `7.4.5` |
| 배포 환경 | Vercel `icn1` (서울 리전, 국내 사용자 및 업비트 API RTT 최소화 목적) |

### 1.2 측정 조건 및 검증 제약

- **BFF 벤치마크 서버:** Next.js `16.5.3` 프로덕션 빌드(`next build` 후 `next start`, 로컬 `http://127.0.0.1:3005`)
- **BFF 부하 시나리오:** 엔드포인트당 총 20회 호출 (`1`회 Cold `MISS` + `19`회 Warm `HIT`)
- **Singleflight 시나리오:** Cold 상태에서 `Promise.all`로 동일 엔드포인트에 `10`회 동시 요청
- **브라우저 자동 QA 범위:** `1440×900` (Desktop), `768×1024` (Tablet), `375×812` (Mobile)에서 `/`, `/asset/CRYPTO-BTC`, `/asset/US-NVDA`, `/compare` 점검
- **샌드박스 브라우저 제약 (명시):** 자동화 샌드박스 브라우저 환경은 `page.evaluate` 실행 및 `context.setOffline` 토글을 제한한다. 따라서 **FPS 계측, React Profiler 플레임그래프, DevTools Network Offline 전환 시나리오, 2시간 JS Heap Snapshot 비교**는 실측 수치를 추정·기재하지 않고 [6. 로컬 Chrome DevTools 수동 검증 가이드](#6-로컬-chrome-devtools-수동-검증-가이드)로 분리한다.

---

## 2. BFF 캐싱 · Singleflight · 휴장 시간대 폴링 실측 결과

### 2.1 TTL 캐시 계층 구성

모든 외부 REST·비공식 API 호출은 `src/lib/cache/server-ttl-cache.ts`의 `ServerTtlCache`를 거치며, `globalThis[Symbol.for("hanpla-chart.server-ttl-cache")]` 기반 단일 저장소(최대 `MAX_CACHE_ENTRIES = 500`, 기본 최대 Stale 보존 `DEFAULT_MAX_STALE_MS = 30분`)로 동작한다.

| 데이터 소스 / 캐시 키 | 파일 경로 | Fresh TTL | Max Stale 폴백 |
| :--- | :--- | ---: | ---: |
| USD/KRW 환율 (`KRW=X`) | `src/lib/market/providers/fx.ts` | `60s` | `24h` |
| 글로벌 주가지수 (`^IXIC`, `^GSPC`, `^KS11`) | `src/features/macro/server/fetch-macro.ts` | `60s` | `24h` |
| BTC 도미넌스 (CoinGecko `/global`) | `src/features/macro/server/fetch-macro.ts` | `5m` | `6h` |
| 공포·탐욕 지수 (Alternative.me `/fng/`) | `src/features/macro/server/fetch-macro.ts` | `10m` | `24h` |
| 업비트 KRW 마켓 디렉토리 | `src/lib/market/providers/upbit.ts` | `5m` | `30m` (기본값) |
| 업비트 상위 시세 / 단일 시세 / 캔들 | `src/lib/market/providers/upbit.ts` | `15s` / `10s` / `30s` | `30m` (기본값) |
| 바이낸스 USDT 전체 시세 | `src/lib/market/providers/binance.ts` | `15s` | `30m` (기본값) |
| 주식 시세 / 상세 요약 | `src/lib/market/providers/yahoo.ts` | `30s` / `60s` | `30m` (기본값) |
| 주식 분봉 / 일봉 캔들 / 검색 | `src/lib/market/providers/yahoo.ts` | `60s` / `5m` / `2m` | `30m` (기본값) |
| 종목 수익률 비교 (`/api/compare`) | `src/features/compare/server/fetch-compare.ts` | `5m` | `30m` (기본값) |

> **참고:** `/api/compare`는 일시적 부분 실패(`failedSymbols.length > 0`) 또는 `isStale` 응답이 공유 `5m` 캐시에 고착되지 않도록 `MISS` 직후 해당 키를 즉시 `invalidate`한다.

### 2.2 BFF 엔드포인트 캐시 벤치마크 `[실측 / Measured]`

`next start` 프로덕션 서버 대상 엔드포인트별 20회 요청(`1` Cold `MISS` + `19` Warm `HIT`) 실측치:

| Endpoint | Cold (MISS) | Warm Avg | Warm p50 | Warm p95 | Latency Reduction | X-Cache Hit Rate | 429 / 4xx+ Errors | Payload |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |
| `GET /api/macro` | 1,753.15 ms | 2.99 ms | 3.01 ms | 4.64 ms | **-99.83%** | 95.0% (19/20) | 0 | 1.1 KB |
| `GET /api/market/quotes?assetType=all` | 177.82 ms | 4.31 ms | 4.08 ms | 5.22 ms | **-97.58%** | 95.0% (19/20) | 0 | 41.5 KB |
| `GET /api/market/search?q=BTC` | 319.29 ms | 2.10 ms | 2.00 ms | 3.58 ms | **-99.34%** | 95.0% (19/20) | 0 | 0.2 KB |
| `GET /api/assets/CRYPTO-BTC/summary` | 25.28 ms | 2.05 ms | 1.89 ms | 3.18 ms | **-91.89%** | 95.0% (19/20) | 0 | 0.5 KB |
| `GET /api/assets/CRYPTO-BTC/candles?interval=1D&limit=100` | 31.15 ms | 2.23 ms | 2.20 ms | 2.81 ms | **-92.84%** | 95.0% (19/20) | 0 | 11.0 KB |
| `GET /api/compare (BTC,NVDA,QQQ,005930 3M)` | 176.18 ms | 2.57 ms | 2.53 ms | 3.25 ms | **-98.54%** | 95.0% (19/20) | 0 | 35.5 KB |

- 모든 엔드포인트에서 Warm 응답 평균이 `2.05~4.31 ms`, p95가 `2.81~5.22 ms`로 측정되었으며 **429 및 4xx 이상 오류는 0건**이었다.
- Cold 호출 시 가장 큰 지연이 발생하는 `GET /api/macro`(다중 외부 API 병렬 조회)에서 캐시 적용으로 **-99.83%** 지연 단축 효과를 확인했다.

### 2.3 Singleflight 동시 요청 병합 `[실측 / Measured]`

`ServerTtlCache.getOrFetch`는 동일 캐시 키에 대한 진행 중 Promise를 `inFlight` Map에 보관해 캐시 만료 시점의 Cache Stampede를 방지한다. `Promise.all`로 Cold 상태 동일 요청을 `10`건 동시 전송한 결과:

| Endpoint | 동시 요청 | 성공 응답 (HTTP 200) | 전체 Wall Time | `distinct updatedAt` | 업스트림 호출 절감 |
| :--- | :---: | :---: | ---: | :---: | ---: |
| `GET /api/assets/US-NVDA/summary` | 10건 | 10 / 10 | 148.90 ms | **1** | **90%** (10 → 1) |
| `GET /api/compare?symbols=CRYPTO-BTC,CRYPTO-ETH,CRYPTO-SOL&range=1M` | 10건 | 10 / 10 | 41.92 ms | **1** | **90%** (10 → 1) |

10개 동시 요청이 모두 동일한 `updatedAt` 타임스탬프를 반환해 **단 1회의 업스트림 호출로 병합**되었음을 실증했다.

### 2.4 휴장 시간대 주식 폴링 완화 `[구현 및 정적 산출]`

`src/lib/market/polling.ts`의 `resolveStockQuotesRefetchInterval` 헬퍼는 `use-market-quotes.ts` 및 `use-alert-engine.ts`의 TanStack Query `refetchInterval`에 연결되어 있다.

- **활성 장중 (미국 또는 국내 주식 중 하나라도 비휴장 상태):** `ACTIVE_MARKET_REFETCH_INTERVAL_MS = 30_000` (`30s` 주기, 시간당 `120 req/hr`)
- **주말·글로벌 동시 휴장 (미국·국내 주식 시세 모두 `marketSession === "closed"`):** `CLOSED_MARKET_REFETCH_INTERVAL_MS = 5 * 60_000` (`5m` 주기, 시간당 `12 req/hr`, **폴링 요청 -90% 절감**)
- 코인 실시간 시세·호가·체결은 휴장과 무관하게 WebSocket 스트림으로 계속 수신된다.

---

## 3. 실시간 WebSocket 배치 렌더링 및 리렌더 격리 분석

### 3.1 구현 아키텍처

- **전역 소켓 매니저 (`src/lib/market/ws-manager.ts`):**
  - 수신 프레임을 React 상태나 Zustand 스토어에 즉시 반영하지 않고, Mutable `Map` 버퍼(`pendingUpbitTicks`, `pendingBinancePrices`, `pendingOrderbooks`, `pendingTrades`)에 심볼별 최신 값으로 병합(Coalescing)한다.
  - 가시 탭에서는 `FLUSH_INTERVAL_VISIBLE_MS = 150` (`150ms`), 백그라운드 탭에서는 `FLUSH_INTERVAL_HIDDEN_MS = 2_000` (`2,000ms`) 주기로 단 한 번 `applyBatchUpdates`를 호출한다.
  - 구독 변경은 `SUBSCRIPTION_DEBOUNCE_MS = 50` 디바운스 + 참조 카운트(`tickerRefCounts`, `orderbookRefCounts`, `tradeRefCounts`)로 제어한다.
  - 장애 복구는 지수 백오프(`BASE_BACKOFF_MS = 1_000` → 최대 `MAX_BACKOFF_MS = 30_000`, `JITTER_MS = 500`) + Watchdog(`WATCHDOG_INTERVAL_MS = 5_000`, Upbit `15s` / Binance `20s` 무응답 감지 시 재연결 및 바이낸스 엔드포인트 로테이션)으로 처리한다.
  - 비동기 페이로드 디코딩(`decodeWsPayload`) 직후 `handleUpbitMessage` 내부에서 참조 카운트 존재 여부를 재검증해 구독 해제 직후 도착한 잔여 프레임이 스토어에 다시 기록되지 않도록 가드한다.
- **실시간 스토어 (`src/lib/market/realtime-store.ts`):**
  - 체결 내역은 종목당 `TRADE_RING_BUFFER_SIZE = 40` 크기의 링 버퍼로 제한하고, 구독 해제된 종목은 디바운스 시점에 `clearOrderbook` / `clearTrades`로 스토어에서 정리한다.
- **행 단위 리렌더 격리 (`src/features/market/components/market-row.tsx`):**
  - `MarketRow`는 `React.memo`로 감싸고, `useRealtimeQuoteStore((state) => state.quotes[symbol])` 심볼 단위 selector만 구독한다.
  - `MarketTable`은 필터·정렬·스냅샷 키 변경 시에만 갱신되어 실시간 가격 틱으로 인한 테이블 전체 리렌더를 차단한다.

### 3.2 100 ticks/sec 부하 감소 모델 `[수리 모델 / Analytical Model]`

> 아래 수치는 브라우저 FPS 계측치가 아니라 `src/lib/market/ws-manager.ts`의 실제 플러시 상수(`150ms` / `2,000ms`)와 `MarketRow` selector 격리 구조를 기반으로 산출한 **이론적 상태 커밋 및 리렌더 감소 모델**이다.

가정: **40개 코인 심볼에 대해 10초 동안 초당 100틱(총 1,000건의 원시 WS 메시지)** 유입

| 지표 | 나이브 구조 (틱당 즉시 `setState`) | 최적화 구조 (`150ms` 배치 + Selector 격리) | 감소율 |
| :--- | ---: | ---: | ---: |
| 스토어 커밋 횟수 (Visible 탭, `150ms`) | 1,000회 | 66회 (`⌊10,000 / 150⌋`) | **-93.4%** |
| 스토어 커밋 횟수 (Hidden 탭, `2,000ms`) | 1,000회 | 5회 (`10,000 / 2,000`) | **-99.5%** |
| 테이블 레벨 리렌더 (`MarketTable`) | 1,000회 | **0회** (필터/정렬/스냅샷 변경 시만) | **-100%** |
| 행 레벨 리렌더 (`MarketRow`, 40행 기준) | 40,000회 (`1,000 × 40`) | ~836회 (`66 × ~12.66` 고유 심볼/배치) | **~97.9%** |

### 3.3 라이브 브라우저 관찰 결과 `[실측 / Measured]`

- **환경:** `/` 경로, `1440×900` 데스크톱 뷰포트, 실제 업비트·바이낸스 WebSocket 연결
- **관찰 결과:** 총 `90`행(코인 `40`, 미국 주식 `25`, 국내 주식 `25`)이 렌더링된 상태에서 `3.655초` 실시간 관찰 구간 동안 **`11 / 90`행이 갱신(`~3.0 rows/sec`)** 되었고, `tbody` 행 수는 `90`으로 고정 유지되었다(전체 테이블 재구성 `0회`, 콘솔 에러 `0건`).

---

## 4. 금융 수치 정밀도(`big.js`) & 아키텍처 경계 검증

### 4.1 IEEE-754 오차 제거 검증 (`src/lib/math/decimal.ts`) `[실측 / Measured]`

저가 코인 호가 연산, 등락률, 김치 프리미엄, 수익률 정규화 계산에 `big.js` 기반 순수 유틸(`toBig`, `calculateChange`, `calculateChangeRate`, `calculateKimchiPremium`, `calculateNormalizedReturn`, `calculateSpread`)을 적용했다. CLI 검증 결과:

| 검증 케이스 | 기본 JS (`number`) | `big.js` (`src/lib/math/decimal.ts`) | 기대값 |
| :--- | :--- | :--- | :--- |
| 저가 코인 틱 차감 (`0.00001426 - 0.00001425`) | `9.999999999999904e-9` | `0.00000001` | `0.00000001` |
| 소수 덧셈 (`0.1 + 0.2`) | `0.30000000000000004` | `0.3` | `0.3` |
| Half-Up 반올림 (`1.005`, 소수 둘째 자리) | `1` (`Math.round(1.005 * 100) / 100`) | `1.01` | `1.01` |
| 김치 프리미엄 (업비트 `145,200,000`, 바이낸스 `98,450.15`, 환율 `1,435.50`) | `2.7417685878145743` | `2.74` (`Big.roundHalfUp`) | `2.74` |

### 4.2 ESLint 아키텍처 경계 강제 (`eslint.config.mjs`) `[실측 / Measured]`

`eslint-plugin-boundaries` v7.4.5로 `boundaries/dependencies: "error"`(`default: "disallow"`) 정책을 설정해 역방향·교차 Feature import를 정적 단계에서 차단한다. `eslint --stdin`으로 위반 코드를 직접 주입해 검증한 결과:

| 위반 유형 | 테스트 import 경로 | ESLint 결과 | 규칙 |
| :--- | :--- | :---: | :--- |
| 교차 Feature import | `src/features/market/...` → `@/features/alerts/...` | **차단 (exit 1)** | `boundaries/dependencies` |
| 역방향 레이어 import | `src/components/common/...` → `@/features/market/...` | **차단 (exit 1)** | `boundaries/dependencies` |
| 하위 → UI 레이어 import | `src/lib/market/...` → `@/components/ui/button` | **차단 (exit 1)** | `boundaries/dependencies` |

추가로 서버 전용 모듈(`server-ttl-cache.ts`, `fetch-macro.ts`, `fetch-compare.ts`, `fetch-market-quotes.ts`, 각 provider)에는 `import "server-only"`를 명시하고, RSC/Client 경계 오염 및 번들 비대화를 막기 위해 `index.ts` 배럴 파일을 사용하지 않는다.

---

## 5. 엣지케이스 QA 매트릭스 및 발견·해결한 결함 목록

### 5.1 크로스 뷰포트 반응형 QA `[실측 / Measured]`

| 라우트 | Desktop (`1440×900`) | Tablet (`768×1024`) | Mobile (`375×812`) | 콘솔 에러 | 가로 오버플로 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `/` (메인 대시보드) | 통과 | 통과 | 통과 | 0건 | 0px |
| `/asset/CRYPTO-BTC` (코인 상세) | 통과 | 통과 | 통과 | 0건 | 0px |
| `/asset/US-NVDA` (미국 주식 상세) | 통과 | 통과 | 통과 | 0건 | 0px |
| `/compare` (수익률 비교) | 통과 | 통과 | 통과 | 0건 | 0px |

### 5.2 QA 과정에서 발견 및 해결한 결함 (6건)

| # | 문제 현상 / 근본 원인 | 해결 전략 및 수정 파일 | 관련 커밋 | 검증 결과 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 장시간 세션 시 구독 해제된 호가·체결 데이터가 스토어에 잔존하고, 비동기 `decodeWsPayload` 완료 직후 잔여 프레임이 재저장되는 레이스 가능성 | `realtime-store.ts`에 `clearOrderbook` / `clearTrades` 추가, `ws-manager.ts`에 디바운스 정리 및 `handleUpbitMessage` 내부 참조 카운트 가드 적용 | `b89716a` | 해제 시 버퍼·스토어 정리 및 잔여 프레임 차단 확인 |
| 2 | 미국·국내 주식 동시 휴장(주말 등) 중에도 30초 간격으로 시세·알림 폴링이 계속 발생 | `src/lib/market/polling.ts`에 `resolveStockQuotesRefetchInterval` 추가(`30s` → `5m`), `use-market-quotes.ts`·`use-alert-engine.ts` 연동 | `cead55f`, `58b5821`, `631cb78` | 휴장 시간대 주식 폴링 요청 **-90%** 완화 |
| 3 | 과거 캔들 좌측 스크롤 백필 중 일시적 네트워크 오류 시 `exhaustedKeys`에 영구 등록되어 복구 후에도 과거 데이터 로드 불가 | `use-candle-chart.ts`에서 catch 분기를 영구 소진 처리 대신 `BACKFILL_ERROR_COOLDOWN_MS = 10_000` (10초) 쿨다운으로 변경 | `db0a4f0` | 일시 오류 후 10초 경과 시 재시도 허용 |
| 4 | 태블릿(`768px`) 구간에서 헤더 내비게이션 링크와 검색 버튼이 겹침 | `src/components/layout/app-header.tsx` 검색 버튼 반응형 폭 조정(`md:w-40 lg:w-56`, `md` 미만 아이콘 전용, `/ · ⌘K` 뱃지 `lg+`) | `7eb8d79` | `768×1024`에서 `+62.83px` 여유 공간 확보, `640×900` 겹침 0px |
| 5 | `lightweight-charts` v5에서 뷰포트 축소 시 `chart.applyOptions({ width, height })`가 내부 `_internal_resize()`를 트리거하지 않아 캔버스가 축소되지 않음 | `candle-chart.tsx` 및 `compare-chart.tsx`를 `chart.resize(Math.floor(width), Math.floor(height))`로 전환하고 래퍼에 `overflow-hidden` / `absolute inset-0` 적용 | `cd886a9`, `8bea1fb`, `4eaa931`, `eae6a78` | 새로고침 없는 라이브 리사이즈 확인: `/compare` `1326px → 650px`(`1440→768`), `/asset/CRYPTO-BTC` `958px → 262px`(`1440→375`) |
| 6 | 알림 드로어 오픈 시 Radix Dialog 초기 포커스가 음소거 버튼의 Tooltip을 의도치 않게 자동 노출 | `src/features/alerts/components/alert-drawer.tsx`의 `onOpenAutoFocus`에서 닫기 버튼(`closeButtonRef`)으로 포커스 이동 | `aa79bb1` | 드로어 오픈 시 자동 툴팁 `0건`, 키보드 포커스 유지 |

### 5.3 외부 데이터 관찰 사항 (코드 결함 아님)

- 업비트 KRW 마켓에 상장된 일부 소형 알트코인의 경우 바이낸스 USDT 마켓에서 **동일 티커의 다른 자산이 매칭되거나 유동성 괴리가 클 때** 극단적인 김치 프리미엄 수치가 표시될 수 있다. 이는 무료 공개 API 티커 매칭 특성에 따른 외부 데이터 현상으로, 별도 임계값 차단 대신 원시 가격·환율·차액을 호버 툴팁으로 투명하게 노출한다.

---

## 6. 로컬 Chrome DevTools 수동 검증 가이드

자동화 샌드박스 브라우저에서 제한되는 항목은 로컬 Chrome(또는 배포 URL)에서 약 2분 내에 직접 재현·확인할 수 있다.

- [ ] **실시간 FPS 계측 (Chrome DevTools → Performance)**
  1. `/` 접속 후 코인 탭 선택, Performance 패널에서 **Record** 시작 후 10~15초 대기
  2. 프레임 막대가 대부분 녹색(목표: 평균 **55~60fps**)을 유지하고 긴 Main-Thread Task(`>50ms`)가 반복되지 않는지 확인
- [ ] **행 단위 리렌더 격리 확인 (React Developer Tools → Profiler)**
  1. Profiler 설정에서 **Highlight updates when components render** 활성화 후 Recording 시작
  2. 시세 틱 수신 시 전체 `tbody`가 아닌 **가격이 실제로 변동된 `MarketRow` 셀만** 하이라이트되고, `MarketTable` 전체 리렌더가 발생하지 않는지 확인
- [ ] **네트워크 Offline → 복구 토글 (DevTools → Network)**
  1. Network 탭 Throttling을 **Offline**으로 전환 → 헤더 배지가 `Offline`으로 바뀌고 Stale 안내가 표시되는지 확인
  2. 다시 **No throttling**으로 복구 → 지수 백오프 자동 재연결 후 `Live` 상태로 복귀하고, 종목 상세 차트 좌측 스크롤 백필 오류도 10초 쿨다운 후 재시도되는지 확인
- [ ] **장시간 메모리 누수 점검 (DevTools → Memory)**
  1. 초기 진입 시점 **Heap Snapshot #1** 촬영
  2. 장시간(예: 2시간 이상) 탭을 열어둔 뒤 **종목 상세 ↔ 대시보드** 이동을 반복한 다음, 수동 GC 실행 후 **Heap Snapshot #2** 촬영
  3. JS Heap 사용량 및 `orderbooks`/`trades` 객체가 단조 증가하지 않고 구독 해제 시 정상 회수되는지 비교
- [ ] **Core Web Vitals 확인 (DevTools → Lighthouse)**
  1. 시크릿 창에서 Desktop / Mobile 프리셋 실행
  2. PRD 목표치(`FCP < 1.2s`, `LCP < 2.0s`, `CLS < 0.05`) 대비 실측 점수 확인
