# 一事移动版

Android 使用系统 WebView，鸿蒙 NEXT 使用 ArkWeb。两个安装包都包含前端、字体和声音。原生窗口在前台请求常亮，切到后台后释放。锁屏或省电策略可能暂停声音，应用没有注册系统闹钟或后台保活服务。返回键先关闭打开的面板，再回到计时页，最后退到后台，不会结束应用。系统在后台回收网页进程后，应用会重新载入页面。

## 首次安装

- MatePad 使用已签名的 APK。建议先在原浏览器确认数据已同步，再安装并用原账号登录。应用与浏览器各有一个本地数据库，浏览器中尚未上传的数据不会自动搬进应用。首次使用请联网，并保持系统 WebView 较新。
- 鸿蒙 NEXT 使用随附的 DevEco 工程。解压到纯英文路径，例如 `D:\OneThing`，打开含 `build-profile.json5` 的工程根目录。用 USB 连接手机，开启开发者模式及 USB 调试，确认设备授权。在 DevEco Studio 的 File → Project Structure → Project → Signing Configs 中启用自动签名，按提示登录自己的华为开发者账号，选择手机后运行 entry。若包名已被占用，请先用自己的开发者账号配置唯一包名。参考[华为自动签名文档](https://developer.huawei.com/consumer/cn/doc/harmonyos-guides/ide-signing-auto/)。
- 未签名 HAP 用于检查编译产物，直接发送到手机无法安装。后续覆盖安装应沿用同一包名和签名，并提高版本号。更新网站不会自动替换安装包内的前端。
- 外部链接会交给系统浏览器打开。导出数据和桌面通知请使用网页，原生壳没有接入文件下载和系统通知通道，设置里不提供这两项操作。

## 本地构建

使用 Node 22、项目固定版本 pnpm、PowerShell 7 和本机 SDK。先在仓库根目录安装工作区依赖，再准备两个工程的静态资源。传入部署站点的 HTTPS 根地址，不要带路径。

```powershell
pnpm install --frozen-lockfile
./mobile/prepare.ps1 -Origin $env:ONETHING_ORIGIN
node mobile/smoke.mjs
```

设置 `PLAYWRIGHT_CHROMIUM_PATH` 可以指定已安装的 Chrome。冒烟测试使用一次性本地测试服务，不连接生产站点。

Android 需要 Android SDK Platform 35、Build Tools 35 和 JDK 21。构建脚本读取 `ONETHING_STORE_PASS`，密钥库别名使用 `onething`。请将签名资料放在仓库外，避免把口令写入命令行、仓库或日志。

```powershell
./mobile/android/build.ps1 -BuildTools $env:BUILD_TOOLS -AndroidJar $env:ANDROID_JAR -KeyStore $env:ONETHING_KEYSTORE -Output $env:APK_OUTPUT
./mobile/check-package.ps1 -Package $env:APK_OUTPUT
```

鸿蒙工程位于 `mobile/harmony`。本地使用 DevEco Studio SDK 26 构建，最低兼容 API 12。源码路径含中文时，先将准备好的 harmony 目录复制到纯英文路径再打开。工程中使用的站点和前端资源由 prepare 脚本生成。移交的工程压缩包已经包含这两项。编译后可用 `./mobile/check-package.ps1 -Package $env:HAP_OUTPUT` 逐项比对。

## 真机验收

1. 电脑和平板登录同一账号，启动一分钟专注。平板同步后，连续切换氛围、记一笔、设置，并旋转屏幕，留意闪烁、重叠和键盘遮挡。
2. 在应用前台等待超过系统自动息屏时间，确认屏幕仍亮。切回桌面，确认系统能正常熄屏。
3. 再从电脑发起一分钟专注，平板同步后手动锁屏，等倒计时结束再解锁。在网络恢复后确认两端阶段一致，复盘中仅有一条专注记录。
4. 网络暂时断开时会显示已到点及待同步状态。请勿清除应用数据。联网后若出现需要确认计时器状态，请先查看服务器当前阶段。
