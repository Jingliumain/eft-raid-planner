# EFT Raid Planner

**[Web版を開く](https://jingliumain.github.io/eft-raid-planner/)**　｜　[使い方](https://jingliumain.github.io/eft-raid-planner/guide.html)　｜　[Windows 版](https://github.com/Jingliumain/eft-raid-planner/releases/latest)

Escape from Tarkov で次のレイドを決めるための日本語 Web アプリです。進行中のタスクをマップ別にまとめ、持ち込む物と現地の目標を表示します。個人制作の非公式ツールです。

たとえば「タスク」で Shooting Cans を「進行中」にすると、「次の出撃」に Ground Zero が現れます。「出撃プランへ」を開くと、今回の目標と持ち物を確認できます。

## Web版を使う

リンクを開くだけで、登録やインストールなしで利用できます。初回のデータ取得にはインターネット接続が必要です。

- **アプリとして使う**　Chrome・Edge のメニューや、対応時に表示される「アプリをインストール」から追加できます。iPhone・iPad では Safari の共有メニューから「ホーム画面に追加」を選びます。
- **オフラインで使う**　「設定」に「オフライン起動の準備完了」と表示されたことを確認し、使用するモードと地図を接続中に一度開きます。アプリの新版を取得したときは、すべてのタブとアプリを閉じてから開き直します。
- **進捗を守る**　Web版はブラウザ内の IndexedDB に保存します。サイトデータの削除やプライベートブラウズの終了で消えることがあるため、定期的に「設定」→「JSONで保存」を使ってください。端末やブラウザ、Windows版との自動同期はありません。

### シーズンの進捗を通常 PvP に記録したとき

記録したブラウザで「シーズン PvP」→「設定」→「通常 PvP からコピー」を開き、追加件数とプレイヤー情報を確認します。今季と共通のタスク・ストーリーの状態、完了日時と目標ごとの進捗が対象です。今季に記録済みのタスクは目標ごとそのまま残します。未設定のプレイヤー情報・トレーダー情報と所持鍵も引き継ぎます。元の通常 PvP、過去のシーズン、PvE は変更しません。コピー直前の全モードは「取り込み前のJSONを保存」で書き出せます。退避は直近1回分です。

### Windows版から移す

1. Windows版の「設定」→「JSONで保存」でバックアップを取ります。
2. Web版の初回画面で「進捗を引き継ぐ」、または「設定」→「バックアップと復元」を開きます。
3. 「読み込む」で JSON を選びます。**Web版の全モードを置き換える**ので、確認画面で件数と削除対象を確認します。Windows版の保存データはそのまま残ります。

## 詳しい使い方

**[Windows版の操作ガイド（PDF・全8ページ）](https://github.com/Jingliumain/eft-raid-planner/releases/latest/download/EFT-Raid-Planner-Guide-ja.pdf)**

アプリ上部の「使い方」からガイドをオフラインで読めます。目次から目的の章へ移動できます。

- **01〜03** 初回登録、受注条件の確認、複数タスクの組み合わせ、持込品・回収品のチェック
- **04〜05** 地図のピンと階層、所持鍵の登録、指定武器の弾薬比較
- **06〜08** レイド結果の入力例、進捗の引っ越し・復元、Windows 警告やデータ更新のトラブル対応

## Windows版のインストール（任意）

[GitHub Releases](https://github.com/Jingliumain/eft-raid-planner/releases) から Windows x64 用の `EFT-Raid-Planner-x64-setup.exe` と `SHA256SUMS.txt` を同じフォルダに保存します。そのフォルダで PowerShell を開き、次のコマンドを実行してください。

```powershell
Get-FileHash .\EFT-Raid-Planner-x64-setup.exe -Algorithm SHA256
```

表示された Hash と、同じリリースの `SHA256SUMS.txt` の先頭にある値が一致することを確認してから実行してください。英字の大文字・小文字は区別しません。署名がないため Windows が警告を表示する場合があります。初回のデータ取得にはインターネット接続が必要です。

## 使い方

1. 右上でモードとレベル、初回画面で陣営を設定します。設定からトレーダーのLL・信頼度、Prestigeも登録できます。
2. 「タスク」で完了済みと進行中を登録します。Web版は標準で「進行中を先頭」がオンです。タスク名・トレーダー・必要Lv.・場所のボタンを押すと進行中とそれ以外の中でそれぞれ並び替え、もう一度押すと逆順になります。ゲームの「場所 ▼」と同じ順に全件を並べるには「進行中を先頭」をオフにして「場所」を押します。「×」で標準順に戻ります。複数選択で一括登録でき、確定した前提の候補も確認できます。受注可能表示は推定です。会話や特殊条件はゲーム内で確認し、詳細から手動修正できます。
3. 「ストーリー」で進行中の章を選びます。次の未完了の主要目標が対象になります。分岐や順序が違う場合は全目標を開いて調整してください。
4. 「次の出撃」で優先順と対象を選んで、マップごとの候補から今回のタスクにチェックを入れます。「アイテム・鍵」で登録した所持鍵も絞り込みに使えます。
5. 「出撃プラン」で出発前は「持っていくアイテム」を、レイド中は「現地で回収するアイテム」をチェックします。リセットは各欄ごとにでき、チェックだけで進捗は変わりません。時間や装備の制限は別欄に表示します。指定武器から対応弾を比較できます。「マップ」の線は直線距離による参考順です。同じタスクで近くにある回収地点は1つのピンにまとまります。「×4」は同じ目標の候補4か所、「2件」は別々の回収目標2件です。別のタスクや別の階のピンは分けて表示します。押すと拡大して個別に表示します。常に全地点を見たいときは「近い候補をまとめる」をオフにします。地図下の一覧からも番号を選んで拡大できます。ピンの吹き出しでオレンジのタスク名を押すと詳細が開き、Wikiがある場合は隣のボタンから直接開けます。対応ブラウザでは右上の全画面ボタンも使えます。右上の「階別図」で中央の枠内を比較でき、小地図や階ボタンで表示を切り替えられます。「全階」でピンを押すと推定階に切り替わり、地図下の目標を押すとその地点を拡大します。階不明のピンは全階で表示されます。緑の出口マークの名前は「脱出地点名」で表示を切り替えます。地図下の「脱出地点一覧」から選ぶと、その出口を拡大します。危険地帯や通行可否、実際の脱出条件は判定しません。
6. 帰還後は「レイド結果を記録」でゲーム内に残った進捗だけを登録します。死亡・ランスルー時の回収や脱出、特殊な失敗条件は詳細で手動調整してください。トレーダーへの報告後にタスクを完了にします。

## 鍵を揃えて出撃する（Web版）

「アイテム・鍵」→「鍵」で名前や番号を検索して「所持」を選びます。記録は進捗と同じモードに保存されます。「入手リスト」には進行中と今後の候補で未所持の鍵が並びます。マップ名やタスク名でも検索できます。

「出撃プラン」でマップを選ぶと、未達成の目標から「鍵OK」「場所次第」「一部可」「鍵待ち」の件数が分かります。「鍵OKの○件を選択」で鍵不要のタスクも含めて一括選択できます。「入手する鍵」を開くと今回選ばなかった分も確認できます。使用回数、FIR、他のプレイヤーによる解錠は判定しません。[判定例と参照したWiki](docs/key-rules.md)もご覧ください。

「場所次第」は、回収品の出現位置によって鍵が必要なタスクです。例えば Properties All Around では、不動産会社の2階左のオフィスに書類がある場合に REA が必要です。所持すると「鍵OK」に変わります。未所持の間も通常の出撃プランでは選択できます。

「マップ」を開くと、幅に余裕がある画面では進行中のタスク一覧が左から開きます。小さな画面や閉じた後は、地図左上の「進行中」を押します。出撃対象にチェックしたタスクが一覧の上に並び、番号から対応する地点を拡大できます。地図の全画面表示でも使えます。

## データと制約

- Refを解放するには、Skierの「Easy Money - Part 1」でポスターを貼り、報酬を受け取ります。トレーダーをRefにすると解放タスクも上部から開けます。「Ref解放」でも検索できます。シーズンPvPは通常PvPやPvEと依頼の内容・IDが異なります。先行登録の受注順と場所は参考情報です。実際の受注状況に合わせて手動で設定してください。
- Jaegerの「The Guiding Hand - Failed Retreat」は3モード共通の先行登録です。「タスク」→「すべて」で「Failed Retreat」を検索してください。目標と報酬は[日本語Wiki](https://wikiwiki.jp/eft/Jaeger/The%20Guiding%20Hand%20-%20Failed%20Retreat)、[攻略手順](https://outputlag.com/guides/tarkov-end-of-the-line/)、[タスクID](https://www.eftarkov.com/task/6afff81825e7cd0e1237ebb5)を参照。ReserveのWoods移動地点は[tarkov.devの地図データ](https://json.tarkov.dev/pvp-season/maps)を使用。兵舎のピンは建物の目安で、判定範囲と第1・第2の対応は未確認です。
- 進捗は通常PvP、PvE、シーズンID別に管理します。Windows版の保存先はアプリ設定ディレクトリ内の SQLite です。ゲームへのログインやログの監視はありません。モードごとに初回と24時間経過後の起動・切り替え時にデータを取得します。Web版でゲーム更新後に最新の配信内容を確認するには、対象モードを選び「設定」→「データ更新」を押します。「データとクレジット」にシーズン名、サブクエスト件数、端末での最終取得日時が表示されます。「タスク」→「シーズン限定」で今季の対象を表示します。「先行登録」は公式告知や攻略情報に基づく暫定データです。目標があるものは出撃プランにも反映し、未確定のものは進捗のみ記録できます。正式データに切り替わるときはタスク状態を引き継ぎます。目標ごとの達成数は再確認してください。キャッシュ済みの内容はオフラインでも参照できます。地図は初回表示時に取得します。階別図は対応マップで表示範囲の詳細画像を assets.tarkov.dev から読み込みます。オフラインでは保存済みのSVGを使用します。
- 「設定」で全モードのJSONを書き出せます。復元は全モードを置き換えます。確認画面で件数と削除対象を確認してください。復元や取り込みに成功すると、それまでの進捗を1回分だけ端末に退避します。「取り込み前のJSONを保存」で書き出し、「読み込む」で戻せます。TarkovTrackerの一部のバックアップ形式からは、選択モードの認識できた完了・失敗のみ統合できます。
- タスク報酬、受注条件、必要品、価格、座標はコミュニティデータに依存します。翻訳のない目標やストーリーは英語を含みます。経験値・後続解放・弾薬の対アーマー表示は比較用の推定です。地図に背景データがない場所では概略表示になります。
- ゲーム内の情報を優先してください。Battlestate Games との提携はありません。

## 開発

Web版の開発は Node.js 24 を使います。Windows版のビルドには Rust stable と [Tauri 2 の前提環境](https://v2.tauri.app/start/prerequisites/) も必要です。

```sh
npm ci
npm test
npx playwright install chromium
npm run smoke
npm run build:pages
npm run test:pages
npm run preview:pages
```

PWA のプレビューは表示された URL の `/eft-raid-planner/` を開きます。GitHub Actions は main の更新時にテストを実行し、`dist-pages/` のみ GitHub Pages にデプロイします。Windows版では `npm run tauri dev` と `npm run tauri build -- --bundles nsis` を使用します。

ブラウザでの開発は `npm run dev` を使います。開発用データは IndexedDB に別保存されます。`npm run smoke` は同梱の合成データを使います。実APIで確認する場合は環境変数 `LIVE_API=1` を設定してください。GitHub Actions では手動実行時にのみ実APIを使う別ジョブを起動します。GitHub Actions で Windows ビルドと起動を確認し、バージョンタグでリリースします。

ガイドの原稿は [public/guide.html](public/guide.html) です。Chromium と Noto Sans CJK JP を用意し、`npm run guide` で印刷用 PDF を `.cache/guide/` に出力できます。

## クレジット

このリポジトリの自作コードは MIT ライセンスです。ゲームの商標、外部データ、画像は各権利者に帰属します。外部素材を利用する本アプリは無料・非商用です。

- Ref関連の先行登録は[Skierの解放タスク](https://tarkov.help/en/quest/easy-money-1)、[シーズンのRef一覧](https://www.eftarkov.com/task?mode=season&trader=%E7%AB%9E%E6%8A%80%E5%9C%BA%E8%A3%81%E5%88%A4)、[モード別の資料](https://takefu.cn/html/ref/)、[通常PvPの共通地点・装備データ](https://json.tarkov.dev/regular/tasks)を参照。UNTARの追加目標は[シーズン2攻略](https://xpjournal.com/tarkov-season-2-quests/)と[In and Out の目標](https://tarkovforge.com/task-guide/untar-control-in-and-out)を参照し、依頼主はゲーム内画面に合わせてSkierとしています。
- シーズン2の先行情報は[公式告知](https://store.steampowered.com/news/app/3932890/view/759583093144161401)、[おーやさんの脱出地点まとめ](https://x.com/You_meany/status/2137020707322405008)、Output Lag の[脱出条件](https://outputlag.com/guides/tarkov-season-2-extracts-gps/)と[タスク攻略](https://outputlag.com/guides/tarkov-untar-control-tasks/)、[VGTimesのRerouting攻略](https://vgtimes.ru/guides/178832-untar-v-escape-from-tarkov-pravila-mirotvorcev-raciya-i-kvesty.html)を参照。金枠は12月27日の配信で追加された候補です。利用条件や必要額はレイド内の表示を優先してください。
- [tarkov.dev](https://tarkov.dev/api) のタスク、アイテム、トレーダー、マップ情報と [地図の座標設定](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json)
- [Shebuka ほかによるSVG地図](https://github.com/the-hideout/tarkov-dev-svg-maps) は [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。表示時に階層を切り替え、位置情報を重ねます。配布元の利用条件に従ってください。
- [szepiz/tarkov-quest-data](https://github.com/szepiz/tarkov-quest-data/blob/main/LICENSE.md) の地図用座標とストーリー情報（章データは TarkovTracker の tarkov-data-overlay 由来）
- [Escape from Tarkov Wiki](https://escapefromtarkov.fandom.com/) への攻略リンク
