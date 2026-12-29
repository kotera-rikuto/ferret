/**
 * アクセス解析のイベント（lib/analytics/events.ts）。
 * 開発サーバーでは GA4 のタグを読み込まないので、`window.gtag` に見張りを仕込み、
 * 画面が**何を渡そうとしたか**を見る（GA4 への送信そのものは本番ビルドで別に確かめる）。
 */

import { test, expect, stub, deepOutput, ANSWER } from "./support/fixtures";
import type { Page } from "@playwright/test";

async function spyOnGtag(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __events: unknown[][]; gtag: (...a: unknown[]) => void };
    w.__events = [];
    w.gtag = (...args: unknown[]) => {
      w.__events.push(args);
    };
  });
}

const events = (page: Page) =>
  page.evaluate(() => (window as unknown as { __events: unknown[][] }).__events);

async function submit(page: Page, problemId: number) {
  await page.goto(`/problems/${problemId}`);
  await page.getByPlaceholder("回答を入力してください...").fill(ANSWER);
  await page.getByRole("button", { name: "回答する" }).click();
}

test.describe("アクセス解析のイベント", () => {
  test("E-950 クリアした回答は answer_submitted と problem_cleared だけを送る（中身は渡さない）", async ({
    authedPage,
    problems,
  }) => {
    await spyOnGtag(authedPage);
    await stub.setOutput(deepOutput(["full", "full", "full", "full"]));
    await submit(authedPage, problems[0].id);
    await expect(authedPage).toHaveURL(new RegExp(`/result/${problems[0].id}`));

    const sent = await events(authedPage);
    expect(sent).toEqual([
      ["event", "answer_submitted", undefined],
      ["event", "problem_cleared", undefined],
    ]);
    // 回答の文章が、どの引数にも入っていない
    expect(JSON.stringify(sent)).not.toContain(ANSWER.slice(0, 10));
  });

  test("E-951 クリアしなかった回答は answer_submitted だけ", async ({
    authedPage,
    problems,
  }) => {
    await spyOnGtag(authedPage);
    await stub.setOutput(deepOutput(["none", "full", "full", "full"]));
    await submit(authedPage, problems[0].id);
    await expect(authedPage).toHaveURL(new RegExp(`/result/${problems[0].id}`));

    expect(await events(authedPage)).toEqual([["event", "answer_submitted", undefined]]);
  });
});
