# 개발 활동 로그 D1 설정

대상은 개발 Worker `b2b-meal-api-dev`뿐이다. 운영 Worker, 운영 KV, 운영 D1에는 적용하지 않는다.

1. Cloudflare Dashboard에서 D1 데이터베이스 `b2b-activity-log-dev`를 생성한다.
2. D1 Console에서 `migrations/activity-log/0001_activity_logs.sql` 전체를 실행한다.
3. `b2b-meal-api-dev`의 Settings > Bindings에서 D1 binding을 추가한다.
   - Variable name: `ACTIVITY_LOG_DB`
   - D1 database: `b2b-activity-log-dev`
4. 기존 `B2B_MEAL_DATA`가 개발 KV namespace인지 다시 확인한다.
5. `APP_ENV=development`를 설정한다.
6. Cron Trigger `15 18 * * *`를 등록한다. UTC 18:15, KST 03:15이다.
7. `worker.dev.js/worker.management-goals.dev.js`를 개발 Worker에 수동 배포한다.

Wrangler 사용 시 예제 설정을 `wrangler.activity-log.dev.jsonc`로 복사한 뒤 실제 개발 KV/D1 ID만 채운다. placeholder 상태로 배포하면 안 된다.

```powershell
npx wrangler d1 migrations apply b2b-activity-log-dev --remote --config wrangler.activity-log.dev.jsonc
```

적용 전에 database name/ID, Worker name, KV namespace ID가 모두 개발 자원인지 교차 확인한다.
