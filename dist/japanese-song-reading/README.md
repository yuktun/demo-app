# Japanese Song Reading · 日語歌詞精讀

直接開啟 [水平線](https://yuktun.github.io/demo-app/dist/japanese-song-reading/?song=suiheisen) 或 [ヒロイン](https://yuktun.github.io/demo-app/dist/japanese-song-reading/?song=heroine)。歌手為 back number。

- 「平假名」、「全文翻譯」和「文法標記」可獨立開關。只想確認一句時，按該句旁的「譯」。再次切換全文翻譯會重設各句的顯示狀態。
- 點選歌詞可查看文法、語氣、詞彙、動詞變化、相近用法和延伸例句。桌面可用上下方向鍵在歌詞間移動，按 Enter 進入詳解，按 Esc 回到原句。手機可在詳解內切句，關閉後回到選中的一行。
- 「Aa」可調整字級和主題。瀏覽器只在 `demo-app.japanese-song-reading.settings.v1` 儲存閱讀偏好。停用儲存時仍可閱讀。
- 本頁只收錄提供的日文歌詞。繁中譯文按上下句連讀，未明說的主語和未說完的句子盡量保留原意。例句另外撰寫，語氣分析是文本解讀。頁面不連接歌詞、翻譯或音樂服務。

## 本機預覽和測試

在 repository 根目錄執行 `python -m http.server 8000 --directory dist`，開啟 [本機閱讀頁](http://localhost:8000/japanese-song-reading/)。網頁採用相對路徑、原生 HTML ruby、CSS 和 ES modules，無須建置或安裝執行時依賴。

- `npm test` 包含兩首原稿的逐字完整性、讀音覆蓋、文法標記、學習欄位及設定測試。
- `npm run check` 可檢查程式語法。
- `npm run test:songs:browser` 使用已安裝的 Playwright 和 Chromium。可用 `PLAYWRIGHT_PATH` 指定套件路徑，或用 `SONG_READING_ENGINE=webkit` 選擇 WebKit。預設只讀本機檔案，使用與 GitHub Pages 相同的子目錄結構。

## 新增歌曲

1. 在 [songs/](./songs/) 新增一個模組，參照 [suiheisen.js](./songs/suiheisen.js)。填入唯一的 `id`、`title`、`artist`、讀前提問 `question`、相應的行號 `questionLine`（從 1 起算）及 `stanzas`。
2. 每個原文段落是一個陣列，每行一個物件。保留全形及半形空格，重複句仍要按次序列出。相同段落可以重用陣列，留意副歌結尾和上下文的差異。
3. 在 [songs/index.js](./songs/index.js) 匯入模組並加入 `songs`。選單、句數、上下句導覽和直達連結都由資料產生。加入原稿測試時，對沒有標題及尾行換行的 UTF-8 原文取 SHA-256，行與行以一個 LF 分隔，段落之間以兩個 LF 分隔。

| 欄位 | 寫法 |
| --- | --- |
| `jp`、`zh` | 日文和繁中對譯。用 `食[た]べる` 把讀音只標在漢字上。可用 `\|` 指定適合小螢幕換行的位置，原有空格必須保留。 |
| `focus` | 原文中連續的文法重點，去掉讀音和換行標記。請勿切開同一組 ruby 漢字。 |
| `syntax`、`note`、`contrast` | 分別填入接續與用法、歌詞中的語氣與細讀、易混用法比較。 |
| `words` | 每項為 `[原形或詞語, 中文釋義, 可選的變化]`，日文部分沿用讀音標記。 |
| `example` | `[另寫的日文例句, 繁體中文翻譯]`，日文部分也要標音。 |

文法校對參考了國際交流基金對樣態「そうだ」的[接續與用法說明](https://www.jpf.go.jp/j/project/japanese/teach/tsushin/grammar/201012.html)，以及《デジタル大辞泉》的[「たって」](https://kotobank.jp/word/%E3%81%9F%E3%81%A4%E3%81%A6-3213709)和[「だって」](https://kotobank.jp/word/%E3%81%A0%E3%81%A4%E3%81%A6-3213710)詞條。
