# Ferret のデータベース

![Ferret のデータベース ER図](ferret-er-diagram.png)

## 図の読み方

- **ユーザー 1人 → 回答は複数件**。回答にはユーザーIDと問題IDが記録されます。
- **問題 1つ → 回答は複数件**。回答・採点結果は `user_attempts` に保存されます。
- **実線**はDBの外部キー、**点線**はIDを持つが外部キーで結ばれていない関係です。
- `PK` は主キー（行を一意に識別するID）、`FK` は外部キー（別の表の行を指すID）です。
- `NULL可` は値が空でもよい項目です。

## カラム一覧

### users — ユーザー

| カラム | 意味 |
|---|---|
| `id` (PK) | ユーザーID。Supabase Auth のIDと同じ |
| `plan` | プラン |
| `xp` | XP（現在未使用） |
| `created_at` | 登録日時 |

### problems — 問題

| カラム | 意味 |
|---|---|
| `id` (PK) | 問題ID |
| `order` | 表示順 |
| `title` | 問題タイトル |
| `language` | 使用言語 |
| `code` | 出題コード |
| `context` | 実行結果など（NULL可） |
| `scenario` | 問題の場面説明（NULL可） |
| `prerequisite` | 前提知識（NULL可） |
| `question` | 設問 |
| `model_answer` | 模範解答 |
| `keywords` | キーワード採点用データ（JSON） |
| `reading_type` | 読解タイプ |
| `rubric_items` | AI採点の基準（JSON） |
| `difficulty` | 難易度 |
| `created_at` | 作成日時 |

### user_attempts — 回答・採点結果

| カラム | 意味 |
|---|---|
| `id` (PK) | 回答記録ID |
| `user_id` (FK → users) | 回答したユーザー |
| `problem_id` (FK → problems) | 回答した問題 |
| `answer` | ユーザーの回答文 |
| `keyword_score` | キーワード採点点 |
| `deep_score` | AI採点点 |
| `total_score` | 合計点 |
| `ai_feedback` | AIフィードバック |
| `ai_praise` | よかったところ（NULL可） |
| `ai_next_focus` | 次の一歩（NULL可） |
| `scoring_method` | 採点方法 |
| `axes` | 観点ごとの判定結果（JSON、NULL可） |
| `grader_version` | 採点器のバージョン |
| `answer_hash` | 同一回答の再送判定用ハッシュ |
| `is_provisional` | 判定保留かどうか |
| `contradiction` | 矛盾判定が発生したか |
| `usage` | AI利用情報（JSON、NULL可） |
| `created_at` | 回答日時 |

### problem_feedback — 問題への報告

| カラム | 意味 |
|---|---|
| `id` (PK) | 報告ID |
| `user_id` (FK → users) | 報告したユーザー |
| `problem_id` (FK → problems) | 対象の問題 |
| `attempt_id` (FK → user_attempts) | 対象の回答（NULL可。回答削除時はNULL） |
| `kind` | 報告の種類（採点への異議／問題の誤り） |
| `comment` | コメント（NULL可） |
| `created_at` | 報告日時 |

### subscriptions — サブスクリプション

| カラム | 意味 |
|---|---|
| `id` (PK) | 契約記録ID |
| `user_id` (FK → users) | 契約したユーザー |
| `stripe_customer_id` | Stripeの顧客ID |
| `stripe_subscription_id` | Stripeの契約ID |
| `plan` | 契約プラン |
| `status` | 契約状態 |
| `current_period_end` | 契約期間の終了日時 |
| `created_at` | 作成日時 |

### ai_usage_daily — AI採点の利用数

| カラム | 意味 |
|---|---|
| `jst_date` (PKの一部) | 日本時間の日付 |
| `user_id` (PKの一部) | ユーザーID。外部キーなし。全体合計用のゼロUUID行もある |
| `used` | その日の利用数 |
| `updated_at` | 最終更新日時 |

> `subscriptions` はDB仕様書に記載されていますが、リポジトリ内のマイグレーションに作成定義を確認できていません。実DB上の存在は未確認です。
