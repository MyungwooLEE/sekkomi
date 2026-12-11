---
name: publish
description: 세꼼이 레포에 쓰고 배포하고 라이브를 확인하는 절차. 옮겨 적기 사고를 막는 대조 포함.
---

# 올리기

## 쓰기 경로

1. 먼저 `git push`가 되는지 본다(레포가 쓰기 권한으로 세션에 연결돼 있으면 된다). 되면 로컬에서 고치고 커밋 · push한다. 이 경우 아래 「옮겨 적기 대조」는 새 클론 `git diff` 한 번으로 끝난다.
2. 안 되면 GitHub 커넥터의 `push_files`를 쓴다. curl · wget 등으로 우회하지 않는다. `.github/workflows/`는 올릴 수 없다.

## push_files를 쓸 때

- 한글은 UTF-8 원문으로 넣는다. 유니코드 이스케이프 표기를 쓰지 않는다. 서브에이전트에 push를 맡기지 않는다.
- 호출 전: 파일 개수, 각 내용이 비어 있지 않은지, 자리표시가 없는지 확인한다.
- **push 뒤 반드시 새 클론을 떠서 로컬 검증본과 `cmp` 또는 sha256으로 대조한다.** 어긋나면 어디가 어떻게 다른지 먼저 특정하고, 본문 · 수치 · 마크업이 달라졌으면 바로 정정 push한다.

## 배포

- 빌드는 `public` · `netlify` · `netlify.toml` · `scripts` · `_parts` · `package.json`이 바뀔 때만 돈다. 1회 15크레딧(월 1,000). 하루 배포 1회로 묶는다.
- `public/` 텍스트 파일을 바꾸면 같은 커밋에 `_parts/public-changes.sha256`을 넣는다. 목록은 push 전 로컬 검증본으로 만든다(`node scripts/verify-public-sha.cjs --reset <파일들>`, 추가는 `--add`). 빠지면 빌드가 실패하고 기존 배포가 유지된다.
- 양도 계산기(`_parts/index.html.part*`)를 바꾸면 `_parts/index.sha256`도 같이. 절차는 Projects `claude/운영-기준.md` 16.5절.
- 여러 커밋으로 나눌 때 빌드를 건너뛰게 하는 토큰은 중간 커밋에만 쓴다. 배포를 일으킬 마지막 커밋 메시지에는 그 토큰을 언급조차 하지 않는다.
- `ops/` · `tools/` · `.claude/` · `claude/`는 배포를 일으키지 않는다.
- `tools/shortform/queue/`에는 아무것도 커밋하지 않는다.

## 라이브 확인

- `https://sekkomi.com/build-guard.txt`의 `commit_ref`가 방금 배포한 커밋인지 본다. 실패한 빌드는 이 파일을 바꾸지 않는다.
- 바꾼 페이지를 한 번 받아 바뀐 문면이 있는지 본다. 받지 못했으면 「미확인」으로 적는다.
- 「올렸다」와 「라이브에서 확인했다」를 구분해 적는다.

## 기록

`ops/log.md` 맨 위에 3줄 이내: 한 일 · 커밋과 라이브 확인 여부 · 못 한 것.
