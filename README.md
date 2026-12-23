# AI 試妝

用電腦或手機的鏡頭，即時試擦口紅、眼影和底妝，並由 AI 依膚色與臉型給建議。

## 特色

- **即時試妝**：唇妝、眼妝、底妝分開調整，畫面跟著臉部移動
- **貼近真實的上色**：在線性光空間合成，區分霧面、緞光、絲絨、潤澤四種質感，並依環境光調整
- **AI 建議**：在瀏覽器量出膚色與臉型，再由 Gemini 從合適的候選色挑選並說明原因
- **照片不外傳**：影像只在瀏覽器裡處理，送到後端的只有分析後的膚色、臉型和候選色

## 技術

| 部分 | 使用 |
|---|---|
| 臉部偵測 | MediaPipe Face Mesh |
| 上妝渲染 | 原生 JavaScript、Canvas |
| 介面 | HTML、Tailwind CSS（已預先編譯） |
| 後端 | Node.js、Express，保管 Gemini API 金鑰並限制請求次數 |

## 執行

需要 Node.js 18 以上和一組 [Gemini API 金鑰](https://aistudio.google.com/apikey)。

```bash
cd ai-makeup-backend
npm install
cp .env.example .env   # 填入 GEMINI_API_KEY
npm start
```

打開 http://localhost:3000 ，允許使用鏡頭即可。後端會一併提供前端網頁。

| 環境變數 | 說明 |
|---|---|
| `GEMINI_API_KEY` | 必填。只放在後端，不要提交到版本庫 |
| `ALLOWED_ORIGIN` | 允許呼叫 API 的網域，正式環境請設成自己的網址 |
| `PORT` | 預設 3000 |

修改樣式後重新編譯：

```bash
npx tailwindcss@3 -i tailwind.input.css -o ai-makeup-frontend/tailwind.css --minify
```

渲染的改善紀錄在 [PLAN.md](PLAN.md)。

## 授權

[MIT License](LICENSE)。程式中提到的化妝品名稱與商標屬於各品牌所有。
