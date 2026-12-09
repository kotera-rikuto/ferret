/**
 * GA4 へ送るのは画面の種類まで。クエリ文字列やハッシュは呼び出し側から受け取らず、
 * URL に現れるレコード ID も送らない。
 *
 * メールアドレス、認証コード、回答文などを将来 URL パラメータへ置いた場合にも、
 * page_view へ紛れ込ませないための境界。
 */
export function analyticsPath(pathname: string): string {
  const pathOnly = pathname.split(/[?#]/, 1)[0] || "/";
  return pathOnly.replace(/^\/(problems|result|review)\/[^/]+$/, "/$1/:id");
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
