---
name: github-issue-creator
description: >
  This skill should be used when creating GitHub Issues from task decomposition results.
  Handles parent/child issue creation, sub-issue registration, and label inference.
  Trigger phrases: "issue 作成", "Issue を作成", "create issue", "issue 作って",
  "子Issue を作成", "GitHub Issue を作りたい", "タスクをIssueにしたい".
version: 0.1.0
allowed-tools: Bash(gh label list *) Bash(gh label create *) Bash(gh --version) Bash(gh issue create *) Bash(gh issue edit *)
---

# GitHub Issue Creator Skill

Create GitHub Issues from task decomposition results. Create a parent Issue and child Issues, and link them as Sub Issues.

## Prerequisites

- `gh` CLI version 2.94.0 or later must be available (`--parent` / `--blocked-by` flags on `gh issue create` require this version)
- Current directory must be a Git repository
- Authentication to GitHub must be complete

## Input Information

The following information is passed from the caller (confirm with the user if missing):

- **Requirements summary**: Feature overview, target users, key specifications
- **Adopted architecture**: Selected approach and its design policy
- **Task list**: Title, summary, changed files, how to verify it, and dependencies for each task

---

## Step -1: Input Validation (Pre-check)

Validate the consistency of the received task information before starting Issue creation. If validation fails, stop processing and return an error.

Validation items:

- If `child_issues` exists, each child_issue must contain a unique identifier (index or local ID)
- If the optional `depends_on` field is specified for each child_issue, all referenced values must be identifiers in `child_issues`
- If the caller explicitly passes a `dependency_table`, the dependency pairs in `dependency_table` must exactly match the dependency pairs represented by `child_issues[*].depends_on`
- Required fields such as title and changed file paths must be present
- If the optional `verification` field is specified, `kind` must be `test`, `unchanged`, or `check`. `how` is required for `unchanged` and `check`, and `reason` for `check`

On failure: Report validation error details to the user and halt processing.

---

## Step 0: Label Preparation

### 0-1. Fetch existing labels

```bash
gh label list --limit 100
```

### 0-2. Infer labels to assign to each Issue

Determine labels based on the received task information (title, summary, changed file paths, architecture type).
Refer to `references/label-patterns.md` for the detailed pattern mapping table.

**Type labels (common to parent and child Issues, select 1):**

| Priority | Condition                      | Label           |
| -------- | ------------------------------ | --------------- |
| 1        | Bug fix                        | `bugfix`        |
| 2        | New feature addition           | `feature`       |
| 3        | Refactoring (no new features)  | `refactor`      |
| 4        | Infrastructure / CI/CD changes | `infra`         |
| 5        | Documentation only             | `documentation` |

**Layer labels (child Issues only, multiple allowed based on changed file paths):** Refer to the generic pattern table in `references/label-patterns.md`.

### 0-3. Create required labels

```bash
gh label create "[label name]" \
  --description "[description]" \
  --color "[6-digit hex color code (no #)]" \
  --force
```

Color code guidelines:

- `feature` / `refactor` / `infra`: `0e8a16` (green)
- `bugfix`: `d73a4a` (red)
- `documentation`: `0075ca` (blue)
- Layer labels: `0075ca` (blue)

### 0-4. Finalize label mapping

Finalize labels for each Issue in the following format and reference them in subsequent steps:

```
親Issue ラベル: [feature]
子Issue #1 ラベル: [feature, layer: service, layer: api]
子Issue #2 ラベル: [feature, layer: migration]
```

---

## Step 1: Create Parent Issue

If `.github/ISSUE_TEMPLATE/task-parent.md` exists, follow its section structure to generate the body. If it does not exist, use the following generic format:

```markdown
## 背景・動機

[機能の背景・動機を簡潔に説明する]

## ゴール

[リリースで達成したいことを明記する]

## 子 Issue リスト

<!-- 子 Issue 作成後に更新する -->

## 補足事項

[設計上のトレードオフ・後回しにするものがあれば記載（なければ省略）]

## 関連 Issue

[closes #N / refs #N の形式で記載（なければ省略）]
```

```bash
gh issue create \
  --title "Feature: [機能名]" \
  --body "[Body内容]" \
  --label "[種別ラベル]"
```

Record the parent Issue number after creation.

---

## Step 2: Create Child Issues

Create each task as a child Issue in dependency order (tasks with no dependencies first).

If `.github/ISSUE_TEMPLATE/task-child.md` exists, follow its section structure. If it does not exist, use the following generic format:

