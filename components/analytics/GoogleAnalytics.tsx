"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { createAnalyticsPageView } from "@/lib/analytics/path";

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
    window.gtag ??= function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };

    if (window.__ferretGaMeasurementId !== measurementId) {
      window.gtag("js", new Date());
      window.gtag("config", measurementId, {
        // App Router の遷移を下で1回ずつ送るため、読み込み時の自動送信は止める。
        send_page_view: false,
        // 今回は基本アクセス解析だけ。広告向けのシグナルは送らない。
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      window.__ferretGaMeasurementId = measurementId;
    }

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

      window.__ferretGaLastRawPath = pageView.rawPath;
      window.__ferretGaLastLocation = pageView.location;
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
