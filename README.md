# TDContentUI iOS SDK

TDContentUI 在 iOS 上校验和渲染通用 `UIConfig` 字典。配置以 `template.id` 选择模板，`template.version` 为 `1`，`data`、`styles` 和 `behavior` 分别描述内容、样式和交互。内容字段与默认样式见 `ta-multiverse/apps/hermes/src/components/in-app-message/model.ts`，HTML 容器和轮播标记见同目录的 `html.ts`。SDK 使用 Objective-C、UIKit 和 WebKit，最低支持 iOS 12，可独立接入。

| UIConfig 的 `template.id` | 展示 |
| --- | --- |
| `modal_image`、`modal_image_text` | 居中的图片或图文卡片 |
| `bottom_sheet_image`、`bottom_sheet_image_text` | 背景贴窗口底边，内容留在安全区内的图片或图文卡片 |
| `html` | 居中的静态 HTML 卡片，支持 SDK 内置轮播 |

原生布局按窗口安全区宽度读取 `widthPercent` 或 `landscapeWidthPercent`，超高内容可以滚动。HTML 使用同样的宽度、遮罩、关闭按钮和业务按钮配置。移动端保留对 `maxWidth`、`bottomSheet.desktopPosition` 的解析兼容。模板示例位于 [DevelopProgram/Fixtures](_do_not_upload_to_github/DevelopProgram/Fixtures)，来自 Android Demo 的同款协议样例。

### 键盘操作

弹窗显示后，按 Tab 依次选择可用的业务按钮、可点击图片和关闭按钮，Shift+Tab 反向选择。按回车或空格执行选中控件的动作。HTML 模板中的原生业务按钮沿用这套操作。网页内部控件由 WebKit 处理。

只有顶层弹窗处理按键。弹窗不会主动结束宿主正在进行的文本输入。最后一层弹窗关闭时，如果原控件仍在当前窗口且宿主没有切换焦点，键盘焦点会交还原控件。

## 接入

### Swift Package Manager

SwiftPM 接入需要 Swift tools 5.10 或以上版本，最低支持 iOS 12。在 Xcode 的 **File → Add Package Dependencies** 输入 `https://github.com/ThinkingDataAnalytics/TDContentUI-iOS-SDK.git`，选择包含 `Package.swift` 的版本，将 `TDContentUI` 产品添加到 App target。

TDContentUI 可独立使用。SwiftPM 会嵌入动态框架，随框架交付 HTML 渲染器、图片、本地化和隐私清单。已通过 SwiftPM 引入 TDStrategy 时，无需重复添加 TDContentUI。

```swift
import TDContentUI

let contentUI = TDContentUI()
print(TDContentUI.getSDKVersion())
```

### CocoaPods 和手动接入

二进制交付目录包含 `TDContentUI.podspec` 和 `TDContentUI/Classes/TDContentUI.xcframework`。在宿主的 Podfile 中指向该目录。

```ruby
pod 'TDContentUI', :path => '../td-content-ui-ios'
```

手动集成时，在 Xcode 的 **Frameworks, Libraries, and Embedded Content** 中添加 `TDContentUI.xcframework`，选择 **Embed & Sign**。HTML 渲染器、本地化和隐私清单随框架交付。

```objc
#import <TDContentUI/TDContentUI.h>

// 创建实例前即可查询正式 SDK 版本。例如 1.0.0-test.4 返回 1.0.0。
NSString *sdkVersion = [TDContentUI getSDKVersion];

// 保留 SDK 实例，例如将它作为宿主控制器的属性。
self.contentUI = [TDContentUI new];

NSDictionary *config = @{
    @"template": @{@"id": @"modal_image_text", @"version": @1},
    @"data": @{@"title": @"活动提醒"}
};
NSError *error = nil;
TDContentUIMessage *message = [TDContentUIMessage messageWithUIConfig:config error:&error];
if (!message) {
    NSLog(@"Content UI payload: %@", error.userInfo[TDContentUIErrorFieldKey]);
    return;
}

TDContentUICallbacks *callbacks = [TDContentUICallbacks new];
callbacks.onShown = ^(TDContentUIDisplayHandle *handle) {
    // 确认可见后记录曝光。
};
callbacks.onAction = ^(TDContentUIActionEvent *event, TDContentUIDisplayHandle *handle) {
    // 记录点击，例如使用 event.buttonSlot 上报对应的按钮槽位。
};
callbacks.onClose = ^(TDContentUICloseReason reason, TDContentUIDisplayHandle *handle) {
    // 根据关闭原因更新宿主状态。
};
callbacks.onError = ^(NSError *error, TDContentUIDisplayHandle *handle) {
    // 可通过 handle.state 区分终态失败与图片占位降级。
};

TDContentUIDisplayHandle *handle = [self.contentUI showMessage:message fromViewController:self callbacks:callbacks
                                              actionHandlers:nil popupStrategy:TDContentUIPopupStrategyQueue];
[handle onReady:^(TDContentUIReadyResult result) {
    // Shown、Closed 或 Failed。已完成后订阅也会收到一次结果。
}];
```

