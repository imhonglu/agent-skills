# GitHub·GitLab CLI 참고

## 공통 사전 점검

1. `git status -sb`로 현재 브랜치와 추적 브랜치의 푸시 상태를 확인합니다. 현재 브랜치가 `main` 등 기본 브랜치이면 생성을 중단합니다.
2. 생성 전에는 `git ls-remote --exit-code "$remote" "refs/heads/$head"`로 원격 작업 브랜치를 조회합니다. 출력한 커밋이 `git rev-parse HEAD`와 같아야 합니다. 추적 브랜치 표시만으로는 원격의 현재 커밋을 알 수 없습니다.
3. 갱신 전에는 해당 플랫폼의 `view` 명령으로 번호와 브랜치를 대조하고 본문 원문을 읽습니다. 기존 스크린샷, 이슈 링크, 리뷰어 메모를 새 본문에 합칩니다.

예제의 `remote`는 작업 브랜치를 푸시한 원격, `head`와 `base`는 각각 소스와 대상 브랜치입니다.
`title`에는 완성된 제목을, `number`에는 해당 저장소에서 확인한 PR/MR 번호를 넣습니다.
본문 자리표시자는 완성된 Markdown으로 교체합니다. 백틱(`` ` ``)과 `$`가 셸에서 확장되지 않도록 본문은 반드시 `<<'EOF'`로 전달합니다.

## GitHub (`gh`)

### PR 생성

확인한 두 브랜치를 명시합니다. Draft PR로 열 때는 `--draft`를 추가합니다. [생성 옵션](https://cli.github.com/manual/gh_pr_create)

```sh
gh pr create --base "$base" --head "$head" --title "$title" --body-file - <<'EOF'
<완성된 PR 본문 전체>
EOF
```

### PR 갱신

먼저 `body`의 Markdown을 읽습니다. `headRefName`과 `baseRefName`으로 방향을 확인합니다.

```sh
gh pr view "$number" --json number,title,body,headRefName,headRefOid,isDraft,baseRefName,url,state,mergeable,statusCheckRollup
```

같은 번호에 제목과 본문 전체를 반영합니다. [갱신 옵션](https://cli.github.com/manual/gh_pr_edit)

```sh
gh pr edit "$number" --title "$title" --body-file - <<'EOF'
<기존 자료를 보존한 PR 본문 전체>
EOF
```

### 반영 결과와 체크 확인

생성·갱신 후 위 `gh pr view` 명령으로 저장된 내용과 URL, `isDraft`를 확인하고 `headRefOid`를 본문 근거로 쓴 SHA와 대조합니다. [조회 필드](https://cli.github.com/manual/gh_pr_view)

```sh
gh pr checks "$number" --watch
```

생성이나 푸시 직후 체크가 아직 등록되지 않았으면 2~3초 뒤 같은 명령으로 재조회합니다. 계속 비어 있으면 완료 보고에 "체크 미등록"을 표시합니다. [체크 조회 옵션](https://cli.github.com/manual/gh_pr_checks)

## GitLab (`glab`)

생성과 갱신에서 `--description -`는 편집기를 여는 옵션입니다. 본문을 `--description "$(cat ...)"`처럼 명령 치환으로 전달하지 않습니다. 반드시 `--description-file -`와 단일 인용한 `<<'EOF'`로 본문을 전달합니다. [생성 옵션](https://docs.gitlab.com/cli/mr/create/) · [갱신 옵션](https://docs.gitlab.com/cli/mr/update/)

생성 전에 `glab mr list --source-branch "$head" --output json`으로 같은 소스 브랜치에 이미 열린 MR이 있는지 확인합니다.

### MR 생성

```sh
glab mr create --target-branch "$base" --source-branch "$head" \
  --title "$title" --description-file - --yes <<'EOF'
<완성된 MR 본문 전체>
EOF
```

- `--yes`는 제출 확인을 생략합니다. Draft MR로 열 때는 `--draft`를 추가합니다.
- 기본 템플릿 때문에 편집기가 열리는 경우에는 저장소 필수 항목을 본문에 채우고 생성 명령에 `--no-editor`를 추가합니다.

### MR 갱신

먼저 `description` 원문을 읽고 `source_branch`와 `target_branch`를 대조합니다.

```sh
glab mr view "$number" --output json
```

같은 번호에 제목과 본문 전체를 반영합니다.

```sh
glab mr update "$number" --title "$title" --description-file - <<'EOF'
<기존 자료를 보존한 MR 본문 전체>
EOF
```

### 반영 결과 확인

생성·갱신 후 `glab mr view "$number" --output json`으로 제목, 본문, 브랜치 방향, `web_url`과 Draft 상태(`draft`)를 확인하고 소스 커밋의 `sha`를 본문 근거로 쓴 SHA와 대조합니다. 가능하면 `glab ci get --merge-request`로 CI 상태도 확인합니다. CI 상태를 확인하지 못했으면 그 제약을 밝힙니다. [조회 옵션](https://docs.gitlab.com/cli/mr/view/)
