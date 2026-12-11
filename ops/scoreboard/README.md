# 점수판 — 정의와 쿼리 (고정)

정의를 바꾸려면 지휘가 `ops/decisions.md`에 이유를 남긴다. 세션은 아래 쿼리를 **그대로** 실행하고 결과를 `ops/scoreboard/YYYY-MM-DD.json`에 쓴다. 쿼리를 고쳐 쓰지 않는다.

## 핵심 숫자 3개

| 이름 | 정의 |
|---|---|
| `users_28d` 월 실사용자 | 최근 28일(오늘-29일 ~ 오늘-2일, KST)에 이벤트가 있는 `user_pseudo_id` 수. 봇 도시 필터 적용 |
| `calc_visitors_28d` 계산기 방문 이용자 | 같은 창에서 계산기 페이지를 `page_view` 한 이용자 수. 계산기 경로 목록은 쿼리에 있다 |
| `complete_users_28d` 계산 완료 이용자 | 같은 창에서 완료 이벤트가 있는 이용자 수 |

한계: `user_pseudo_id`는 브라우저 단위라 사람 수보다 많다. 서울 데스크톱 직접 유입(대표님 가능성)은 빼지 않았다. 결과의 `days`가 28이 아니면 그 사실을 숫자와 같은 줄에 적는다.

## 쿼리 (BigQuery 프로젝트 `sekkomi-analytics-502000`)

```sql
WITH e AS (
  SELECT _TABLE_SUFFIX AS d, user_pseudo_id, event_name,
    REGEXP_EXTRACT((SELECT value.string_value FROM UNNEST(event_params) WHERE key='page_location'), r'^https?://[^/]+(/[^?#]*)') AS path
  FROM `sekkomi-analytics-502000.analytics_544300402.events_*`
  WHERE _TABLE_SUFFIX BETWEEN FORMAT_DATE('%Y%m%d', DATE_SUB(CURRENT_DATE('Asia/Seoul'), INTERVAL 29 DAY)) AND FORMAT_DATE('%Y%m%d', DATE_SUB(CURRENT_DATE('Asia/Seoul'), INTERVAL 2 DAY))
    AND IFNULL(geo.city,'') NOT IN ('Ashburn','Glenview','Frankfurt','Council Bluffs','Boardman','Prineville','Forest City','')
)
SELECT MIN(d) AS first_day, MAX(d) AS last_day, COUNT(DISTINCT d) AS days,
  COUNT(DISTINCT user_pseudo_id) AS users_28d,
  COUNT(DISTINCT IF(event_name='page_view' AND RTRIM(path,'/') IN ('','/jeungyeose-gyesangi'), user_pseudo_id, NULL)) AS calc_visitors_28d,
  COUNT(DISTINCT IF(event_name IN ('calc_complete','calc_complete_gift'), user_pseudo_id, NULL)) AS complete_users_28d
FROM e
```

새 계산기를 출시하면 그 경로를 `IN (...)` 목록에, 완료 이벤트 이름을 이벤트 목록에 더한다(출시 관문 6번). 그 변경은 정의 변경이 아니라 목록 추가다.

## 기준선

| 실행일 | 창 | days | users_28d | calc_visitors_28d | complete_users_28d |
|---|---|---:|---:|---:|---:|
| 2026-12-11 | 11-12 ~ 12-09 | 28 | 946 | 55 | 10 |

## 베팅별 숫자

베팅 카드가 정한 페이지의 방문 이용자는 위 쿼리의 경로 조건만 그 페이지로 바꿔 센다. 바꾼 조건을 결과 파일에 함께 적는다.
