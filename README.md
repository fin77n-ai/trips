# Trips · 离线旅行攻略合集

个人零依赖、离线优先（PWA）旅行手册与 Google My Maps 彩色动线库。

- **在线访问（GitHub Pages）**：`https://fin77n-ai.github.io/trips/`

## 目录结构

```text
trips/
├── index.html                  # 旅行合集目录页
├── AGENTS.md                   # 跨旅程黄金规划与 QC SOP
├── README.md
└── trips/
    ├── 2026-12-hokkaido/       # 2026.12.25–12.31 北海道七日冬旅（含 hokkaido-7days.kml & validate.js）
    └── 2026-07-kyushu/         # 2026.07 九州六日游
```

## 新增一趟旅程

1. 在 `trips/YYYY-MM-<slug>/` 下新建单文件 PWA（确保 `manifest.webmanifest`、`sw.js`、`index.html` 均使用 `./` 相对路径）。
2. 按 `AGENTS.md` 六大 SOP 完成营业核验、Google Maps 实地踩点、KML 导出与本地校验。
3. 在根目录 `index.html` 中添加对应卡片与跳转链接。
