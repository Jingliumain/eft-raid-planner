# EFT Raid Planner

Escape from Tarkov で次のレイドを決めるための日本語 Windows アプリです。進行中のタスクをマップ別にまとめ、持ち込む物と現地の目標を表示します。個人制作の非公式ツールです。

## インストール

[GitHub Releases](https://github.com/Jingliumain/eft-raid-planner/releases) から Windows x64 用の `setup.exe` を取得して実行してください。初回のデータ取得にはインターネット接続が必要です。署名なしのため Windows が警告を表示する場合があります。配布元と SHA256SUMS.txt を確認してください。

1. 右上でモードとレベル、初回画面で陣営を設定します。設定からトレーダーのLL・信頼度、Prestigeも登録できます。
2. 「タスク」で完了済みと進行中を登録します。複数選択で一括登録でき、確定した前提の候補も確認できます。受注可能表示は推定です。会話や特殊条件はゲーム内で確認し、詳細から手動修正できます。
3. 「ストーリー」で進行中の章を選びます。次の未完了の主要目標が対象になります。分岐や順序が違う場合は全目標を開いて調整してください。
4. 「次の出撃」で優先順と対象を選んで、マップごとの候補から今回のタスクにチェックを入れます。「アイテム・鍵」で登録した所持鍵も絞り込みに使えます。
5. 「出撃プラン」で持ち物と条件を確認します。指定武器から対応弾を比較できます。「マップ」の線は直線距離による参考順です。全階のピンと脱出候補が表示されます。危険地帯や通行可否、実際の脱出条件は判定しません。
6. 帰還後は「レイド結果を記録」でゲーム内に残った進捗だけを登録します。死亡・ランスルー時の回収や脱出、特殊な失敗条件は詳細で手動調整してください。トレーダーへの報告後にタスクを完了にします。

## データと制約

- 進捗は通常PvP、PvE、シーズンID別で、Windowsのアプリ設定ディレクトリ内の SQLite に保存します。ゲームへのログインやログの監視はありません。モードごとに初回と24時間経過後の起動・切り替え時にデータを取得します。キャッシュ済みの内容はオフラインでも参照できます。地図は初回表示時に取得します。
- 「設定」で全モードのJSONを書き出せます。復元は全モードを置き換えます。TarkovTrackerの一部のバックアップ形式からは、選択モードの認識できた完了・失敗のみ統合できます。
- タスク報酬、受注条件、必要品、価格、座標はコミュニティデータに依存します。翻訳のない目標やストーリーは英語を含みます。経験値・後続解放・弾薬の対アーマー表示は比較用の推定です。地図に背景データがない場所では概略表示になります。
- ゲーム内の情報を優先してください。Battlestate Games との提携はありません。

## 開発

Node.js 24、Rust stable、[Tauri 2 の前提環境](https://v2.tauri.app/start/prerequisites/) を用意します。

```sh
npm ci
npm test
npm run tauri dev
npm run tauri build -- --bundles nsis
```

ブラウザでの開発は `npm run dev` を使います。開発用データは IndexedDB に別保存されます。Chromiumを導入して `npm run smoke` を実行すると実APIに接続してテストします。GitHub Actions で Windows ビルドと起動を確認し、バージョンタグでリリースします。

## クレジット

このリポジトリの自作コードは MIT ライセンスです。ゲームの商標、外部データ、画像は各権利者に帰属します。外部素材を利用する本アプリは無料・非商用です。

- [tarkov.dev](https://tarkov.dev/api) のタスク、アイテム、トレーダー、マップ情報と [地図の座標設定](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json)
- [Shebuka ほかによるSVG地図](https://github.com/the-hideout/tarkov-dev-svg-maps) は [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。表示時に階層を切り替え、位置情報を重ねます。配布元の利用条件に従ってください。
- [szepiz/tarkov-quest-data](https://github.com/szepiz/tarkov-quest-data/blob/main/LICENSE.md) の地図用座標とストーリー情報（章データは TarkovTracker の tarkov-data-overlay 由来）
- [Escape from Tarkov Wiki](https://escapefromtarkov.fandom.com/) への攻略リンク
