import { spawnSync } from 'child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(repoRoot, 'dev-workflow/skills/resolve-pr-comments/scripts/pr-comments.sh');

let dir: string;
let bodyFile: string;

/** 渡された引数を1行ずつ記録するだけの偽の gh を PATH の先頭に置いて実行する */
function run(args: string[], ghExitCode = 0) {
  const log = join(dir, 'gh-args.log');
  const result = spawnSync(script, args, {
    encoding: 'utf-8',
    env: {
      PATH: `${join(dir, 'bin')}:/usr/bin:/bin`,
      GH_ARGS_LOG: log,
      GH_EXIT_CODE: String(ghExitCode),
    },
  });
  const ghArgs = existsSync(log) ? readFileSync(log, 'utf-8').trimEnd().split('\n') : null;
  return { status: result.status, stderr: result.stderr, ghArgs };
}

function expectRejected(args: string[]) {
  const { status, stderr, ghArgs } = run(args);
  expect(status).toBe(2);
  expect(stderr).not.toBe('');
  expect(ghArgs).toBeNull();
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pr-comments-'));
  mkdirSync(join(dir, 'bin'));
  const fakeGh = join(dir, 'bin', 'gh');
  writeFileSync(fakeGh, '#!/bin/sh\nprintf "%s\\n" "$@" > "$GH_ARGS_LOG"\nexit "$GH_EXIT_CODE"\n');
  chmodSync(fakeGh, 0o755);
  bodyFile = join(dir, 'pr-reply-345.md');
  writeFileSync(bodyFile, '対応しました。\n');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('pr-comments.sh: 正しい引数', () => {
  it.each([
    ['reviews', 'repos/{owner}/{repo}/pulls/12/reviews'],
    ['comments', 'repos/{owner}/{repo}/pulls/12/comments'],
    ['issue-comments', 'repos/{owner}/{repo}/issues/12/comments'],
  ])('fetch %s は GET で全ページを取得する', (kind, endpoint) => {
    const { status, ghArgs } = run(['fetch', kind, '12']);
    expect(status).toBe(0);
    expect(ghArgs).toEqual(['api', '--method', 'GET', '--paginate', endpoint]);
  });

  it('reply はスレッドの最初のコメントに、ファイルの本文で返信する', () => {
    const { status, ghArgs } = run(['reply', '12', '345', bodyFile]);
    expect(status).toBe(0);
    expect(ghArgs).toEqual([
      'api',
      '--method',
      'POST',
      'repos/{owner}/{repo}/pulls/12/comments/345/replies',
      '-F',
      `body=@${bodyFile}`,
    ]);
  });

  it('comment は PR レベルのコメントを、ファイルの本文で投稿する', () => {
    const { status, ghArgs } = run(['comment', '12', bodyFile]);
    expect(status).toBe(0);
    expect(ghArgs).toEqual([
      'api',
      '--method',
      'POST',
      'repos/{owner}/{repo}/issues/12/comments',
      '-F',
      `body=@${bodyFile}`,
    ]);
  });

  it('空白を含むパスの本文ファイルも、1つの引数のまま渡す', () => {
    const spaced = join(dir, 'with space');
    mkdirSync(spaced);
    const file = join(spaced, 'pr-reply-1.md');
    writeFileSync(file, '本文\n');
    expect(run(['comment', '12', file]).ghArgs?.at(-1)).toBe(`body=@${file}`);
  });

  it('gh が失敗したら、その終了コードを返す', () => {
    expect(run(['reply', '12', '345', bodyFile], 7).status).toBe(7);
  });
});

describe('pr-comments.sh: 追加の引数を拒否し、gh を呼ばない', () => {
  const extras = [
    ['--method', 'DELETE'],
    ['--method=DELETE'],
    ['-X', 'PATCH'],
    ['--hostname', 'evil.example.com'],
    ['--input', '/etc/passwd'],
    ['-f', 'body=x'],
    ['-H', 'X-Test: 1'],
    ['--delete-last'],
    ['--edit-last'],
    [''],
  ];

  it.each(extras)('reply の後ろの %s %s', (...extra) => {
    expectRejected(['reply', '12', '345', bodyFile, ...extra]);
  });

  it.each(extras)('comment の後ろの %s %s', (...extra) => {
    expectRejected(['comment', '12', bodyFile, ...extra]);
  });

  it.each(extras)('fetch の後ろの %s %s', (...extra) => {
    expectRejected(['fetch', 'comments', '12', ...extra]);
  });

  it('操作の前に置かれたフラグ', () => {
    expectRejected(['--method', 'DELETE', 'reply', '12', '345', bodyFile]);
  });
});

describe('pr-comments.sh: 不正な値を拒否し、gh を呼ばない', () => {
  it.each([[[]], [['delete', '12']], [['fetch', 'files', '12']], [['fetch', 'comments']], [['reply', '12', '345']]])(
    '操作や引数の数が合わない: %j',
    (args) => {
      expectRejected(args);
    },
  );

  it.each(['', '0', '-1', '1.5', 'abc', '12/../13', '12?x=1', '12 --method', '12\n13', '--input'])(
    '番号が正の整数でない: %j',
    (value) => {
      expectRejected(['fetch', 'comments', value]);
      expectRejected(['comment', value, bodyFile]);
      expectRejected(['reply', value, '345', bodyFile]);
      expectRejected(['reply', '12', value, bodyFile]);
    },
  );

  it.each(['secret.md', 'pr-reply-.md', 'pr-reply-abc.md', 'pr-reply-1.md.bak', 'x-pr-reply-1.md'])(
    '本文ファイルの名前が決まった形でない: %s',
    (name) => {
      const file = join(dir, name);
      writeFileSync(file, '本文\n');
      expectRejected(['reply', '12', '345', file]);
      expectRejected(['comment', '12', file]);
    },
  );

  it('本文ファイルの代わりの標準入力、存在しないファイル、空のファイル、ディレクトリ', () => {
    const empty = join(dir, 'pr-reply-2.md');
    writeFileSync(empty, '');
    const directory = join(dir, 'pr-reply-3.md');
    mkdirSync(directory);
    for (const file of ['-', join(dir, 'pr-reply-999.md'), empty, directory]) {
      expectRejected(['reply', '12', '345', file]);
    }
  });

  it('ほかのファイルを指すシンボリックリンク', () => {
    const secret = join(dir, 'secret.txt');
    writeFileSync(secret, 'token\n');
    const link = join(dir, 'pr-reply-4.md');
    symlinkSync(secret, link);
    expectRejected(['reply', '12', '345', link]);
  });
});
