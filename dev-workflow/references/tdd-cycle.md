# TDD Cycle Reference

Before implementing, decide for each acceptance criterion (or each review comment fix) whether it needs a test. Then complete **one at a time**: **RED → GREEN → REFACTOR** for those that need a test, the decided check for those that do not.

## Decide Whether to Write a Test

Go through the following in order and stop at the first that applies:

1. **The Issue says not to add tests** (e.g. 「新しいテストは足さない」) → no new test.
2. **It fixes a bug in how code behaves, or adds or changes logic with conditional branches** → write a test. The questions in step 3 are not a way around this. Code here means anything that is executed, including scripts, hooks, and CI logic; wording in documents such as a README or `SKILL.md` is not code.
3. **Any of these is true** → no new test.
   - If it breaks, will someone notice right away even without a test?
   - If it breaks unnoticed, is the harm small?
   - Would the test only copy values from a config file or document, rather than check behavior?
4. **Otherwise, or if unsure** → write a test.

For each one without a test, decide the following in one line each, before implementing:

- **How to check it**: something that can actually be carried out and can fail, such as running the command, an official validator, or looking at the screen. "Read it over" alone is not a check.
- **Why no test is needed**: which of the above applied.

Present the decisions to the user before implementing:

```text
| 受入基準 | テスト | 確かめ方 | テストを書かない理由 |
| -------- | ------ | -------- | -------------------- |
| <基準>   | 書く   | <テストで確かめる動き> | — |
| <基準>   | 書かない | <コマンド、公式の検証ツール、画面での確認など> | <理由> |
```

## Without a Test

Implement the change → carry out the decided check → report what was run and its result. If the check fails, fix the change and check again. Existing tests must still pass.

When there are multiple criteria, a later change can break one that was already checked. Once all of them are done, carry out every decided check again on the final state, and report those results.

If the work turns out to need conditional logic or a behavior fix after all, go through the decision above again from step 1, and tell the user if the result changes.

## When a Criterion Counts as GREEN

A criterion is GREEN when its test passes, or, if it was decided not to need a test, when the decided check has been carried out on the final state and confirmed it. A criterion with neither is not GREEN.

## Test What Behavior, Not Implementation

| Test this (behavior)                            | Not this (implementation detail)         |
| ----------------------------------------------- | ---------------------------------------- |
| HTTP status codes and response bodies           | Internal function arguments / call order |
| Database state changes (insert, update, delete) | Struct field values, type assertions     |
| Error response format and codes                 | Number of mock invocations               |

## RED → GREEN → REFACTOR

**RED**: Write a test describing the behavior of one acceptance criterion → run the test suite and confirm **failure**.
If the test does not fail, it is not correctly capturing the behavior — rewrite it.

**GREEN**: Write the minimum implementation to pass the test → run the test suite and confirm **all tests pass**.

**REFACTOR**: Remove duplication and improve naming → run the test suite and linter to confirm no regressions.

**REFACTOR**: Check whether the test written in GREEN depends on the implementation-detail side of the "Test What Behavior, Not Implementation" table; if so, rewrite it to test the behavior side, and revise the test name to describe what input produces what behavior instead of implementation details, without losing normal/error/boundary-value coverage → re-run the test suite and confirm no regressions.

**REFACTOR**: Tests that no longer serve a purpose (the behavior they covered is gone) or that duplicate another test may be deleted. Tell the user which tests were deleted and why. Never delete a test because it fails.

When there are multiple acceptance criteria, fully complete one before moving to the next RED.
