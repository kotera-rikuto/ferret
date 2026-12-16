import { describe, expect, it } from "vitest";
import { googleAnalyticsMeasurementId } from "@/lib/analytics/config";
import { createGtag } from "@/lib/analytics/gtag";
import {
  analyticsPath,
  campaignQuery,
  createAnalyticsPageView,
} from "@/lib/analytics/path";

describe("Google Analytics", () => {
  it("本番で形式の正しい測定 ID があるときだけ有効になる", () => {
    expect(
      googleAnalyticsMeasurementId({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-JZ84V5H9JV",
      }),
    ).toBe("G-JZ84V5H9JV");

    const disabledEnvironments: NodeJS.ProcessEnv[] = [
      {
        NODE_ENV: "development",
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-JZ84V5H9JV",
      },
      {
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-JZ84V5H9JV",
      },
      {
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "invalid",
      },
    ];

    for (const env of disabledEnvironments) {
      expect(googleAnalyticsMeasurementId(env)).toBeNull();
    }
  });

  it("コマンドを配列ではなく Arguments として積む（配列は gtag.js に無視される）", () => {
    const dataLayer: unknown[] = [];
    createGtag(dataLayer)("event", "page_view", { page_path: "/" });

    expect(dataLayer).toHaveLength(1);
    expect(Object.prototype.toString.call(dataLayer[0])).toBe("[object Arguments]");
    expect(Array.from(dataLayer[0] as ArrayLike<unknown>)).toEqual([
      "event",
      "page_view",
      { page_path: "/" },
    ]);
  });

  it("動的なレコード ID を解析用パスへ含めない", () => {
    expect(analyticsPath("/problems/550e8400-e29b-41d4-a716-446655440000")).toBe(
      "/problems/:id",
    );
    expect(analyticsPath("/result/42")).toBe("/result/:id");
    expect(analyticsPath("/review/secret-record-id")).toBe("/review/:id");
    expect(analyticsPath("/settings")).toBe("/settings");
    expect(analyticsPath("/login?email=person@example.com#reset")).toBe("/login");
  });

  it("クエリからは UTM の3つだけを残す", () => {
    expect(
      campaignQuery("?utm_source=x&code=abc123&utm_medium=social&email=a@b.test&utm_campaign=week_1"),
    ).toBe("?utm_source=x&utm_medium=social&utm_campaign=week_1");
    expect(campaignQuery("?code=abc123&utm_content=other")).toBe("");
    expect(campaignQuery("")).toBe("");
  });

  it("UTM の名前でも、想定外の形の値は通さない", () => {
    expect(campaignQuery("?utm_source=person@example.com&utm_medium=social")).toBe(
      "?utm_medium=social",
    );
    expect(campaignQuery(`?utm_campaign=${"a".repeat(101)}`)).toBe("");
    expect(campaignQuery("?utm_source=a%26code%3Dsecret")).toBe("");
  });

  it("初回と画面遷移を1件ずつ送り、同じ画面の再マウントは送らない", () => {
    const first = createAnalyticsPageView({
      pathname: "/problems/42",
      origin: "https://ferretcode.com",
      title: "問題",
      initialReferrer: "https://example.com",
    });
    expect(first).toEqual({
      rawPath: "/problems/42",
      location: "https://ferretcode.com/problems/:id",
      parameters: {
        page_title: "問題",
        page_location: "https://ferretcode.com/problems/:id",
        page_path: "/problems/:id",
        page_referrer: "https://example.com",
      },
    });

    expect(
      createAnalyticsPageView({
        pathname: "/problems/42",
        origin: "https://ferretcode.com",
        title: "問題",
        previousRawPath: first!.rawPath,
        previousLocation: first!.location,
      }),
    ).toBeNull();

    const next = createAnalyticsPageView({
      pathname: "/result/42?answer=送信しない回答#detail",
      origin: "https://ferretcode.com",
      title: "結果",
      previousRawPath: first!.rawPath,
      previousLocation: first!.location,
    });
    expect(next?.parameters).toEqual({
      page_title: "結果",
      page_location: "https://ferretcode.com/result/:id",
      page_path: "/result/:id",
      page_referrer: "https://ferretcode.com/problems/:id",
    });
  });
});
