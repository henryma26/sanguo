# 三國破陣錄 (Three Kingdoms Offense) v2.0

一款以三國時代為背景嘅 **開放式戰場即時策略進攻手遊**（目標平台：**iOS / Android** via Capacitor ＋ HTML5 Canvas），結合 Kingdom Rush 手繪奇幻美術風格、三人小隊自由落兵、據點推進與保護盾、三國武將／智將系統、局內 Roguelike 軍師獻策、以及純 Web Audio 合成中國五聲音階動態配樂。

---

## 快速開始

### 1. 即開即玩（免安裝）
直接用瀏覽器打開單檔離線試玩版：
- `playable/sanguo_v2_playable.html`（已內嵌全 41 張手繪 WebP 素材與動態國風配樂／音效）

### 2. 本地開發
```bash
npm install
npm run dev
```

### 3. 生產編譯
```bash
npm run build
```

### 4. 打包成 iOS / Android App（Capacitor）
```bash
npm run build
npx cap add ios
npx cap add android
npx cap sync
npx cap open ios      # 需要 macOS + Xcode
npx cap open android  # 需要 Android Studio
```

---

## 核心特色 (v2.0)

- **三分天下 → 一統天下（11 關雙階段戰役）**
  - **第一階段「三分天下」**：魏（陳留／白馬／官渡）、蜀（涿郡／虎牢關／新野）、吳（江東／柴桑／赤壁）三條路線合共 9 關，全部通關後達成三分天下。
  - **第二階段「一統天下」**：由魏、蜀、吳三選一，展開最後 2 關終極統一天下決戰。
- **開放戰場 × 自由落兵 × 三人小隊制**
  - 每次派兵生成 **×3 小隊**（盾兵、槍兵、騎兵、弓兵），自由點擊我方部署區任意位置精準落兵。
  - 支援點擊或拖曳控制我方武將及小隊自由走位，並支援 **直屏／橫屏** 自適應切換。
- **中場據點推進 ＋ 20 秒無敵保護罩**
  - 佔領中場糧倉可將落兵線大幅推前並加快軍糧回復；易手後自動啟動 **20 秒保護盾**，防止瞬間拉鋸。
- **5 位三國智將（雙被動光環 ＋ 奇謀 Combo）**
  - **劉備・仁德回春**、**周瑜・火計連營**、**龐統・鐵索連環**、**諸葛亮・八陣落雷**、**郭嘉・十勝冰雨**。
  - 支援 **`⛓ 鐵索連環 × 🔥 火計連營`** 連鎖引爆全場 Combo（士氣 +20）。
- **局內 Roguelike「軍師獻策」三選一**
  - 戰鬥中觸發 3 選 1 軍令（共 10 款流派強化：火箭齊射、騎兵再衝鋒、反甲鐵盾、破城重槍、大興屯田等）。
- **全 11 關專屬機關 ＋ 士氣條 ＋ 隨機事件**
  - 虎牢關／白馬坡 **木刺拒馬＋烈火滾木**、官渡／新野 **南北雙糧倉**、赤壁／柴桑 **借東風推進火海**。
  - 士氣 ≥ 80 觸發 **士氣高昂**（攻 +16%、移速 +12%），加上中立 **運糧車截擊** 與 **側翼樹林伏兵**。
- **養成系統**
  - 兵種升級與精銳進階、陣式解鎖（魚鱗陣／鋒矢陣／長蛇陣／鶴翼陣）、武將點將台抽卡（SR / SSR / UR 呂布等 8 位名將）。
- **動態國風五聲音階配樂 ＋ 戰鬥音效**
  - 純 Web Audio API 合成古箏／竹笛大地圖音樂與戰鼓／琵琶戰場配樂，Boss 登場或大營危急時自動加速。

---

## 專案結構

```text
├── index.html                  # Vite 入口頁
├── capacitor.config.ts         # iOS / Android Capacitor 設定
├── playable/
│   └── sanguo_v2_playable.html # 單檔離線試玩版 (v2.0)
├── public/assets/              # 41 張 Kingdom Rush 風格手繪 WebP 素材
├── scripts/
│   └── extract_sprites.py      # Sprite Sheet 連通區域自動切割腳本
├── DESIGN.md                   # 完整遊戲設計文件與開發脈絡
└── src/
    ├── main.ts                 # 啟動入口
    ├── types.ts                # 完整 TypeScript 資料結構定義
    ├── styles.css              # 雕花木框 HUD、直／橫屏響應式樣式
    ├── assets/spriteData.ts    # 內嵌 Base64 WebP 素材表
    ├── data/
    │   ├── campaign.ts         # 11 關三國戰役與專屬機關設定
    │   ├── strategists.ts      # 5 位智將與 10 款局內軍師獻策軍令
    │   └── units.ts            # 4 大兵種、8 位可操作武將、陣式與科技樹
    ├── engine/
    │   ├── GameEngine.ts       # 核心即時戰鬥模擬、AI、Combo、事件與機關
    │   ├── Renderer.ts         # HTML5 Canvas 全螢幕戰場與 VFX 渲染器
    │   └── audio.ts            # 動態五聲音階 BGM 與戰鬥音效引擎
    ├── state/
    │   └── PlayerProgress.ts   # localStorage 存檔、抽卡、升級與整編邏輯
    └── ui/
        └── App.ts              # 九州大地圖、整編、兵營、點將台與戰場 HUD
```
