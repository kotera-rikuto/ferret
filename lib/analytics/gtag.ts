/**
 * dataLayer へコマンドを積む関数を作る。
 *
 * **`arguments` をそのまま積むこと。** gtag.js は Arguments オブジェクトだけを
 * コマンドとして読み、同じ中身の配列（`...args` を push したもの）は黙って無視する。
 * エラーも警告も出ず、タグの検出も通るので、壊れても GA4 の受信が0件になるまで気づけない。
 */
export function createGtag(dataLayer: unknown[]): (...args: unknown[]) => void {
  return function gtag() {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  } as (...args: unknown[]) => void;
}