- 所有展示回调在主线程。默认每次展示一条消息，其余请求按提交顺序等待，当前弹窗退场后再处理队首。等待中的句柄为 `Pending`，可用 `close` 取消。每条消息轮到时检查展示宿主。传入当前控制器可指定窗口，传 `nil` 时使用唯一可用的前台 key window。
- 同一进程最多保留 10 条待展示请求，包含已提交到主线程、尚未入队的请求。名额用完时，新请求通过 `onClose` 返回 `TDContentUICloseQueueFull`，Ready 结果为 `TDContentUIReadyClosed`。
- Stack 模式最多保留 5 层，包含准备中和正在退场的弹窗。处理新请求时如果已满，`onClose` 返回 `TDContentUICloseSkipped`，Ready 结果为 `TDContentUIReadyClosed`。一层退场后可以继续叠加。
- 调用 `destroy` 会关闭该实例的当前消息并清理该实例的等待请求，队列中其他实例的请求继续处理。
- `onAction` 通知点击。`DISMISS` 在通知后关闭。图片动作的 `buttonSlot` 为空，`primary` 与 `secondary` 分别是 1 和 2，自定义 ID 按配置顺序编号。
- 使用带 `actionHandlers` 参数的入口时，`WEB_URL` 和 `DEEP_LINK` 默认通过 iOS 打开，可用 `navigate` 接管。打开成功后按 `dismiss` 决定是否关闭，默认关闭。`SUPPRESS_TODAY` 调用接入方的 `suppressToday` 保存抑制，成功后关闭。
- 自定义处理器调用 `completion(nil)` 表示成功。等待期间 SDK 禁用业务按钮和图片动作，专用关闭入口仍可用。失败时通过 `onError` 报告并恢复业务操作。缺少 `suppressToday` 时报告 `TDContentUIErrorActionHandlerRequired`。
- 旧展示入口沿用宿主在 `onAction` 中执行导航和当日抑制的方式。迁移时改用带 `actionHandlers` 的入口，并把自定义动作移到对应的处理器中。
- HTML 内容来自 `data.html`。普通按钮和链接作为内容渲染，点击不触发 Content UI 业务动作或回执。通过 `data.buttons` 配置最多两个底部原生按钮，使用通用按钮校验、样式和回执规则。支持 `data-inapp-carousel`、`data-inapp-slide` 和 `data-inapp-control="next|previous"`。渲染时会剔除创意中的 `<script>` 标签，内联事件、表单和子页面会被拒绝。可调用 `+[TDContentUI isHTMLSupported]` 检查 SDK 的 WebKit 渲染资源。
- HTML 会先显示原生加载提示，再启动 WebView。正式内容就绪后启用底部原生按钮并触发 `onShown`。已用过的 WebView 清空后最多保留 5 秒供同一实例复用。宿主可通过 `prepareHTMLRenderer` 提前预热 WebView，适合在展示操作之前有空闲时间的场景。
- 图片支持 HTTP(S)，遵守宿主的 App Transport Security 设置。原生模板先带图片占位展示，图片就绪后替换。请求失败时保留占位，并通知 `onError`。自动关闭从可见后开始，在应用或场景失去前台时暂停。
- 原生和 HTML 模板都支持 GIF 动画，按实际图片内容识别格式。SDK 通过原生网络下载可直接访问的外链图片，图床无需返回 CORS 响应头。图片下载上限为 8 MiB，GIF 解码会按像素预算缩放，无法在预算内完成动画时使用首帧。
- 原生和 HTML 模板按完整 URL 共用 64 MiB 压缩原图缓存，图片最多复用 24 小时，并遵守图床要求重新请求或禁止缓存的响应头。HTML 另外用 32 MiB 磁盘缓存缩放后的压缩 GIF。缓存有效且原图内容匹配时，WebView 直接使用缩放结果。
- 原生和 HTML 模板在图片区域显示静态占位图。图片就绪后替换占位，加载失败时保留占位图。底部按钮可独立操作，缓存命中时直接解码并展示图片。

### 与 Strategy 联调

Strategy 将内置任务的 `inAppMessage`（字典或 JSON 字符串）转成 `UIConfig` 后提交给 Content UI。例如，`layout = bottom_sheet`、`template.id = image_text` 转为 `template.id = bottom_sheet_image_text`。Strategy 用原任务的触发上下文记录回执。送达对应 `6`，实际展示对应 `14`，业务按钮槽位 1 / 2 分别对应 `15` / `16`。使用自定义通道的宿主自行构造上述 `UIConfig` 并处理回执。

