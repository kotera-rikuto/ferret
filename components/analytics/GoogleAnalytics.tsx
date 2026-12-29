"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { consumeSignupMark, trackEvent } from "@/lib/analytics/events";
import { createGtag } from "@/lib/analytics/gtag";
import {
  analyticsPath,
  campaignQuery,
  createAnalyticsPageView,
} from "@/lib/analytics/path";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __ferretGaMeasurementId?: string;
    __ferretGaLastRawPath?: string;
    __ferretGaLastLocation?: string;
  }
}

function initialReferrerOrigin(): string | undefined {
  if (!document.referrer) return undefined;

  try {
    // 外部サイトの URL パスやクエリを GA4 へ転送しない。流入元の origin だけで
    // 基本的な参照元分析には足りる。
    return new URL(document.referrer).origin;
  } catch {
    return undefined;
  }
}

export function GoogleAnalytics({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();

  useEffect(() => {
    window.dataLayer ??= [];
    // Google の標準スニペットと同じ形で、外部スクリプトの読み込み前に
    // コマンドを dataLayer へ積んでおく。
    window.gtag ??= createGtag(window.dataLayer);

    if (window.__ferretGaMeasurementId !== measurementId) {
      // config より前に置く。読み込み時の page_view は config が送るので、ここが無いと
      // その1件にアドレスバーの URL（クエリ・ID 込み）と参照元の全体が載る。
      window.gtag("set", {
        page_location: `${window.location.origin}${analyticsPath(pathname)}${campaignQuery(window.location.search)}`,
        page_referrer: initialReferrerOrigin() ?? "",
      });
      window.gtag("js", new Date());
      window.gtag("config", measurementId, {
        // 読み込み時の page_view は gtag.js に任せる（send_page_view: false にしても
        // 送られてきて、下からも送ると2件になった）。下で送るのは App Router の遷移だけ。
        // 今回は基本アクセス解析だけ。広告向けのシグナルは送らない。
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      window.__ferretGaMeasurementId = measurementId;
    }

    // メールの確認リンクから着いた直後だけ、登録の完了を1回送る（目印はすぐ消す）
    if (consumeSignupMark()) trackEvent("sign_up", { method: "email" });

    // 同じツリーが再マウントされても同一画面を二重に数えない。動的 ID は
    // 送信時には丸めるが、別レコードへの遷移は数えるため比較には生のパスを使う。
    if (window.__ferretGaLastRawPath === pathname) return;

    const frame = window.requestAnimationFrame(() => {
      const pageView = createAnalyticsPageView({
        pathname,
        origin: window.location.origin,
        title: document.title,
        previousRawPath: window.__ferretGaLastRawPath,
        previousLocation: window.__ferretGaLastLocation,
        initialReferrer: initialReferrerOrigin(),
      });
      if (!pageView) return;

      const isLanding = window.__ferretGaLastRawPath === undefined;
      window.__ferretGaLastRawPath = pageView.rawPath;
      window.__ferretGaLastLocation = pageView.location;
      // scroll など gtag.js が自分で送るイベントにも、丸めた URL を使わせる。
      window.gtag!("set", {
        // 着地した画面にいる間は UTM を残す。遷移した先には付けない。
        page_location: isLanding
          ? `${pageView.location}${campaignQuery(window.location.search)}`
          : pageView.location,
        page_referrer: pageView.parameters.page_referrer ?? "",
      });
      if (isLanding) return;
      window.gtag!("event", "page_view", pageView.parameters);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [measurementId, pathname]);

  return (
    <Script
      id="google-analytics"
      src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
      strategy="afterInteractive"
    />
  );
}
