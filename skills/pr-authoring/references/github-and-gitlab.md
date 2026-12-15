# GitHub·GitLab CLI 참고

## 목차

- [공통 사전 점검](#공통-사전-점검)
- [GitHub](#github)
- [GitLab](#gitlab)
- [결과가 불명확할 때](#결과가-불명확할-때)

## 공통 사전 점검

예제의 `repo`는 대상 프로젝트, `remote`는 소스 브랜치를 푸시한 원격, `head`와 `base`는 소스와 대상 브랜치 이름입니다.
`number`는 대상 저장소의 PR 번호 또는 MR IID, `title`은 완성한 제목입니다. 예제는 같은 프로젝트 내 브랜치를 가정합니다.
포크라면 목록의 소스 저장소도 대조하고 생성 명령의 소스 프로젝트를 별도로 지정합니다.

- `git status -sb`로 현재 브랜치와 추적 상태를 확인합니다. 기본 브랜치에서 생성하지 않습니다.
- 생성 전에는 원격 소스 SHA와 `git rev-parse HEAD`가 일치해야 합니다. 추적 브랜치 표시만으로 판단하지 않습니다.
- 생성·갱신 직전 `git ls-remote --exit-code "$remote" "refs/heads/$head"`로 읽은 SHA를 본문 근거와 대조합니다. 다르면 변경 주체와 diff를 확인할 때까지 쓰기를 보류합니다.
- 본문 자리표시자를 완성한 Markdown으로 교체합니다. `<<'EOF'`로 전달하면 백틱과 `$`가 셸에서 확장되지 않습니다.

## GitHub

### 열린 PR과 기존 내용 조회

[생성 전 목록](https://cli.github.com/manual/gh_pr_list)에서 같은 브랜치 쌍의 열린 PR을 확인합니다. 이미 있으면 중복 생성하지 않습니다.

```sh
gh pr list --head "$head" --base "$base" --repo "$repo" --state open --json number,url,headRepositoryOwner,headRefOid
```

갱신 전에는 [PR 조회](https://cli.github.com/manual/gh_pr_view)로 `body` 원문과 브랜치 방향을 확인합니다. 쓰기 후에도 같은 명령으로 `headRefOid`와 저장 결과를 대조합니다.

```sh
gh pr view "$number" --repo "$repo" --json number,title,body,headRefName,headRefOid,isDraft,baseRefName,url,state,mergeable,statusCheckRollup
```

### PR 생성 또는 갱신

[생성](https://cli.github.com/manual/gh_pr_create) 시 `--head`를 명시해 자동 푸시를 피합니다. Draft 요청이면 `--draft`를 추가합니다.

```sh
gh pr create --repo "$repo" --base "$base" --head "$head" --title "$title" --body-file - <<'EOF'
<완성된 PR 본문 전체>
EOF
```

[갱신](https://cli.github.com/manual/gh_pr_edit) 시 기존 자료를 보존한 본문 전체를 보냅니다.

```sh
gh pr edit "$number" --repo "$repo" --title "$title" --body-file - <<'EOF'
<기존 자료를 보존한 PR 본문 전체>
EOF
```

[체크 조회](https://cli.github.com/manual/gh_pr_checks)는 `gh pr checks "$number" --repo "$repo"`로 합니다. 완료까지 기다릴 때만 `--watch`를 붙입니다.
생성 직후 체크가 비어 있으면 잠시 뒤 재조회하고 계속 비어 있으면 “체크 미등록”으로 보고합니다.

## GitLab

### 프로젝트와 열린 MR 확인

`glab mr`과 `glab ci`에는 `--repo`로 대상 프로젝트를 명시합니다. 자체 호스팅 환경에서는 전체 프로젝트 URL을 쓸 수 있습니다.
[glab api](https://docs.gitlab.com/cli/api/)의 `--hostname`만으로는 현재 저장소에서 가져온 `:id`의 프로젝트 문맥이 바뀌지 않습니다.
`--repo`를 지원하지 않는 API 명령에서는 확인한 숫자 프로젝트 ID를 요청 경로에 직접 씁니다.

```sh
glab mr list --repo "$repo" --source-branch "$head" --target-branch "$base" --output json
```

기본 목록은 열린 MR입니다. 갱신 전에는 [MR 조회](https://docs.gitlab.com/cli/mr/view/)로 `description` 원문과 `source_branch`, `target_branch`를 대조합니다.
쓰기 후 같은 명령으로 `title`, `description`, `web_url`, `draft`와 소스 커밋 `sha`를 확인합니다.

```sh
glab mr view "$number" --repo "$repo" --output json
```

### MR 생성 또는 갱신

[생성](https://docs.gitlab.com/cli/mr/create/)에서 `--fill`은 브랜치를 푸시할 수 있습니다. 푸시된 브랜치에 `--push=false`를 명시합니다.
`--yes`는 제출 확인을 생략합니다. Draft MR에는 `--draft`를 추가합니다.
`--description -`는 편집기를 엽니다. 표준 입력으로 본문을 넘길 때는 `--description-file -`를 씁니다.

```sh
glab mr create --repo "$repo" --target-branch "$base" --source-branch "$head" \
  --title "$title" --description-file - --push=false --yes <<'EOF'
<완성된 MR 본문 전체>
EOF
```

[갱신](https://docs.gitlab.com/cli/mr/update/)할 때는 확인한 MR 번호를 지정합니다.

```sh
glab mr update "$number" --repo "$repo" --title "$title" --description-file - <<'EOF'
<기존 자료를 보존한 MR 본문 전체>
EOF
```

### MR 파이프라인 조회

무인 환경에서는 대화형 `glab ci view`를 피합니다. [CI 조회](https://docs.gitlab.com/cli/ci/get/)에 MR의 IID를 지정해 해당 MR의 파이프라인을 확인합니다.

```sh
glab ci get --merge-request="$number" --repo "$repo" --output json
```

## 결과가 불명확할 때

타임아웃 후에는 쓰기 명령을 반복하지 않습니다. 번호가 없으면 열린 목록에서 대상을 식별하고 `view`로 실제 저장된 내용을 대조합니다.
명시적으로 거절된 쓰기는 “반영 실패”, 조회로도 결과를 확정할 수 없는 쓰기는 “반영 여부 미확인”으로 보고합니다.
