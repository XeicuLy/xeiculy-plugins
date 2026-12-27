# stack-pr

個人開発におけるスタックPR（依存関係のあるIssue/PRの積み重ね）運用を、gh-stack公式のAIエージェント向けskillへ委譲する形で支援するプラグイン。

## 概要

スタックPRの運用（`gh stack` コマンド操作）は、gh-stackが公式配布するAIエージェント向けskillへ委譲する。これにより、`gh stack` コマンド仕様を本プラグイン側でreference化・保守する必要がなくなる。Issue間の依存関係グラフの解決は `stack-implement` が行い、個別Issueの実装は `dev-workflow:implement-issue` に委譲する。

## 機能

- **stack-implement**: 親Issueのsub-issueを、依存関係の順に1本のスタックPRとして実装する
  - sub-issueと `blockedBy` の関係から依存グラフを解決し、実装順序を1つに決める
  - 順序をユーザーが承認したあと、Issueごとに `dev-workflow:implement-issue` → `/create-commit:commit` → `gh stack push` を繰り返す
  - 最後のIssueが終わったら、スタック全体のPRをまとめて作成する
  - 失敗したら止まる。そのスタックのブランチをチェックアウトして、同じ親Issue番号で実行し直すと、残りのIssueから再開する

## 使い方

親Issueの番号を渡す:

```text
「#86 の子Issue群をスタックで実装して」
「依存Issue群をスタックPRで実装して」
```

sub-issueを持つ親Issueが必要。`task-planner` で作成したIssueは、そのまま使える。

## 前提条件

- `gh` CLI 2.94.0 以降がインストール済み・`gh auth login` でGitHub認証済みであること
- gh-stack extension がインストール済みであること:
  ```bash
  gh extension install github/gh-stack
  ```
- gh-stack公式のAIエージェント向けskillがインストール済みであること:
  ```bash
  gh skill install github/gh-stack skills/gh-stack/SKILL.md --agent claude-code --scope user
  ```
  `gh-stack` という名前のskillとして入る。`--scope user` を付けないと、作業中のリポジトリの中にskillのファイルが作られる。
- 次のプラグインがインストール済みであること: `dev-workflow`、`create-commit`

gh-stackのextensionかskillが見つからないときは、`stack-implement` が最初に入れ方を案内して止まる。

## インストール

```bash
/plugin install stack-pr@xeiculy-plugins
```

## 設計方針

- `gh stack` コマンドの実行はgh-stack公式skillへ委譲し、本プラグイン側で独自のコマンド仕様をreference化しない
- 個別Issueの実装ループは `dev-workflow:implement-issue` に委譲する
