# RDF とオントロジー 101 の配布ファイル

架空の会社の業務アプリ12本を1つのグラフにつなぎ、社内業務ポータルを作る入門シリーズのコードです。会社、人、製品はすべて架空です。

## 準備

- Node.js 22.18 以上

リポジトリを clone するか、［Code］→［Download ZIP］でダウンロードして展開します。

## 中身

| フォルダー | 中身 |
| --- | --- |
| `lessons/00` | 第1回を始める時点のファイル |
| `lessons/01`〜`lessons/10` | 各回が終わった時点のコード |
| `lessons/11` | 第11回が終わった時点のコード。ポータルの完成形 |

`lessons/03`、`lessons/05`、`lessons/09` の `start` フォルダーには、その回で書くところを残したファイルが入っています。

## 完成形を動かす

```bash
cd lessons/11
npm install
npm start
```

ブラウザで `http://localhost:8765/` を開きます。

## 第1回を始める

```bash
cd lessons
cp -r 00 portal
cd portal
npm install
npm test
```

テストが3件通れば、準備は終わりです。

## ライセンス

[MIT License](./LICENSE) です。

`data/org-rules.ttl` の決まりは、W3C の [Organization Ontology](https://www.w3.org/ns/org.ttl) からの抜粋です。抜粋元は [PDDL 1.0](http://www.opendatacommons.org/licenses/pddl/1.0/) で公開されています。
