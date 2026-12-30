# うさぎとかめメーター

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/meter-still-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/meter-still-light.png">
  <source media="(prefers-color-scheme: dark)" srcset="docs/meter-dark.webp">
  <img src="docs/meter-light.webp" width="560" alt="うさぎとかめが右へ走り、トークン残り38%、時間残り50%で、うさぎがかめの前に出て「使いすぎ 12pt」と表示されている">
</picture>

Claude Code の利用制限に対して、今のペースが速すぎないかを、うさぎとかめの競走で見せる Mac 用の小さなメーターです。

- **うさぎ**: 使ったトークンの割合
- **かめ**: 過ぎた時間の割合

うさぎが前にいれば使いすぎ、かめが前にいれば余裕があります。いつも最前面に出る横長の窓で、5時間制限と週間制限をボタンで切り替えられます。

> [!NOTE]
> 個人が作った非公式のツールで、Anthropic とは関係ありません。

## 仕組み

Claude のアーティファクトを Mac アプリとして入れ、手元のローカル MCP サーバーから使用量を読みます。

```mermaid
flowchart LR
  A["メーター<br>app/"] -->|3分ごと| B["ローカル MCP サーバー<br>mcp/server.js"]
  B -->|"claude -p /usage"| C["Claude Code"]
  classDef box fill:#eaf7e4,stroke:#17301a,color:#17301a
  class A,B,C box
```

サーバーにあるのは、引数なし・読み取り専用の `get_usage` だけです。サーバー自身は、使用量をファイルに保存したり、ほかのサービスへ送ったりしません。

## 必要なもの

- Mac と Claude デスクトップアプリ
- Claude Code（`claude` コマンドでログイン済みのもの）
- Node.js

macOS 26.7.3、Claude Code 2.1.358、Node.js 24.22.1 の Mac 1台でだけ動作を確認しています。

## 使い方

アーティファクトからローカル MCP サーバーを呼べるのは、今のところそのアーティファクトの所有者だけです。ほかの人のアーティファクトを開いても使えないので、自分用に作ります。

### 1. サーバーを Claude アプリに登録する

このリポジトリを clone し、Node.js の場所を調べます。

```bash
node -p process.execPath
```

`~/Library/Application Support/Claude/claude_desktop_config.json` の `mcpServers` に `claude-usage` を足します。すでにある設定は消さないでください。パスは2つとも絶対パスで書きます。

```json
{
  "mcpServers": {
    "claude-usage": {
      "command": "/path/to/node",
      "args": ["/path/to/this-repository/mcp/server.js"]
    }
  }
}
```

`command` に asdf などの shim を書くと、起動に失敗することがあります。上のコマンドが出したパスを使ってください。

### 2. Claude アプリを再起動する

アーティファクトから入れたアプリが1つでも開いていると、Claude は終了しても裏で動き続け、設定を読み直しません。そのアプリをすべて終了してから、Claude を終了して開き直します。

### 3. 自分のアーティファクトを作る

このリポジトリを Claude デスクトップアプリの Claude Code で開き、次のように頼みます。

```text
app/index.html と app/usage.js を、index.html と usage.js という名前で
新しいアーティファクトとして公開してください。
artifact.json の contract と capabilities をそのまま宣言してください。
共有範囲は自分だけのままにしてください。
```

### 4. Mac アプリとして入れる

できたアーティファクトを Claude アプリで開き、「Mac アプリとして入れる」を押します。起動したら「許可して始める」を押し、最前面での表示と `claude-usage` の読み取りを許可します。

## 困ったとき

| 表示 | 対処 |
|---|---|
| claude-usage が動いていません | 手順2のとおりに再起動する。直らなければ、設定の2つのパスを確かめる |
| 使用量の読み取りが許可されていません | 「⋯」メニューの「許可の設定…」で許可する |
| この環境ではローカル MCP を使えません | ブラウザではなく Mac アプリで開く。組織の設定で禁止されている場合は使えない |
| claude コマンドが見つかりません | `claude` を `~/.local/bin`、`/opt/homebrew/bin`、`/usr/local/bin` のどれかから実行できるようにする |

## 知っておいてほしいこと

- `claude -p /usage` の出力を文字として読み取っています。この使い方は公式ドキュメントで確認できておらず、Claude Code の更新で動かなくなることがあります。
- 手元で測ったときは、この読み取りでトークンも費用も消費しませんでした。質問として送られてしまう場合に備え、1回の上限を0.01ドルにしています。
- 会社の Mac や契約で使う場合は、組織のルールを確認してください。

## 開発

依存パッケージはありません。

```bash
node --test test/*.test.js
```

個人で作っているもので、Issue や Pull Request への対応は約束できません。

## 謝辞

うさぎとかめで進み具合を比べる見せ方は、kaakaa さんの記事「[Slidevでプレゼン時間管理のためにウサギとカメを表示する](https://zenn.dev/kaakaa/articles/slidev-rabbit-turtle)」を参考にしました。

## ライセンス

[MIT](LICENSE)
