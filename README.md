# 珠海天气 · 校园版

一个面向高中生的珠海本地天气与气象预警 PWA（可安装到桌面 / 手机主屏幕）。
它把珠海市气象局的官方预报、实况、预警信号和防御指引，整理成高中生看得懂的“上学 / 放学 / 体育课 / 停课信号”提示。

> **这不是珠海市气象局官方发布的应用。** 它使用珠海市气象局官网的公开数据，是一个学生作品原型；与官方没有隶属、合作或授权关系。正式发布、使用官方名称或标识前，需要取得官方许可。

## 在线访问与下载

- 在线网站：<https://benjamin1207511-netizen.github.io/zhuhai-weather-campus/>
- 源码仓库：<https://github.com/benjamin1207511-netizen/zhuhai-weather-campus>
- 安卓 APK：<https://benjamin1207511-netizen.github.io/zhuhai-weather-campus/downloads/zhuhai-weather-campus.apk>
- 源码 ZIP：<https://benjamin1207511-netizen.github.io/zhuhai-weather-campus/downloads/zhuhai-weather-app.zip>；也可以打开仓库后点击 **Code → Download ZIP**。
- 站内下载：打开在线网站 → **我的 → 安装到桌面 → 下载安卓 APK / 下载源码 ZIP**。
- 安装为 App：用 Chrome / Edge 打开在线网站，使用地址栏安装图标或菜单中的“安装应用”；手机 Chrome 可“添加到主屏幕”，iPhone Safari 可“分享 → 添加到主屏幕”。

> **iPhone / iPad 不能用 APK。** APK 是 Android 安装包格式，iOS 系统不能安装。iPhone / iPad 请使用 Safari 的“分享 → 添加到主屏幕”把网站安装成桌面 App。

![首页截图](screenshots/home.png)

| 预警页 | 深色模式 |
|---|---|
| ![预警页](screenshots/alerts.png) | ![深色模式](screenshots/home-dark.png) |

| 雷达回波 | 未来 2 小时降水 |
|---|---|
| ![雷达回波](screenshots/radar.png) | ![短时降水外推](screenshots/radar-nowcast.png) |

## 功能

- **官方数据实时读取**：当前实况（珠海站）、7 天预报、分区短时预报、3 条生效预警、天气趋势、生活指数、日出日落和台风动态。
- **本地 / 分区双标签**：首页参考 MyObservatory 的信息层级，提供“本地预报 / 分区预报”切换；本地页包含天气详情和 7 天预报，分区页展示官方分区短时预报。
- **今日详情卡**：环形湿度图、风、近 1 小时雨量和能见度，配合线描天气图标。
- **雷达与短时降水**：新增底部“雷达”页，可以播放/拖动珠海市气象局过去约 2 小时的雷达回波，并按香洲、斗门、金湾显示未来 2 小时每 30 分钟的降雨外推。雷达图像来自珠海市气象局；短时外推使用香港天文台公开的区域雷达临近预报数据，并在界面中明确标注来源和实验性。
- **预警行动化**：把官方预警信号变成“先做什么”的行动建议；点开可查看官方预警含义与防御指引原文。
- **高中校园模式**：
  - 今日上学 / 放学简报
  - 体育课 / 大课间提示（参考官方晨练指数）
  - 停课信号速查（台风黄/橙/红、暴雨红）
  - 110 / 119 / 120 / 12121 紧急联系卡
  - “分享今日提醒”按钮，方便发到班级群或家庭群
- **可安装**：带 Manifest、图标和 Service Worker，Chrome / Edge 可安装为应用；iPhone Safari 可添加到主屏幕。
- **安卓 APK**：在“我的 → 安装到桌面”里提供“下载安卓 APK”，下载后直接安装，无需解压；APK 使用 WebView 封装并内置当前网页界面。
- **源码 ZIP**：同一处也保留源码 ZIP 下载，适合备份或部署到其他静态托管。
- **离线可用**：没有网络时显示上次缓存的数据，不会白屏。
- **预警提醒**：应用打开时会定时检查新预警；授权后可通过系统通知提醒。支持发送测试通知。
- **自动刷新**：每 60 秒检查一次官方数据；切回页面时也会立即检查。
- **深色模式**：跟随系统自动切换。
- **无个人信息收集**：不需要注册，不申请定位权限，不收集姓名、手机号或账号信息。
- **界面内无其他外部链接**：电话只显示号码，不跳转；官网、台风路径和数据来源不再作为链接出现。下载入口是按钮，由脚本触发文件下载，不进行页面跳转。

## 数据来源