DevelopProgram 使用同级 `tdstrategy-ios-sdk` 的源码 Pod，启动时开启 Analytics、RemoteConfig 和 Strategy 日志。默认沿用 Android Demo 的 `debug-appid`、`http://10.82.6.125:8991` 和 `login` 事件。可在 Xcode 的 **Edit Scheme → Run → Arguments → Environment Variables** 中覆盖：

| 环境变量 | 用途 |
| --- | --- |
| `TD_STRATEGY_APP_ID` | 联调项目的 App ID |
| `TD_STRATEGY_BASE_URL` | SDK 服务基础地址，请求路径由 SDK 拼接。留空时关闭策略联调 |
| `TD_STRATEGY_TRIGGER_EVENT` | 自定义埋点事件。留空时使用当前模板对应的事件 |

| 模板 | 测试事件 |
| --- | --- |
| 图文 | `content_ui_test` |
| 图片 | `content_ui_test_modal_image` |
| 底部图片 | `content_ui_test_sheet_image` |
| 底部图文 | `content_ui_test_sheet_image_text` |
| HTML | `content_ui_test_html` |

运行 Demo 后，点 **刷新策略** 请求 `td_strategy`。在 Xcode 控制台看到拉取成功后，点 **上报 <事件名>**。策略后台的内置应用内任务需要匹配该事件，且目标受众覆盖当前测试用户。Xcode 控制台会打印任务拉取、匹配及回执。**展示选中模板** 可直接预览本地 JSON。真机连接局域网联调服务时，允许 Demo 的本地网络访问。

## 开发与验证

- SDK 源码和资源在 `_do_not_upload_to_github/TDContentUI/`。
- 内部源码联调使用 `pod 'TDContentUI', :path => '../td-content-ui-ios/_do_not_upload_to_github'`。该目录的 podspec 与根目录的二进制 podspec 各自独立。
- 运行 `./run.sh pod-install` 后，在 Xcode 打开 `_do_not_upload_to_github/DevelopProgram/DevelopProgram.xcworkspace`，运行 `DevelopProgram` scheme。Demo 使用本地源码 Pod，可直接调试 SDK 改动。真机运行时给 `DevelopProgram` target 选择 Team。
- Demo 可编辑模板 JSON，展示后记录回调。原生离线样例使用图片占位，可填入 HTTPS 地址验证实际图片。
- `./run.sh test` 安装 Demo 依赖并运行 XCTest 和 XCUITest。可通过 `IOS_TEST_DESTINATION='platform=iOS Simulator,id=<UUID>'` 指定模拟器。

## 二进制打包与发布

| 操作 | 入口 | 版本或目的地 |
| --- | --- | --- |
| 打包 XCFramework | `./run.sh build-framework` | 读取根 podspec 版本，归档 iOS arm64 和模拟器 arm64、x86_64 |
| 发布测试 Pod | `./run.sh publish-test-pod` | `x.y.z-test.N` tag，TestPodSpec 私库 |
| 发布正式 Pod | `./run.sh publish-pod` | `vx.y.z` tag，默认发布到 Trunk |

在打包机的项目根目录执行打包。入口 `_do_not_upload_to_github/Script/ci_build_framework.sh` 使用现有 FrameworkProject。产物通过架构、版本和资源校验后写入 `TDContentUI/Classes/TDContentUI.xcframework`，旧产物保存在 `build/previous-framework.*/`。可通过 `TD_CONTENT_UI_OUTPUT` 指定输出路径。

测试版先更新 `_do_not_upload_to_github/Script/publish_to_TestPodSpec/TDContentUI.podspec` 的版本号。Jenkins 在选定的打包分支提交外层 XCFramework，发布时先推送该分支，再将同一提交推到测试版本 tag，随后校验并发布二进制测试 Pod。从 `main` 打包时，产物提交推回 `main`。已有 tag 必须指向本次发布的提交。手动发布前需在目标分支提交外层 XCFramework。脚本复用按 URL 匹配到的本地 TestPodSpec 配置。

正式发布时，在 Jenkins 启用 `sync_to_github`，将根 podspec、`Package.swift`、`TDContentUI/Classes/TDContentUI.xcframework` 和 `LICENSE` 同步到正式仓库并创建 `v{version}` tag。启用 `upload_release_pod` 时，Jenkins 在同步后校验并发布正式 Podspec，CocoaPods 按该 tag 下载二进制。使用自管的 Specs 仓库时，可运行 `./run.sh publish-pod --repo <本机已配置的仓库名>`。源码、内部 Demo、测试和打包脚本留在开发仓库。[正式 GitHub 仓库](https://github.com/ThinkingDataAnalytics/TDContentUI-iOS-SDK)

两个发布入口均可加 `--dry-run` 检查本地版本和二进制。`--dry-run` 不创建 tag 或发布 Pod。

CocoaPods 计划于 2026 年 12 月 2 日将 Trunk 改为只读。使用自管的 Specs 仓库，可继续发布新的正式版本。[CocoaPods 公告](https://blog.cocoapods.org/CocoaPods-Specs-Repo/)
