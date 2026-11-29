# nomaのすゝめ

ブックカフェ noma books の店内を、ローポリの3Dで歩き回れるブラウザゲーム。来店前に店内を体験してもらい、2階にあることで生まれている「入りにくさ」を下げるために作っている。

いまは v0.1（店長に見せる「歩けるお試し版」）を作っている段階。

## フォルダの中身

| 場所 | 中身 |
| --- | --- |
| `docs/SPEC.md` | v0.1 の実装仕様書（正本） |
| `docs/layout_check.png` | 箱庭の配置を上から描いた確認図 |
| `public/data/layout.json` | 4つの箱庭（店の前・1階・階段・2階）の配置 |
| `public/data/config.json` | カメラ・操作・光などの調整用の数値 |
| `public/data/palette.json` | 色 |
| `CLAUDE.md` | AIのコーディングツール（Claude Code）への約束ごと |

## 作り方

ターミナルでこのフォルダに移動して、Claude Code を起動する。

```sh
cd ~/noma-susume
claude
```

最初のひと言は、たとえばこう頼む。

```text
docs/SPEC.md と public/data のJSONを読んで、nomaのすゝめ v0.1 を作ってください。
数値と仕様はSPEC.mdのとおりにしてください。
書かれていないことで判断が必要なときは、勝手に決めずに質問してください。
SPEC.mdの「作る順番」の一段ずつ作り、毎回ブラウザで確認できる状態で止めてください。
```

## 動かし方

```sh
npm install        # 最初の1回だけ。必要な部品を入れる
npm run dev        # 手元で確認する（表示された Local の URL を開く）
npm run dev -- --host   # スマホでも確認する（同じ Wi-Fi のスマホで Network の URL を開く）
npm run build      # 公開用に dist/ へ書き出す
```

- URLの末尾に `?debug=1` を付けると、fps・今の箱庭・座標・描画回数が出る。C キーで当たり判定と切り替え場所の線が出る。`?debug=1&view=floor2` のように付けると、その箱庭から始められる（street・floor1・stairs・floor2）
- GitHub Pages には `.github/workflows/deploy.yml` で公開できる（GitHub のリポジトリの Settings → Pages → Source を「GitHub Actions」にして、main に push する）

## 注意

- お店のロゴ・イラスト・使い方ガイド・メニューブックの再現は、店長の許可をもらってから
- 写真は参考に見ただけで、このフォルダには入れていない
