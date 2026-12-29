/**
 * GA4 へ送る「出来事」。**送るのは回数を数えるための名前だけ**で、
 * 回答の文章・問題の ID・利用者の情報は付けない（プライバシーポリシーの約束）。
 *
 * 名前を足すときは、プライバシーポリシーの記載（app/privacy/page.tsx）も合わせること。
 */
export type AnalyticsEventName =
  /** メールの確認リンクが成功した（＝登録が完了した） */
  | "sign_up"
  /** 採点まで成功した回答を送った（上限超過・エラーは含めない） */
  | "answer_submitted"
  /** その回答でクリアした */
  | "problem_cleared";

type EventParams = Record<string, string | number | boolean>;

export function trackEvent(name: AnalyticsEventName, params?: EventParams): void {
  if (typeof window === "undefined") return;
  // 解析が無効な環境（開発・プレビュー）では gtag が無い。何もしない
  window.gtag?.("event", name, params);
}

/**
 * 登録の完了をブラウザへ伝える目印。`/auth/callback` が確認に成功した直後に置き、
 * 着いた画面で GA4 へ送ってから消す。値に意味は無く、5分で自然に消える。
 *
 * **HttpOnly にしないのはわざと**（ブラウザ側のスクリプトが読むため）。
 * 認証の情報は入っていないので、読まれても困らない。
 */
export const SIGNUP_MARK_COOKIE = "ferret_signup";
export const SIGNUP_MARK_MAX_AGE_SEC = 300;

export function hasSignupMark(cookieHeader: string): boolean {
  return cookieHeader
    .split(";")
    .some((part) => part.trim() === `${SIGNUP_MARK_COOKIE}=1`);
}

/** 目印があれば消して true を返す（同じ登録を2回数えない） */
export function consumeSignupMark(): boolean {
  if (typeof document === "undefined" || !hasSignupMark(document.cookie)) return false;
  document.cookie = `${SIGNUP_MARK_COOKIE}=; path=/; max-age=0; samesite=lax`;
  return true;
}
