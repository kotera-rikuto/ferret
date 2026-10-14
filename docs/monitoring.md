# Supabase PostgreSQL の外部死活監視

## 推奨構成

UptimeRobot の無料 HTTP(s) monitor で `https://ferretcode.com/api/health` を5分間隔で監視し、通知先にメールを指定する。無料枠は50 monitors・5分チェックで、商用利用も可能と案内されている。Basic HTTP monitor は通常 HEAD を使うため、この Route Handler は HEAD にも対応し、GET と同じ DB 問い合わせを行う。

このリポジトリの `/api/health` は Vercel 上で動き、Supabase の `problems` テーブルに `id` を1件だけ問い合わせる。Vercel または Supabase/PostgreSQL のどちらかが利用できなければ HTTP 503 を返す。Supabase の Service Role Key は Vercel のサーバー環境変数からのみ読み、応答に DB 情報やキーを含めない。

## UptimeRobot の設定

1. Monitors → New → HTTP(s) を選ぶ。
2. URL に `https://ferretcode.com/api/health` を入力する。
3. Monitor Interval は無料枠の `5 minutes` を選択する。
4. Alert Contacts に通知先メールアドレスを追加し、Down と Up の両方の通知を有効にする。
5. 監視を作成する。認証情報やカスタムヘッダーは不要。

監視サービスに登録する URL は本番ドメインを使う。デプロイ前に Vercel の Production 環境へ `SUPABASE_SERVICE_ROLE_KEY` と `NEXT_PUBLIC_SUPABASE_URL` が設定されていることを確認する。キーを監視サービスの設定欄や URL に貼る必要はない。

## Better Stack を使う場合

1. Uptime → Monitors → Create monitor を選び、`URL becomes unavailable` を指定する。
2. URL に `https://ferretcode.com/api/health` を入力する。
3. Advanced settings → Request parameters で HTTP method を `GET` にする。認証方式と追加ヘッダーは設定しない。
4. 無料枠で設定できる3分間隔を選び、作成する。
5. 通知先にメールまたは Slack integration を設定する。

Better Stack の無料 Uptime は個人プロジェクト向けとして案内されている。利用条件と Uptime が無料プランで有効かを登録時に確認する。

## Supabase REST URL を直接監視する場合

`https://<project-ref>.supabase.co/rest/v1/` は PostgreSQL の ping endpoint として使わない。これは PostgREST の OpenAPI schema root で、Supabase は2026年3月11日から anon/publishable key によるアクセスを制限し、secret/service-role key が必要になった。さらに返すのは schema 情報で、アプリが必要とするテーブルへの実クエリ確認とは異なる。

`GET /rest/v1/<table>?select=<small-column>&limit=1` なら DB への読み取りを確認できる。通常は `apikey: <publishable key>` が必要で、対象テーブルへの role 権限も必要。`Authorization` はユーザー JWT で問い合わせる場合に使う。publishable/anon key は読み取り可能なテーブルと RLS が適切に設定済みのケースに限る。このアプリの `problems` テーブルはサーバー側 Service Role から読む設計なので、外部監視へ secret/service-role key を渡して直接監視する方式は採らない。

## 通知をテストする

1. Better Stack または UptimeRobot の通知設定からテスト通知を送信し、メール/Slackに届くことを確認する。
2. 死活アラートも確認する場合、監視設定の URL を一時的に `https://ferretcode.com/this-path-does-not-exist` に変更する。次のチェックで 404 を検知して Down 通知が届いたら、すぐ `https://ferretcode.com/api/health` に戻す。
3. 戻した後、次のチェックで Up/Recovery 通知が届くことを確認する。

`/api/health` 自身を壊すテスト用スイッチや公開クエリパラメーターは設けない。テスト中は本番の監視設定を一時変更するため、終了後に必ず元の URL に戻す。

## 制限

これは障害の検知と通知で、自動復旧はしない。Vercel 自体が停止した場合も monitor は Down を知らせるが、Supabase の細かな原因までは特定しない。LINE Notify は2025年3月31日に終了している。LINE へ届けるには LINE Official Account の Messaging API 等の別構成が必要。