| 内容 | 来源 |
|---|---|
| 实况、预报、预警、生活指数、天气趋势等 | 珠海市气象局官网公开接口：`https://weather.zhuhai.gov.cn/met` |
| 预警信号含义和防御指引 | 珠海市气象局官网公开页面及公开前端数据（整理日期：2026-12-19） |
| 雷达回波图 | 珠海市气象局官网公开接口的 `rdrImgArr` 图像（Zhu Ao 雷达 CAPPI，239 km 范围） |
| 未来 2 小时降雨外推 | 香港天文台公开的 [Gridded Rainfall Nowcast](https://data.weather.gov.hk/weatherAPI/hko_data/F3/Gridded_rainfall_nowcast.csv)（F3，覆盖珠江口及周边区域；每 10 分钟自动抓取一次） |
| 官方入口 | [weather.zhuhai.gov.cn](https://weather.zhuhai.gov.cn/) |

应用直接读取官方公开接口，不需要 API Key。请求方式为浏览器 `GET`，官方接口允许跨域访问。

短时降雨外推不是珠海市气象局发布的产品：它来自香港天文台公开的区域雷达临近预报数据，只作为实验性补充。页面会显示“香港天文台”来源、更新时间和“不是官方预警”的提示；珠海本地预报和预警仍以珠海市气象局为准。

### 数据字段说明

应用只挑选和展示需要的字段：

- `currentWxWarnings.issueds`：当前生效预警（信号、颜色、影响区域、发布时间）
- `sevenDayWxf.wxfList`：未来 7 天预报
- `periodWxf2.districts`：分区短时预报（官方当前提供香洲、斗门、金湾三区）
- `nationalAwsArr`：国家基本气象站实况（珠海站、斗门站）
- `rdrImgArr`：珠海市气象局雷达回波序列（约 2 小时、约每 6 分钟一帧）
- `wxTrend.desc`：天气趋势文字
- `lifeIndexForecast.lifeIndexArr`：生活指数
- `sunMovement`：日出、日落
- `hasCurrentTyphoon`：是否有活跃台风

官方接口和前端页面会更新，如果字段结构发生变化，数据适配层（`assets/js/api.js`）可能需要同步调整。

短时降雨外推由 `tools/fetch_rain_nowcast.py` 抓取并压缩为 `data/rain-nowcast.json`；`.github/workflows/update-rain-nowcast.yml` 每 10 分钟运行一次。页面只读取这个小文件，避免在手机上反复下载 HKO 的完整网格 CSV。

## 快速开始

环境要求：Node.js 18+；只需要浏览器即可运行，无其他依赖。

```bash
# 在项目目录中运行
npm start
# 等同于 node server.mjs
```

然后打开 <http://localhost:5173/>。

Windows 也可以直接双击 `start-preview.bat`：它会启动本地服务器并打开浏览器。

> 如果只想看页面，也可以用学校已有的 HTTPS 静态托管发布整个文件夹；本项目没有构建步骤。

## 安装为 App

PWA 需要 **HTTPS** 或 **localhost** 才能安装和注册 Service Worker。

- **Android 手机**：在“我的 → 安装到桌面”点击“下载安卓 APK”，下载完成后允许“安装未知应用”即可安装；也可以直接使用上面的 APK 下载地址。APK 已把网页界面打进安装包，打开后无需联网也能看到界面，天气数据仍来自官方接口。
- **Chrome / Edge（桌面）**：地址栏右侧会出现安装图标；也可以进入浏览器菜单选择“安装应用”。页面“我的 → 安装到桌面”也有入口。
- **Android Chrome**：菜单 → “安装应用”或“添加到主屏幕”。
- **iPhone Safari**：分享按钮 → “添加到主屏幕”。
- 页面里的“我的 → 安装到桌面”会显示操作提示；如果没有自动安装弹窗，按提示使用浏览器菜单即可。

![安装到桌面与下载入口](screenshots/me-install.png)

iPhone / iPad 会自动隐藏 APK 按钮，并显示对应的安装提示：

![iPhone 安装提示](screenshots/me-install-ios.png)

当前交付包含三种形态：

- **PWA 网页版**：跨平台，安装后像 App 一样打开；
- **Android APK**：由 GitHub Actions 自动构建的 Android WebView 封装版，直接下载安装、不需要解压；目前使用开发签名，适合班级演示和同学间安装测试；
- **iPhone / iPad**：没有 APK（iOS 不能安装 APK）。请使用 Safari 的“分享 → 添加到主屏幕”；如果以后需要真正上架 App Store 的 iOS 原生版本，需要 Apple 开发者账号和签名。

APK 是基于当前网页版的包装，不是重新开发的原生界面。后续如果更新网页功能，需要重新构建 APK；仓库里的 GitHub Actions 工作流会自动完成构建。

## 预警提醒的限制

本项目已实现：

- 应用打开时每 60 秒请求一次官方数据；
- 发现新预警后，显示应用内提示；
- 在获得系统通知权限后，通过浏览器 / Service Worker 发送通知；
- 点击通知会打开或聚焦应用并跳转到预警页。

但浏览器网页应用**不能保证在应用完全关闭后进行后台推送**。真正的锁屏推送需要一台常驻服务器（或推送服务）定时检查预警并发送 Web Push / 系统推送。页面和 README 中都明确标注了这一点。后续可以增加一个 Node 推送服务：轮询官方接口 → 比较预警 → 通过 Web Push 发送。

另外，官方“珠海天气”App 和官方公众号是权威预警渠道，请同时关注。

## 目录结构

```text
zhuhai-weather-app/
├── index.html                 # 页面骨架、底部导航、PWA 元信息
├── manifest.webmanifest       # PWA 清单
├── sw.js                      # Service Worker：离线缓存 + 通知点击
├── server.mjs                 # 本地零依赖静态服务器
├── start-preview.bat          # Windows 一键预览
├── package.json
├── assets/
│   ├── css/
│   │   └── app.css            # 移动优先响应式样式 + 深色模式
│   ├── js/
│   │   ├── api.js             # 官方接口适配、数据标准化
│   │   ├── advice.js          # 校园行动建议、预警标题、停课规则
│   │   ├── guides.js          # 官方预警含义与防御指引原文
│   │   └── app.js             # 页面渲染、路由、刷新、通知、PWA 交互
│   └── icons/                 # PWA 图标（普通 + maskable）
├── tests/
│   └── logic.test.mjs         # 数据标准化和预警规则的单元测试
├── tools/
│   ├── generate_icons.py      # 生成 PWA 图标（需要 Pillow）
│   ├── sync-android-assets.mjs # 把网页资源同步进 Android 工程
│   └── fetch_rain_nowcast.py  # 抓取 HKO 区域降雨临近预报
├── android/                   # Android WebView 封装工程
├── data/
│   └── rain-nowcast.json      # 香洲、斗门、金湾的未来 2 小时降雨外推
├── downloads/
│   ├── zhuhai-weather-app.zip # 源码压缩包
│   └── zhuhai-weather-campus.apk # Android 安装包
├── .github/workflows/
│   ├── build-apk.yml          # GitHub Actions 自动构建 APK
│   └── update-rain-nowcast.yml # 定时更新 HKO 短时降雨外推
└── README.md
```

## 测试

```bash
npm test
```

测试覆盖预警颜色标准化、风速/风向转换、官方 JSON 解析、预警排序、停课信号判断、校园简报生成、官方防御指引读取，以及雷达帧排序。

## 设计说明

### 界面设计参考

界面信息层级参考了香港天文台「我的天文台」（MyObservatory）的移动端设计语言：深色应用栏和底部圆形快捷入口、顶部的本地/分区胶囊切换、当前天气大数字、线描天气图标、今日详情卡片，以及紧凑的预报卡片。

本项目**没有**使用香港天文台或「我的天文台」的标志、截图、图标素材和文案，也与香港天文台没有任何关联；仅借鉴了常见的天气应用信息架构和视觉表达方式。

### 为什么用 PWA

- 网页版一个人可以完成，无需账号系统或支付；
- Android 安装包由 GitHub Actions 使用云端 Android SDK 构建，本地不需要安装 Android Studio；
- 手机和电脑都能用，安装后像 App 一样打开；
- 可以离线保存上次数据；
- 后续如果获得设备或正式签名，可以再考虑真正上架的原生 App。

### 为什么不做“实时预警服务”

- 直接替代官方预警有准确性和责任风险；
- 当前版本只使用官方公开数据做展示和科普，并明确提示“以官方发布为准”；
- 应用不发送自己生成的预警，也不提供位置定位或用户上传信息。

### 隐私

- 不收集姓名、手机号、账号、位置信息；
- 不上传使用统计；
- 区域偏好、提醒开关、预警基线、最近一次天气数据只保存在当前浏览器的 `localStorage`；
- 未接入任何第三方广告或统计 SDK。

## 后续可做

1. 增加后台 Web Push 服务（Node + Web Push），实现应用关闭后的新预警推送。
2. 接入官方历史预警记录和更多分区数据。
3. 增加“教师 / 班会模式”：课堂投屏、10 分钟预警小测。
4. 与学校应急演练结合，加入校园避险路线和集合点。
5. 如果获得官方授权，接入官方标识、内容审核和正式发布渠道。

## 免责声明

本应用是学习与研究用途的原型，不是官方预警发布平台。预报、预警、防御指引和停课安排请以珠海市气象局、教育部门及学校最新发布为准。雷达页面的未来 2 小时降雨外推来自香港天文台公开的区域雷达临近预报，属于实验性参考，不是珠海市气象局发布的官方短时预报。遇到紧急情况请及时联系老师、家长或拨打 110 / 119 / 120。
