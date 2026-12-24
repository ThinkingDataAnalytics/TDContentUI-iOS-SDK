#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

FOUNDATION_EXPORT NSString * const TDContentUIErrorDomain;
FOUNDATION_EXPORT NSString * const TDContentUIErrorFieldKey;

typedef NS_ENUM(NSInteger, TDContentUIErrorCode) {
    TDContentUIErrorInvalidJSON = 1,
    TDContentUIErrorInvalidConfig,
    TDContentUIErrorUnsupportedVersion,
    TDContentUIErrorUnsupportedTemplate,
    TDContentUIErrorInvalidAction,
    TDContentUIErrorInvalidURL,
    TDContentUIErrorInvalidHTML,
    TDContentUIErrorUnsafeHTML,
    TDContentUIErrorHTMLButtonMismatch,
    TDContentUIErrorHTMLLoadFailed,
    TDContentUIErrorImageUnavailable,
    TDContentUIErrorActionHandlerRequired,
    TDContentUIErrorActionFailed,
};

typedef NS_ENUM(NSInteger, TDContentUITemplate) {
    TDContentUITemplateModalImage,
    TDContentUITemplateModalImageText,
    TDContentUITemplateBottomSheetImage,
    TDContentUITemplateBottomSheetImageText,
    TDContentUITemplateHTML,
};

typedef NS_ENUM(NSInteger, TDContentUIActionType) {
    TDContentUIActionNone,
    TDContentUIActionDismiss,
    TDContentUIActionWebURL,
    TDContentUIActionDeepLink,
    TDContentUIActionSuppressToday,
};

typedef NS_ENUM(NSInteger, TDContentUIActionSource) {
    TDContentUIActionSourceButton,
    TDContentUIActionSourceImage,
};

typedef NS_ENUM(NSInteger, TDContentUIState) {
    TDContentUIStatePending,
    TDContentUIStatePreparing,
    TDContentUIStateVisible,
    TDContentUIStateClosed,
    TDContentUIStateFailed,
};

typedef NS_ENUM(NSInteger, TDContentUIReadyResult) {
    TDContentUIReadyShown = 1,
    TDContentUIReadyClosed,
    TDContentUIReadyFailed,
};

typedef NS_ENUM(NSInteger, TDContentUIPopupStrategy) {
    TDContentUIPopupStrategyQueue = 0,  // 按提交顺序依次展示。
    TDContentUIPopupStrategySingle = 1, // 展示槽位已占用时跳过本次请求。
    TDContentUIPopupStrategyStack = 2,  // 叠在当前弹窗上，退场后恢复下层。
};

typedef NS_ENUM(NSInteger, TDContentUICloseReason) {
    TDContentUICloseProgrammatic,
    TDContentUICloseButton,
    TDContentUICloseOverlay,
    TDContentUICloseAuto,
    TDContentUICloseAction,
    TDContentUICloseSkipped,
    TDContentUICloseNoHost,
    TDContentUICloseHostRemoved,
    TDContentUICloseDestroyed,
    TDContentUICloseQueueFull,
};

/// 校验后的 UIConfig。template.id 指定原生模板或 html，template.version 为 1。
@interface TDContentUIMessage : NSObject

@property (nonatomic, readonly) TDContentUITemplate templateType;
+ (nullable instancetype)messageWithUIConfig:(NSDictionary *)config error:(NSError **)error;

- (instancetype)init NS_UNAVAILABLE;
+ (instancetype)new NS_UNAVAILABLE;

@end

/// 校验后的业务动作。
@interface TDContentUIAction : NSObject

@property (nonatomic, readonly) TDContentUIActionType type;
@property (nonatomic, copy, readonly, nullable) NSString *target;
@property (nonatomic, readonly) BOOL dismiss;

- (instancetype)init NS_UNAVAILABLE;
+ (instancetype)new NS_UNAVAILABLE;

@end

/// 点击来源、元素 ID 及可用于回执的按钮槽位。图片没有槽位。
@interface TDContentUIActionEvent : NSObject

@property (nonatomic, readonly) TDContentUIActionSource source;
@property (nonatomic, copy, readonly) NSString *elementID;
@property (nonatomic, strong, readonly, nullable) NSNumber *buttonSlot;
@property (nonatomic, strong, readonly) TDContentUIAction *action;

- (instancetype)init NS_UNAVAILABLE;
+ (instancetype)new NS_UNAVAILABLE;

@end

