const GA_MEASUREMENT_ID = /^G-[A-Z0-9]+$/;

/**
 * GA4 を読み込んでよいときだけ測定 ID を返す。
 *
 * Vercel の Preview も NODE_ENV は production になるため、NODE_ENV だけでは
 * プレビュー閲覧まで本番データへ混ざる。Vercel 上では Production だけに絞り、
 * Vercel 以外の本番環境では NODE_ENV と ID の有無で判断する。
 */
export function googleAnalyticsMeasurementId(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (env.NODE_ENV !== "production") return null;
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") return null;

  const measurementId = env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
  return GA_MEASUREMENT_ID.test(measurementId) ? measurementId : null;
}
