# スポット制覇アプリ (Ver.1.0)

自分だけの制覇リストを作り、訪問記録を蓄積し、全国制覇を楽しむスマートフォン対応Webアプリです。

## 技術構成
- **React + TypeScript + Vite**
- **Tailwind CSS**
- **IndexedDB (Dexie.js)**（リポジトリ層分離済み）
- **OpenStreetMap + Leaflet (+ leaflet.markercluster)**
- **PapaParse**（UTF-8 CSV入出力）
- **Vitest**（ドメイン・リポジトリ自動テスト）

## コマンド

```powershell
# 開発サーバー起動
npm.cmd run dev

# 自動テスト実行
npm.cmd test

# 本番ビルド
npm.cmd run build
```
