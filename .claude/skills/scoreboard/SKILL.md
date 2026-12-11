---
name: scoreboard
description: 세꼼이 핵심 숫자 3개와 베팅별 숫자를 고정된 쿼리로 뽑아 파일로 남기는 절차.
---

# 점수판

1. `ops/scoreboard/README.md`의 쿼리를 **한 글자도 고치지 않고** BigQuery(`sekkomi-analytics-502000`)에서 실행한다.
2. 결과를 `ops/scoreboard/YYYY-MM-DD.json`에 쓴다: 실행일, `first_day`, `last_day`, `days`, 세 숫자, 베팅별 숫자와 그때 쓴 경로 조건.
3. `days`가 28이 아니면 숫자를 쓰는 모든 자리에 그 사실을 같은 줄에 적는다.
4. 지난 파일과 비교할 때는 4주 전 파일과 비교한다. 한 주의 등락을 추세라고 쓰지 않는다.
5. 숫자가 예상과 크게 다르면 데이터 변화를 가정하기 전에 쿼리가 README와 같은지부터 대조한다.

쓰지 않는 표현: 「회복」 「붕괴」 「급증」. 숫자와 창만 적는다. 원인은 확인한 것만 적는다.

GSC 데이터(`searchconsole.searchdata_url_impression`, asia-northeast3)는 GA4(asia-southeast3)와 리전이 달라 조인할 수 없다. 따로 조회한다.
