# Quick WebArchive

💾Chrome extension for [web.archive.org](https://web.archive.org/)

![](img/quick-webarchive.png)

Quick WebArchiveはChromeから[web.archive.org](https://web.archive.org/)にページの保存を依頼する拡張機能です。個人的に欲しかったので作りました。

保存に使う専用APIはまだ開発中です。拡張機能を読み込んで画面を確認できますが、APIに接続できないとページを保存できません。改善のプルリクエストを歓迎します。

## Chromeで画面を確認する

1. このリポジトリを手元に用意し、Chromeで `chrome://extensions` を開きます。
2. デベロッパーモードをオンにし、[Chromeの手順](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world?hl=ja)に沿って `manifest.json` があるフォルダを読み込みます。
3. 拡張機能のメニューから「Quick WebArchive」を開き、URLの入力欄と「Save」ボタンが表示されることを確認します。

「Save」を押すと入力したURLを専用APIに送信します。`example.org/page` のように `https://` を省いた入力は、`https://` を補って送信します。外部に送信せずに保存の成功や失敗を試すには、リポジトリのルートで次のテストを実行してください。Node.jsを使い、APIからの応答を模擬します。

```sh
node --test tests/popup.test.cjs
```

## Feedback / 要望・不具合報告

不具合報告や機能要望は、人間・AI エージェントのどちらからでも統一窓口へ送れます（個人情報や API キーなどの秘密情報は含めないでください）。

- 仕様・Web 案内: https://kan.2-38.com/feedback
- AI エージェント向けスキル: https://kan.2-38.com/SKILL.md
- 公開 MCP: `https://kan.2-38.com/mcp`（`get_feedback_challenge` → `submit_feedback`、`project: "kandotrun/webarchives"`）
