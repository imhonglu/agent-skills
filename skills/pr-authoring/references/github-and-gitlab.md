# GitHub · GitLab CLI 참고

대화형 프롬프트 없이 표준 입력(`--body-file -` / `--description -`)으로 안전하게 PR·MR을 생성하고 갱신하는 명령입니다.

## GitHub (`gh`)

### 생성

```sh
gh pr create --base main --head <브랜치> --title "<제목>" --body-file - <<'EOF'
#### 배경
...
EOF
```

- 초안 PR로 열 때는 `--draft`를 추가합니다.

### 본문·제목 갱신 및 상태 확인

```sh
gh pr edit <번호> --body-file - <<'EOF'
...
EOF

gh pr view <번호> --json number,title,state,mergeable,statusCheckRollup,url
```

## GitLab (`glab`)

### 생성

```sh
glab mr create --target-branch main --source-branch <브랜치> --title "<제목>" --description - --yes <<'EOF'
#### 배경
...
EOF
```

- 초안 MR로 열 때는 `--draft`를 추가합니다.
- 저장소에 기본 템플릿이 있을 때 충돌을 피하려면 `--no-editor`와 함께 명시적 `--description`을 전달합니다.

### 본문·제목 갱신 및 상태 확인

```sh
glab mr update <번호> --description - <<'EOF'
...
EOF

glab mr view <번호>
```

## 공통 점검

- 생성·갱신 전에 현재 브랜치가 원격에 푸시되어 있는지 확인합니다(`git status -sb`).
- `main` 등 기본 브랜치에서 PR/MR 생성을 시도하지 않습니다.
- 본문에 백틱(`` ` ``)이나 `$`가 포함되므로 heredoc은 반드시 작은따옴표 구분자(`<<'EOF'`)를 써서 셸 확장을 막습니다.
