/**
 * GA4 へ送るのは画面の種類まで。ハッシュ、URL に現れるレコード ID、
 * 下の `campaignQuery` が通す UTM 以外のクエリ文字列は送らない。
 *
 * メールアドレス、認証コード、回答文などを将来 URL パラメータへ置いた場合にも、
 * page_view へ紛れ込ませないための境界。
 */
export function analyticsPath(pathname: string): string {
  const pathOnly = pathname.split(/[?#]/, 1)[0] || "/";
  return pathOnly.replace(/^\/(problems|result|review)\/[^/]+$/, "/$1/:id");
}

const CAMPAIGN_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;

/**
 * 着地 URL のクエリから、流入元の判別に使う UTM だけを取り出す（無ければ空文字）。
 *
 * **許可リスト方式。** `code` のように渡してはいけない値を列挙して消す方式にすると、
 * 新しいパラメータを足した日に漏れる。値も英数字と `. _ -` に絞る
 * （UTM の名前でメールアドレスなどを載せられても通さない）。
 */
export function campaignQuery(search: string): string {
  const incoming = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const key of CAMPAIGN_KEYS) {
    const value = incoming.get(key);
    if (value && /^[A-Za-z0-9._-]{1,100}$/.test(value)) kept.set(key, value);
  }
  const query = kept.toString();
  return query ? `?${query}` : "";
}

export type AnalyticsPageView = {
  rawPath: string;
  location: string;
  parameters: {
    page_title: string;
    page_location: string;
    page_path: string;
    page_referrer?: string;
  };
};

/**
 * 送信する page_view を組み立てる。同じ画面の再マウントなら null にして二重送信を止める。
 * ブラウザに依存しない関数にして、GA4 へ渡す値そのものを単体テストできるようにする。
 */
export function createAnalyticsPageView({
  pathname,
  origin,
  title,
  previousRawPath,
  previousLocation,
  initialReferrer,
}: {
  pathname: string;
  origin: string;
  title: string;
  previousRawPath?: string;
  previousLocation?: string;
  initialReferrer?: string;
}): AnalyticsPageView | null {
  if (previousRawPath === pathname) return null;

  const pagePath = analyticsPath(pathname);
  const pageLocation = `${origin}${pagePath}`;
  const pageReferrer = previousLocation ?? initialReferrer;

  return {
    rawPath: pathname,
    location: pageLocation,
    parameters: {
      page_title: title,
      page_location: pageLocation,
      page_path: pagePath,
      ...(pageReferrer ? { page_referrer: pageReferrer } : {}),
    },
  };
}