/// 一次展示请求。所有回调均在主线程。Ready 结果只确定一次，可在完成后订阅。
@interface TDContentUIDisplayHandle : NSObject

@property (nonatomic, copy, readonly) NSString *identifier;
@property (atomic, readonly) TDContentUIState state;
- (void)onReady:(void (^)(TDContentUIReadyResult result))callback;
/// 异步动作处理期间暂停业务按钮和图片动作，处理结束后传 NO 恢复。仅对已展示的弹窗生效。
- (void)setActionPending:(BOOL)pending;
- (void)close;

- (instancetype)init NS_UNAVAILABLE;
+ (instancetype)new NS_UNAVAILABLE;

@end

/// 动作处理器在主线程调用，可在任意线程提交结果。nil 表示成功。
typedef void (^TDContentUIActionCompletion)(NSError * _Nullable error);
typedef void (^TDContentUIActionHandler)(TDContentUIActionEvent *event,
                                        TDContentUIDisplayHandle *handle,
                                        TDContentUIActionCompletion completion);

/// 调用 show 时复制处理器。导航默认由系统执行，当日抑制由接入方保存。
@interface TDContentUIActionHandlers : NSObject <NSCopying>

@property (nonatomic, copy, nullable) TDContentUIActionHandler navigate;
@property (nonatomic, copy, nullable) TDContentUIActionHandler suppressToday;

@end

/// 调用 show 时复制回调。图片失败会回调 onError，仍可展示占位图。
@interface TDContentUICallbacks : NSObject <NSCopying>

@property (nonatomic, copy, nullable) void (^onShown)(TDContentUIDisplayHandle *handle);
@property (nonatomic, copy, nullable) void (^onAction)(TDContentUIActionEvent *event, TDContentUIDisplayHandle *handle);
@property (nonatomic, copy, nullable) void (^onClose)(TDContentUICloseReason reason, TDContentUIDisplayHandle *handle);
@property (nonatomic, copy, nullable) void (^onError)(NSError *error, TDContentUIDisplayHandle *handle);

@end

/// 独立渲染 SDK。默认一次展示一条消息，最多 10 条待展示请求按提交顺序等待。
@interface TDContentUI : NSObject

/// 获取正式 SDK 版本（x.y.z），可在创建实例前调用。
+ (NSString *)getSDKVersion;
+ (NSString *)SDKVersion;
+ (BOOL)isHTMLSupported;

/// 预计即将显示 HTML 时可预热一个短期渲染器。预热不会加载消息或发送展示回调。
- (void)prepareHTMLRenderer;

/// 传 nil 时自动寻找唯一前台场景的 keyWindow。多场景宿主可传当前可见的控制器。
/// 等待中的句柄为 Pending，可用 close 取消。取出请求时重新确认展示宿主。
/// 等待名额用完时，新请求以 QueueFull 关闭，Ready 结果为 Closed。
/// DISMISS 在 onAction 之后关闭，其他动作由宿主处理。
- (TDContentUIDisplayHandle *)showMessage:(TDContentUIMessage *)message
                     fromViewController:(nullable UIViewController *)viewController
                               callbacks:(nullable TDContentUICallbacks *)callbacks;

/// Single 模式遇到正在准备、展示或退场的消息时以 Skipped 结束，新请求不进入等待队列。
/// Stack 模式在同一展示宿主中叠加弹窗，只有顶层可操作并计算自动关闭时间。
/// Stack 最多保留 5 层，处理新请求时已满则以 Skipped 结束。
- (TDContentUIDisplayHandle *)showMessage:(TDContentUIMessage *)message
                     fromViewController:(nullable UIViewController *)viewController
                               callbacks:(nullable TDContentUICallbacks *)callbacks
                           popupStrategy:(TDContentUIPopupStrategy)popupStrategy;

/// Content UI 执行动作并在等待期间暂停业务控件，onAction 通知点击。
/// 处理器为 nil 时仍使用系统导航。SUPPRESS_TODAY 需要提供 suppressToday 处理器。
- (TDContentUIDisplayHandle *)showMessage:(TDContentUIMessage *)message
                     fromViewController:(nullable UIViewController *)viewController
                               callbacks:(nullable TDContentUICallbacks *)callbacks
                          actionHandlers:(nullable TDContentUIActionHandlers *)actionHandlers
                           popupStrategy:(TDContentUIPopupStrategy)popupStrategy;

/// 关闭本实例正在展示的消息并取消其等待请求。destroy 后新请求会以 Destroyed 结束。
- (void)destroy;

@end

NS_ASSUME_NONNULL_END
