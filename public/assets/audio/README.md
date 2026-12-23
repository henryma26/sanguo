# 音訊資源目錄（Music & SFX）

所有新增 `.mp3` / `.ogg` 音效與背景音樂請按以下分類擺放：

```text
public/assets/audio/
├── music/               # 關卡背景音樂（BGM）
│   └── usualfight.mp3   # 第 1、2 關戰鬥 BGM
└── sfx/
    ├── heroes/          # 英雄普攻、必殺技、語音等
    │   ├── herobow.mp3        # 弓箭英雄射擊音效
    │   ├── herospearsmash.mp3 # 槍／長柄英雄普攻音效
    │   └── heroswordsmash.mp3 # 劍英雄普攻音效
    ├── enemies/         # 敵軍登場、技能、陣亡音效
    │   ├── humandie.mp3       # 一般人類士兵陣亡音效
    │   ├── hugearmordie.mp3   # 重甲兵／盾兵／精英／攻城車陣亡音效
    │   └── monsterdie.mp3     # 妖化怪獸／道士／自爆鬼／幡手／Boss 陣亡音效
    └── ui/              # 按鈕、升級、號角、勝利等系統音效（預留）
```

## 建議命名規範
- 全部使用小寫英文字母及底線／連字號（例如 `guanyu_ult.mp3`、`boss_zhangjiao_die.mp3`）。
- 音效（SFX）建議控制在 `10–80 KB`（單聲道 64–96 kbps），以減輕 APK 體積與確保低延遲播放。
