# 轻净广告过滤 · Ad Blocker Extension

[下载 Android APK](https://github.com/lokiowo/Ad-Blocker-Extension/releases/latest/download/Lean-Android-0.2.0.apk) · [下载 Chrome / Edge 扩展](https://github.com/lokiowo/Ad-Blocker-Extension/releases/latest/download/Lean-Blocker-v0.5.1.zip) · [Android 教程](mobile/android-plugin/README.md)

桌面扩展通过网络规则和页面样式过滤广告，支持暂停指定站点、手动选择元素和撤销。Android 工具向已有浏览器提供过滤列表、用户脚本和书签。两端包含 B 站视频页和漫画阅读页的专项规则。

## Chrome 和 Edge

1. 下载上方扩展 ZIP，解压到准备长期保留的文件夹。
2. 打开 `chrome://extensions` 或 `edge://extensions`，开启开发者模式。
3. 选择「加载已解压的扩展程序」，选中包含 `manifest.json` 的目录。刷新原有网页。
4. 遇到误拦时，打开扩展面板暂停当前站点，再刷新对比。删除扩展可停止过滤。

## Android

安装后打开「轻净广告过滤」，按[教程](mobile/android-plugin/README.md)在原浏览器中启用。仅有内置广告开关的浏览器不一定支持导入。无法过滤其他 App 内的广告。

## 开发和测试

在 Windows 上使用 Node.js 24、PowerShell 7 和 `npm ci` 安装依赖。运行 `./scripts/build.ps1` 生成桌面扩展并执行单元测试。设置 `BROWSER_PATH` 指向 Chrome 或 Edge 的可执行文件后运行 `npm run test:browser`。

Android 构建使用 JDK、Android SDK Platform 35 和 Build Tools 35.0.0。将 `ANDROID_HOME` 指向完整 SDK，运行 `node mobile/android-plugin/build.cjs`。本地签名材料保存在用户目录的 `.android/lean-local`，请勿提交。自行构建的签名与发行版不同。

- `node mobile/android-plugin/test.cjs` 在 Edge 移动视口检查脚本和书签。
- `npm install --no-save --package-lock=false @ghostery/adblocker@2.20.3` 后执行 `node tests/android-abp.cjs`，检查网络规则。
- 在端口 5580 启动测试用 Android 模拟器后运行 `./tests/android/run.ps1`。脚本使用本机 LocalAppData 下的 Android SDK 平台工具，在该模拟器中安装配置工具和测试 APK。测试页使用本地构造的 HTML。

## 规则来源

EasyList 及 EasyList China 的来源版本、许可和修改说明见 [NOTICE.txt](NOTICE.txt)。派生过滤数据遵循 CC BY-SA 3.0。项目未获得上游作者背书。