```markdown
## 概要

[このタスクで実装・変更する内容を 1〜2 文で説明する]

## 変更ファイル

| 操作   | ファイルパス |
| ------ | ------------ |
| CREATE | path/to/file |
| MODIFY | path/to/file |

## 実装メモ

[設計上の制約・注意点・採用するアプローチの根拠を記載する]

## 実装要件

- [何をすべきか（What）を箇条書きで列挙する。コードスニペットや How は原則含めない]

## 依存関係

[先に完了していなければならない Issue を記載する。なければ「なし」]

## 受入基準

- [ ] 実装が完了している
- [ ] [確かめ方の基準。「Choosing the Verification Criterion」に従って1つだけ書く]
- [ ] レビュアーが変更内容を理解できる

<!-- learning_context が存在する場合のみ出力する -->

## 背景・なぜこの実装が必要か

[learning_context.background を記載する]

<!-- learning_context が存在する場合のみ出力する -->

## 実装ヒント

- [learning_context.hints[] を箇条書きで記載する]

<!-- learning_context が存在する場合のみ出力する -->

## 参考リンク

- [learning_context.references[] を箇条書きで記載する]

<!-- learning_context が存在する場合のみ出力する -->

## 実装前チェックリスト

- [ ] [learning_context.pre_implementation_checklist[] を - [ ] 形式で記載する]
```

`--parent` / `--blocked-by` フラグを使用する前に `gh --version` で 2.94.0 以上であることを確認する。

```bash
gh issue create \
  --title "{タスクタイトル}" \
  --body "[Body内容]" \
  --label "[種別ラベル],[layer: XXX]" \
  --parent [親Issue番号] \
  --blocked-by [depends_on で参照されている子Issue番号（カンマ区切り、複数可）]
```

`depends_on` が空または未指定の場合は `--blocked-by` を省略する。

Record the created child Issue numbers with their local ID mapping.

### Choosing the Verification Criterion

Write exactly one verification criterion in 受入基準 for each child Issue. Go through the table from the top and use the first row that applies. If unsure, use the first row.

| `kind`      | What the task does                                                                                                                                                                                                                                            | Criterion to write                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `test`      | Changes behavior: fixes a bug in how code behaves (even if only configuration values change), adds or changes conditional logic, or otherwise changes what executed code does. Scripts, hooks, and the steps and conditions of CI workflows are executed code | `- [ ] 変わった動き（<動き>）を確かめるテストが追加・更新されている`                    |
| `unchanged` | Changes executed code or its dependencies without changing behavior: refactoring, dependency updates                                                                                                                                                          | `- [ ] 動きが変わっていないことを、<確かめ方（既存のテストの実行など）> で確かめてある` |
| `check`     | Changes no executed code: only documents (including the wording of `SKILL.md`), configuration values other than a bug fix, or research                                                                                                                        | `- [ ] <確かめ方> で確かめてある（新しいテストは足さない。理由: <理由>）`               |

- If the task has a `verification` field, use its `kind`, `how`, and `reason`. The exception is a task that the first row applies to: always write the `test` criterion for it, even if `verification` says otherwise, and tell the user that it was corrected.
- If `how` is missing for `test`, derive `<動き>` from the task's title and summary.
- For `unchanged`, if no existing test covers the code being changed, add `（先に、今の動きを確かめるテストを足す）` to the end of the criterion.
- `<確かめ方>` must be something that can actually be carried out and can fail, such as running a command, an official validator, or looking at the screen.
- For `check`, do not ask for tests anywhere else in the Issue (実装要件, 実装ヒント, 実装前チェックリスト).
- This also applies when following `.github/ISSUE_TEMPLATE/task-child.md`: replace every line in that template that asks for tests or another check with the single criterion chosen here.

---

## Step 3: Update the "Child Issue List" section of the parent Issue

```bash
gh issue edit [親Issue番号] \
  --body "[子 Issue リストセクションを子Issue番号・タイトル・URLで埋めた更新後のBody全文]"
```

Example of updated child Issue list section:

```markdown
## 子 Issue リスト

- #2（依存: なし）
- #3（依存: #2）
- #4（依存: #2）
- #5（依存: #3, #4）
```

---

## Output Format

After creating and linking all Issues, report in the following format:

```
📋 親Issue

#[番号] - [タイトル]
[URL]
🏷️ ラベル: [ラベル1], [ラベル2]

📦 子Issue（実装タスク）

1. #[番号] - [タイトル]
   [URL]
   🏷️ ラベル: [ラベル1], [ラベル2]
   依存関係: [なし / #番号1, #番号2]

---
📊 Issue構造

📋 #[親番号] [親タイトル]
├── 📦 #[子番号] [子タイトル]
│   └── 📦 #[子番号] [子タイトル]
└── 📦 #[子番号] [子タイトル]

---
🎯 次のステップ

1. 実装開始: #[最初のタスク番号]から着手してください
2. 並列実装可能: [並列実装できるタスクがあれば記載]
3. 進捗管理: 親Issue #[番号]で全体の進捗を確認できます
4. PRの作成: 各Issueごとに1つのPRを作成してください
```

---

## Notes

- If Issue creation fails, check the error message and identify permission, authentication, or network issues and report them.

## Additional Resources

- **`references/label-patterns.md`** — Generic pattern mapping table for layer labels
- **`examples/task-child.md`** — 子 Issue 本文の記述例（`learning_context` を含む完全サンプル）
