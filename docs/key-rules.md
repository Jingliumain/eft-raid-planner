# タスクの鍵の判定

2026年12月29日確認。[通常PvP](https://json.tarkov.dev/regular/tasks)・[PvE](https://json.tarkov.dev/pve/tasks)・[シーズンPvP](https://json.tarkov.dev/pvp-season/tasks)の目標と、下表のWikiの手順を照合しました。ゲーム内の最新の目標と進捗を優先してください。

## 件数の読み方

Web版 v0.3.2 以降では、出撃先ランキングの大きな数字は「鍵OK」の件数です。たとえば「鍵OK 14/17」は候補17件中14件を順位と初期選択に使う意味です。XPや後続候補の計算にも鍵OKのタスクだけを使います。手動で追加・解除しても順位は変わりません。

- そのマップで未達成の必須目標がある進行中タスクを、出撃対象の選択前に1件ずつ数えます。ストーリーは現在の目標が対象です。種類のチェックとレベルによるマップ制限を反映します。
- 「鍵OK」は鍵不要、またはそのマップの全必須目標の解錠・設置に使う鍵が揃った状態です。「一部可」は別の目標を進められる状態です。任意の寄り道と生還だけが可能な場合は「鍵待ち」です。武器、装備、時間、入場条件、タスク品の出現を含めたクリア保証はありません。
- 「場所次第」は回収品の候補が施錠された部屋と鍵の要らない場所の両方にあり、その鍵を持っていない状態です。「鍵OK」や「所持鍵のみ」の対象から外れます。出撃プランと入手リストでは必須鍵と分けて表示します。所持を登録するか回収目標を達成すると、残りの目標で再判定します。
- 自力で閉まった扉を開ける前提です。他の人の解錠、鍵の残り使用回数、同じ鍵を何本持っているか、FIRは判定しません。拾える場所を調べるための鍵、出現位置次第の鍵、未確認の鍵は必須から外しています。
- 「入手リスト」は解錠、設置、納品の用途を区別します。鍵を納品するだけなら出撃を妨げません。未受注や先の章の鍵は別枠で、分岐や陣営で不要になる場合があります。「所持」と「バッグに入れた」は別のチェックです。使い切ったら「所持」を外します。

## マップ別の主な判定根拠

| タスクと参照先 | 判定 |
| --- | --- |
| [Background Check](https://wikiwiki.jp/eft/Prapor/Background%20Check) | Machinery。入手の目標が任意でもトラックの解錠には必要。 |
| [Delivery From the Past](https://wikiwiki.jp/eft/Prapor/Delivery%20From%20the%20Past)、[Farming](https://wikiwiki.jp/eft/Mechanic/Farming) | Tarcone Director’s。両方を選んでも持ち物は1本。 |
| [Bad Rep Evidence](https://wikiwiki.jp/eft/Prapor/Bad%20Rep%20Evidence) | 窓から回収可能。小屋の鍵と、小屋の鍵を取りに行くためのFactoryの鍵は任意。 |
| [Shaking up the Teller](https://wikiwiki.jp/eft/Prapor/Shaking%20up%20the%20Teller) | 203。214は203の鍵を探す場合の参考。 |
| [Operation Aquarius](https://wikiwiki.jp/eft/Therapist/Operation%20Aquarius) | 206。水の納品だけ残った時は不要。 |
| [Pharmacist](https://wikiwiki.jp/eft/Therapist/Pharmacist) | 114。救急救命士の車の調査は任意。 |
| [The Extortionist](https://wikiwiki.jp/eft/Skier/The%20Extortionist) | Unknown。現地調達できても解錠には必要。 |
| [Golden Swag](https://wikiwiki.jp/eft/Skier/Golden%20Swag) | 回収・設置の両方が303。旧手順のTrailer park portable cabinは除外。 |
| [Chemical - Part 1](https://wikiwiki.jp/eft/Skier/Chemical%20-%20Part%201)、[Chemical - Part 2](https://wikiwiki.jp/eft/Skier/Chemical%20-%20Part%202) | Part 1の220は納品用。列車での調査には不要。Part 2は220で解錠。 |
| [Shipment Tracking](https://wikiwiki.jp/eft/Therapist/Shipment%20Tracking) | Company director’s room。 |
| [Decisions, Decisions](https://wikiwiki.jp/eft/Ref/Decisions%2C%20Decisions)、[Against the Conscience - Part 1](https://wikiwiki.jp/eft/Fence/Against%20the%20Conscience%20-%20Part%201)、[Surprise Gift](https://wikiwiki.jp/eft/Lightkeeper/Surprise%20Gift)、[Between Two Fires](https://wikiwiki.jp/eft/Fence/Between%20Two%20Fires) | 寮210号室の目標にDorm overseer。Shorelineで鍵を探す目標は任意。 |
| [Ice Cream Cones](https://wikiwiki.jp/eft/Prapor/Ice%20Cream%20Cones) | マガジンを他の方法で入手できるため、ZB-014と、その鍵を探すための寮220は任意。 |
| [Saving the Mole](https://wikiwiki.jp/eft/Mechanic/Saving%20the%20Mole) | 科学オフィスは[隣室の窓からも入れる](https://capless.gg/guides/news/saving-the-mole-escape-from-tarkov-quest-guide)ため、通常の鍵は参考。 |
| [Dragnet](https://wikiwiki.jp/eft/Jaeger/Dragnet) | TerraGroup storage room。 |
| [Is This a Reference?](https://wikiwiki.jp/eft/Fence/Is%20This%20a%20Reference%3F) | Factory emergency exit。該当するカメラの設置のみ。 |
| [Health Care Privacy - Part 6](https://wikiwiki.jp/eft/Therapist/Health%20Care%20Privacy%20-%20Part%206) | Factoryの採取はFactory emergency exit。The Labの設置はKeycard with a blue marking。 |
| [Vitamins](https://wikiwiki.jp/eft/Skier/Vitamins) | 現行のFactoryの回収に旧ShorelineのW112は不要。 |
| [Irresistible](https://wikiwiki.jp/eft/Skier/Irresistible) | Object #21WS。 |
| [A Big Loss](https://wikiwiki.jp/eft/Ragman/A%20Big%20Loss) | OLI logistics department office。 |
| [Provocation](https://wikiwiki.jp/eft/Lightkeeper/Provocation) | KIBAの設置は外扉と内扉の両方。ほかの設置先で#11SR、#21WSを個別に判定。 |
| [Supervisor](https://wikiwiki.jp/eft/Ragman/Supervisor) | Goshan、IDEA、OLIのレジ鍵は持ち込んで設置。 |
| [Broadcast - Part 1](https://wikiwiki.jp/eft/Mechanic/Broadcast%20-%20Part%201)、[Top Secret](https://wikiwiki.jp/eft/Skier/Top%20Secret) | それぞれOperating room、Radar station commandant room。 |
| [Revision - Reserve](https://wikiwiki.jp/eft/Peacekeeper/Revision%20-%20Reserve)、[Surplus Goods](https://wikiwiki.jp/eft/Mechanic/Surplus%20Goods)、[Snatch](https://wikiwiki.jp/eft/Lightkeeper/Snatch) | RB-ST。Revisionでは該当車両の確認・マークに使用。 |
| [Disease History](https://wikiwiki.jp/eft/Therapist/Disease%20History) | 病歴の回収先別にRB-KSM、RB-SMP。片方を持っていれば一部可。 |
| [Reserve Expert](https://wikiwiki.jp/eft/Ragman/Reserve%20Expert) | RB-OBとRB-ORB1、2、3を訪問先ごとに判定。 |
| [Health Care Privacy - Part 2](https://wikiwiki.jp/eft/Therapist/Health%20Care%20Privacy%20-%20Part%202)、[Wet Job - Part 5](https://wikiwiki.jp/eft/Peacekeeper/Wet%20Job%20-%20Part%205) | それぞれW306、E328。旧手順の代替鍵は除外。 |
| [I Need More Power](https://wikiwiki.jp/eft/Peacekeeper/I%20Need%20More%20Power)、[Cargo X](https://wikiwiki.jp/eft/Peacekeeper/Cargo%20X) | それぞれW219かW220、E306かE308のいずれか1本。 |
| [Tarkov-Style Diplomacy](https://wikiwiki.jp/eft/Therapist/Tarkov-Style%20Diplomacy)、[Chemistry Closet](https://wikiwiki.jp/eft/Mechanic/Chemistry%20Closet) | それぞれCottage back door、Sanitarの青テープの鍵。 |
| [Properties All Around](https://wikiwiki.jp/eft/Prapor/Properties%20All%20Around) | 書類の候補6か所のうち2階左の2か所は[不動産会社オフィスの鍵（REA）](https://wikiwiki.jp/eft/Real%20estate%20agency%20office%20room%20key)が必要。1階左と2階右は鍵不要。配信済みの書類の座標は3点のみ。扉とこの3点の推定階を不動産会社の範囲内で2階に補正。 |
| [Beyond the Red Meat](https://wikiwiki.jp/eft/Skier/Beyond%20the%20Red%20Meat)、[The Secret Recipe](https://wikiwiki.jp/eft/Skier/The%20Secret%20Recipe) | ベルーガの支配人室、TerraGroupの会議室に回収品が出た場合にそれぞれの鍵が必要。 |
| [Watching You](https://wikiwiki.jp/eft/Mechanic/Watching%20You)、[Broadcast - Part 4](https://wikiwiki.jp/eft/Jaeger/Broadcast%20-%20Part%204)、[Broadcast - Part 5](https://wikiwiki.jp/eft/Jaeger/Broadcast%20-%20Part%205) | それぞれPinewood 215、Abandoned factory marked、Mysterious room marked。 |
| [Audiophile](https://wikiwiki.jp/eft/Ragman/Audiophile)、[Ballet Lover](https://wikiwiki.jp/eft/Ragman/Ballet%20Lover)、[Spotter](https://wikiwiki.jp/eft/Lightkeeper/Spotter) | Primorsky 46–48 skybridge。 |
| [House Arrest](https://wikiwiki.jp/eft/Skier/House%20Arrest)、[House Arrest - Part 2](https://wikiwiki.jp/eft/Skier/House%20Arrest%20-%20Part%202) | 前半はIron gateで解錠し、Chekannaya 15は納品。Part 2の訪問ではChekannaya 15で解錠。 |
| [Your Car Needs a Service](https://wikiwiki.jp/eft/Peacekeeper/Your%20Car%20Needs%20a%20Service) | Car dealershipの所長室と閉鎖区画の両方。 |
| [Surveillance](https://wikiwiki.jp/eft/Mechanic/Surveillance)、[Missing Informant](https://wikiwiki.jp/eft/Lightkeeper/Missing%20Informant) | それぞれConcordia security room、Backup hideout。 |
| [The Door](https://wikiwiki.jp/eft/Mechanic/The%20Door) | Rusted bloody。室内に設置するときに必要。外のカメラは先に設置可能。 |
| [Pets Won't Need It](https://wikiwiki.jp/eft/Therapist/Pets%20Won%27t%20Need%20It)、[Corporate Perks](https://wikiwiki.jp/eft/Mechanic/Corporate%20Perks)、[The Secret to Productivity](https://wikiwiki.jp/eft/Mechanic/The%20Secret%20to%20Productivity) | それぞれX-ray room、Negotiation room、Relaxation room。 |
| [TerraGroup Employee](https://wikiwiki.jp/eft/Peacekeeper/TerraGroup%20Employee)、[Following the Bread Crumbs](https://wikiwiki.jp/eft/Lightkeeper/Following%20the%20Bread%20Crumbs)、[Keeper's Word](https://wikiwiki.jp/eft/Lightkeeper/Keeper%27s%20Word) | 青い印のキーカード、武器試験場とBlack、Corpse roomの各目標に適用。 |

## ストーリー・シーズンの補足

- [The Unheard](https://wikiwiki.jp/eft/%E3%82%B9%E3%83%88%E3%83%BC%E3%83%AA%E3%83%BC%E3%82%BF%E3%82%B9%E3%82%AF/The%20Unheard)ではFactoryの保管室を対象にしています。Ground Zeroの科学オフィスは上記の窓経由の手順を考慮します。
- [Accidental Witness](https://wikiwiki.jp/eft/%E3%82%B9%E3%83%88%E3%83%BC%E3%83%AA%E3%83%BC%E3%82%BF%E3%82%B9%E3%82%AF/Accidental%20Witness)では寮110、Zmeisky 3、Reshalaの小屋を調査段階に応じて判定します。
- [They Are Already Here](https://wikiwiki.jp/eft/%E3%82%B9%E3%83%88%E3%83%BC%E3%83%AA%E3%83%BC%E3%82%BF%E3%82%B9%E3%82%AF/They%20Are%20Already%20Here)では被害者の部屋の鍵と、司祭のメモを探すためのマークド部屋の鍵を扱います。後者はどれか1部屋でよく、出撃先の判定にはそのマップの候補だけを使います。
- Boreasの[C-1キーカード](https://wikiwiki.jp/eft/Compartment%20C-1%20keycard)は入室時に必要です。区画の場所を探す段階では参考です。
- [UNTAR Controlの攻略情報](https://outputlag.com/guides/tarkov-untar-control-tasks/)に基づく先行登録のIn and Outは、設置用のRB-PSP系とRB-PSV系をそれぞれ1本扱います。

## データ更新時

配信のタスク別の鍵一覧には任意のものも混ざります。判定には目標別の組み合わせを使い、[照合済みの鍵と例外](../src/keyRules.ts)を適用します。初めて配信された解錠用の鍵の組み合わせは、手順を確認してここに追記するまでは参考表示です。未配信の条件やパッチ変更で実態と異なることがあります。
