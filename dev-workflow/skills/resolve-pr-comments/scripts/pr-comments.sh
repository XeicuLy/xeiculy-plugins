#!/usr/bin/env bash
#
# PR コメントの取得と返信だけを行う gh api のラッパー。
#
# allowed-tools のパターンは文字列の一致なので、後ろや途中に足された引数を拒否できない。
# ここで引数を1つずつ検証し、決まった形のリクエストだけを gh に渡す。
# 受け取った引数をフラグとして gh に渡すことはない。

set -euo pipefail

usage() {
  cat >&2 <<'USAGE'
使い方:
  pr-comments.sh fetch <reviews|comments|issue-comments> <PR番号>
  pr-comments.sh reply <PR番号> <reply_to_id> <本文ファイル>
  pr-comments.sh comment <PR番号> <本文ファイル>

本文ファイルの名前は pr-reply-<comment_id>.md にする。
USAGE
}

reject() {
  printf 'エラー: %s\n' "$1" >&2
  usage
  exit 2
}

require_arg_count() {
  [[ "$1" -eq "$2" ]] || reject "引数の数が合いません（追加の引数やフラグは受け付けません）"
}

require_id() {
  [[ "$2" =~ ^[1-9][0-9]*$ ]] || reject "$1 は正の整数で指定してください"
}

require_body_file() {
  [[ "${1##*/}" =~ ^pr-reply-[0-9]+\.md$ ]] || reject "本文ファイルの名前は pr-reply-<comment_id>.md にしてください"
  # 名前だけ合わせたリンクで、別のファイルの中身が投稿されるのを防ぐ
  [[ ! -L "$1" ]] || reject "本文ファイルにシンボリックリンクは使えません"
  [[ -f "$1" && -r "$1" && -s "$1" ]] || reject "本文ファイルが読めないか、空です"
}

post_body() {
  exec gh api --method POST "$1" -F "body=@$2"
}

[[ $# -ge 1 ]] || reject "操作を指定してください"

case "$1" in
  fetch)
    require_arg_count $# 3
    require_id "PR番号" "$3"
    case "$2" in
      reviews) endpoint="pulls/$3/reviews" ;;
      comments) endpoint="pulls/$3/comments" ;;
      issue-comments) endpoint="issues/$3/comments" ;;
      *) reject "取得できるのは reviews / comments / issue-comments だけです" ;;
    esac
    exec gh api --method GET --paginate "repos/{owner}/{repo}/$endpoint"
    ;;
  reply)
    require_arg_count $# 4
    require_id "PR番号" "$2"
    require_id "reply_to_id" "$3"
    require_body_file "$4"
    post_body "repos/{owner}/{repo}/pulls/$2/comments/$3/replies" "$4"
    ;;
  comment)
    require_arg_count $# 3
    require_id "PR番号" "$2"
    require_body_file "$3"
    post_body "repos/{owner}/{repo}/issues/$2/comments" "$3"
    ;;
  *)
    reject "使える操作は fetch / reply / comment だけです"
    ;;
esac
