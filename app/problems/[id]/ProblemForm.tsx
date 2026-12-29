"use client";

import { useCallback, useId, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ANSWER_MIN_CHARS, ANSWER_MAX_CHARS } from "@/lib/ai/compose";
import { trackEvent } from "@/lib/analytics/events";
import { CTA_PRIMARY_LABEL } from "@/lib/seo/site";
import { IconInfo } from "@/components/ui/icons";
import { MascotMotion } from "@/components/ui/MascotMotion";

// model_answer / rubric_items は意図的に含めない。
// クライアントに渡すと模範回答が見えてしまう
export type ProblemForDisplay = {
  id: number;
  title: string;
  code: string;
  question: string;
};

/** localStorage の下書きを初回描画で読むための購読なしストア。サーバー描画時は null */
const subscribeNothing = () => () => {};

/**
 * @param signedIn ログイン済みか。**false のとき採点APIを一度も呼ばない**（C13）。
 *                 採点は1回ごとに実費が出て、上限はすべて `user_id` に紐づいている。
 *                 未ログインで呼んでもサーバーは 401 を返すが、
 *                 ここで止めておけば「登録してください」という案内が
 *                 通信の失敗としてではなく、そのままの意味で出せる
 */
export function ProblemForm({
  problem,
  signedIn,
}: {
  problem: ProblemForDisplay;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  /**
   * 「採点は登録した人向け」の案内を出しているか（C13・オーナー判断 2026-09-11）。
   *
   * **入力欄は出したうえで、押した時点で案内する。**
   * 書く前に伝えると、読んだだけで離れる人に「ここから先は有料です」の形で届く。
   * 書き終えた人には、その回答がそのまま登録したくなる理由になる。
   *
   * **書いた内容は消さない。** 下書きは下の `handleChange` が
   * その都度 localStorage に入れているので、登録を済ませて同じステージを開けば
   * 「前回の下書きを復元しました」でそのまま出てくる（持ち回りの仕組みを別に作っていない）。
   * **そのことを案内文には書かない**（オーナー判断 2026-09-12）── 説明を重ねるより
   * 「何が要るのか」の1行だけを残すほうが伝わる。復元は開き直した画面のほうが示す
   */
  const [signupPrompt, setSignupPrompt] = useState(false);

  /**
   * 案内が出たら、その位置まで画面を送る。
   *
   * **これが無いと「押しても何も起きない」ように見える。** 実測（1280×900・C13）で
   * 案内は y=990 に出る ── 送信ボタンは画面下に貼り付いている（`lg:fixed`）ので、
   * 押した指の位置から 90px 下、つまり**画面の外**に案内が現れることになる。
   * 375×780 でも y=778 で、下端ぎりぎりに隠れる。
   *
   * 動きは `prefers-reduced-motion` を見て切り替える（`app/globals.css` と同じ方針）。
   * 関数の中身を `useCallback` で固定してあるのは、**この ref を毎回作り直すと
   * 1文字打つたびに画面が飛ぶ**ため（React は ref の関数が変わるたびに呼び直す）
   */
  const scrollPromptIntoView = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }, []);
  /**
   * 1日の上限に達したときの案内（判定保留）。**error と分けてある。**
   *
   * 同じ状態にすると赤字の「エラー」として出る。上限は失敗ではないし、
   * ネガティブに見せない制約もある（CLAUDE.md）。文面はサーバーが返す
   * （app/api/score/route.ts の provisionalMessage。上限値を画面に書かないため）
   */
  const [quotaNotice, setQuotaNotice] = useState("");
  // 注記を回答欄の説明として結び付けるための id（下の noticeId の用途は E-455 の注参照）
  const noticeId = useId();

  // 書きかけの回答は端末に残す。×やリロードの一発で長文が消えるのは
  // 解約級の体験なので、確認ダイアログではなく「消えない」ほうで守る。
  // effect での setState は lint（react-hooks/set-state-in-effect）で禁止なので、
  // 「編集前は下書き、編集し始めたら編集値」の合成で復元する
  const draftKey = `ferret:draft:${problem.id}`;
  const storedDraft = useSyncExternalStore(
    subscribeNothing,
    () => localStorage.getItem(draftKey),
    () => null,
  );
  const [edited, setEdited] = useState<string | null>(null);
  const answer = edited ?? storedDraft ?? "";
  const restored = edited === null && Boolean(storedDraft);

  function handleChange(value: string) {
    setEdited(value);
    if (value) localStorage.setItem(draftKey, value);
    else localStorage.removeItem(draftKey);
  }

  const length = answer.trim().length;
  const tooShort = length < ANSWER_MIN_CHARS;
  const tooLong = length > ANSWER_MAX_CHARS;

  async function handleSubmit() {
    if (tooShort || tooLong) return;

    // 未ログインはここで折り返す。**`/api/score` を呼ばない**（上の signupPrompt の注）
    if (!signedIn) {
      setSignupPrompt(true);
      return;
    }

    setLoading(true);
    setError("");
    setQuotaNotice("");
    try {
      const res = await fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problem_id: problem.id, answer }),
      });

      if (!res.ok) {
        // サーバーが返した理由をそのまま出す。
        // 「採点中にエラーが発生しました」に潰すと、文字数不足なのか
        // 通信障害なのかが分からず、直しようがなくなる
        const body = await res.json().catch(() => null);

        // 上限に達した回は AI を呼んでいないので点数が出ない（判定保留）。
        // リザルト画面へ進めないのは、あちらが is_provisional = false で絞ったうえで
        // 「行が無ければ問題画面へ戻す」ため ── 進めても跳ね返されるだけになる。
        // **下書きも消さない。** あすそのまま出せるようにしておく
        if (body?.code === "quota_exceeded" && body?.error) {
          setQuotaNotice(body.error);
          setLoading(false);
          return;
        }

        setError(
          body?.error ??
            "採点が完了しませんでした。入力はそのままなので、もう一度お試しください。",
        );
        setLoading(false);
        return;
      }

      // アクセス解析へは「回答した・クリアした」の事実だけを送る。回答の文章や問題の ID は付けない
      const scored = await res.json().catch(() => null);
      trackEvent("answer_submitted");
      if (scored?.cleared === true) trackEvent("problem_cleared");

      // 採点まで終わった回答の下書きは役目を終えたので消す
      localStorage.removeItem(draftKey);
      // スコアはリザルト画面が user_attempts から読むのでURLには載せない
      router.push(`/result/${problem.id}`);
    } catch {
      // 入力は保持したまま再挑戦できるようにする
      setError("通信が届きませんでした。接続を確認してもう一度お試しください。");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={answer}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="回答を入力してください..."
        rows={7}
        // OpenAI 送信の注記を、この欄の説明として結び付ける。
        // 注記は DOM 上では送信ボタンの後ろにある（E-455 の対処。下のフッター参照）ので、
        // 読み上げで順に辿ると「書いた後」に流れてしまう。ここで結び付けておけば
        // 回答欄に入った時点で読まれ、書き始める前に届く
        aria-describedby={noticeId}
        className="resize-y rounded-2xl border-2 border-line bg-panel px-4.5 py-4 text-[15px] leading-loose outline-none focus:border-brand placeholder:text-locked-ink"
      />

      <div className="flex items-center justify-between text-xs font-bold">
        <span className="text-muted">
          {restored
            ? "前回の下書きを復元しました"
            : tooShort
              ? `あと ${ANSWER_MIN_CHARS - length} 文字`
              : tooLong
                ? `${length - ANSWER_MAX_CHARS} 文字オーバー`
                : " "}
        </span>
        <span className={tooLong ? "text-danger" : "text-muted"}>
          {length} / {ANSWER_MAX_CHARS}
        </span>
      </div>

      {error && <p className="text-danger text-sm">{error}</p>}

      {/* 判定保留の案内。赤字にせず、注記と同じ落ち着いた見た目で出す */}
      {quotaNotice && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-2xl border-2 border-line bg-panel px-4 py-3.5 text-sm font-bold leading-relaxed text-muted"
        >
          <IconInfo size={16} className="mt-0.5 shrink-0" />
          <span>{quotaNotice}</span>
        </p>
      )}

      {/*
       * 採点は登録した人向け、という案内（C13）。
       *
       * **「できません」とは書かない**（ネガティブワード禁止・CLAUDE.md）。
       * **1行だけにする**（オーナー判断 2026-09-12）── 何が要るのかを言えば足りる。
       * 下書きが残ることや採点の中身まで説明すると、押した手を止めるだけの文章量になる。
       * 文言に「無料」を直書きしないのは、課金を始めた日に嘘が残らないようにするため
       * （`CTA_PRIMARY_LABEL` は `SITE_IS_FREE` から来る）
       */}
      {signupPrompt && (
        <div
          ref={scrollPromptIntoView}
          role="status"
          className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-panel px-4.5 py-4"
        >
          <p className="text-sm font-extrabold leading-relaxed">
            採点をするにはフェレットへの登録が必要です。
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Link
              href="/register"
              className="rounded-2xl border-b-5 border-brand-deep bg-brand px-7 py-3 text-center text-[15px] font-extrabold tracking-wide text-white active:translate-y-[3px] active:border-b-2"
            >
              {CTA_PRIMARY_LABEL}
            </Link>
            <Link
              href={`/login?next=${encodeURIComponent(`/problems/${problem.id}`)}`}
              className="rounded-2xl px-4 py-3 text-center text-[13px] font-extrabold text-brand-deep underline"
            >
              アカウントをお持ちの方
            </Link>
          </div>
        </div>
      )}

      {/*
       * 送信は下部固定フッター。スクロール位置に関係なく常に押せる場所に置く。
       *
       * **狭い画面では固定しない**（E8・オーナー判断 2026-08-19）。
       * `position: fixed` の要素は仮想キーボードが出ても画面の下端に貼り付いたままなので、
       * スマホでは回答を書き始めた瞬間に「回答する」がキーボードの裏へ入る。
       * ここは**回答欄のすぐ下**に流し、キーボードと一緒にスクロールさせる。
       * 注記の文言は短くしない（仕様書 §9.5 の法務要件は常時表示を求めており、
       * 縮めた一文に差し替える判断はこのタスクの範囲外）。
       *
       * 固定と非固定で見た目が割れないよう、枠線と背景も同じ境目で切り替える。
       * 流しているあいだは画面幅いっぱいの帯にする理由が無く、上の入力欄と揃うほうが自然
       */}
      <footer className="mt-2 border-t-2 border-line pt-4 lg:fixed lg:inset-x-0 lg:bottom-0 lg:z-30 lg:mt-0 lg:bg-panel lg:pt-0">
        {/*
         * **並び順に意味がある（E-455）。**
         *
         * DOM 上は 送信ボタン → 注記 の順で、見た目だけ flex の order で入れ替えている。
         * 素直に「注記 → ボタン」と書くと、回答欄から Tab を1回押したときに当たるのが
         * 注記の中の「くわしく」リンクになり、**キーボードだけで「入力 → Tab → Enter」と
         * 送信できる導線が1手増える**（C2 でリンクを足したときに起きた）。
         * 見た目の左右は order で保つので、目で見える並びは変わらない。
         *
         * 読み上げの順が変わる点は、回答欄の aria-describedby で補っている（上の textarea）。
         *
         * **幅は問題画面の `main` と同じ形にしてある**（`page.tsx` の 1088px の注）。
         * **右端のあき（メモ欄と同じ幅の空き箱）はここの見た目のためにある** ──
         * 入れないと、横並びのときに送信ボタンだけがメモ欄の下へ潜り込み、
         * 回答欄の右端と揃わなくなる。
         *
         * 狭い画面では横に並べる幅が無いので縦に積む（E8）。**積んでも順序は変えない** ──
         * order は縦並びでも効くので、目に見える並びは「注記 → ボタン」のまま保たれる。
         */}
        <div className="mx-auto flex max-w-3xl items-center lg:max-w-[1088px] lg:gap-8 lg:px-6 lg:py-4">
          <div className="flex min-w-0 flex-1 flex-col items-stretch gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
            <button
              onClick={handleSubmit}
              disabled={tooShort || tooLong || loading}
              className="order-2 w-full whitespace-nowrap rounded-2xl border-b-5 border-brand-deep bg-brand px-12 py-3.5 text-[15px] font-extrabold tracking-wide text-white active:translate-y-[3px] active:border-b-2 disabled:cursor-not-allowed disabled:border-locked-edge disabled:bg-locked disabled:text-locked-ink disabled:active:translate-y-0 disabled:active:border-b-5 lg:w-auto"
            >
              回答する
            </button>
            {/*
             * OpenAI 送信の注記は常時表示（仕様書 §9.5 の法務要件）。
             *
             * 送信の根拠と範囲はプライバシーポリシー第3条に書いてある。
             * 別タブで開くのは、回答を書いている途中に画面を差し替えないため
             * （下書きは localStorage に残るが、書きかけの人を動かさないほうがよい）。
             */}
            <p
              id={noticeId}
              className="order-1 flex items-center gap-2 text-[11px] font-bold leading-relaxed text-muted"
            >
              <IconInfo size={15} className="shrink-0" />
              <span>
                回答は採点のため OpenAI に送信されます。個人情報やひみつのコードは書かないでください。
                <Link
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-deep underline ml-1 whitespace-nowrap"
                >
                  くわしく
                </Link>
              </span>
            </p>
          </div>

          {/* メモ欄と同じ幅の空き。上の注のとおり、見た目を揃えるためだけの箱 */}
          <div
            aria-hidden="true"
            className="hidden w-72 shrink-0 lg:block"
          />
        </div>
      </footer>

      {/*
       * 採点待ち。実測 1.2〜4.3 秒かかるので、マスコットの演出で待ち時間を埋める。
       * **動きの1周は 1.3 秒**にしてある（globals.css）。待ち時間より長いと、
       * 1周する前に画面が切り替わって尻切れになる。
       */}
      {loading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-bg/95">
          <MascotMotion motion="thinking" className="w-36" />
          <p className="text-base font-extrabold">フェレットがコードを読んでいます</p>
          <div className="flex gap-2">
            <span className="size-2.5 animate-blink rounded-full bg-brand" />
            <span className="size-2.5 animate-blink rounded-full bg-brand [animation-delay:0.2s]" />
            <span className="size-2.5 animate-blink rounded-full bg-brand [animation-delay:0.4s]" />
          </div>
        </div>
      )}
    </div>
  );
}
