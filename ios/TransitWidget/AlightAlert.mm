#import <Foundation/Foundation.h>
#import <TransitWidgetSpec/TransitWidgetSpec.h>

// Implemented in AlightController.swift; declared here for the same reason
// WidgetBridge.mm declares WidgetReloader (no TransitWidget-Swift.h import).
@interface AlightController : NSObject
@property (class, nonatomic, readonly) AlightController *shared;
- (void)start:(NSString *)planJson completion:(void (^)(NSString *_Nullable error))completion;
- (void)stop;
- (nullable NSString *)statusJson;
@end

@interface OneShotLocation : NSObject
@property (class, nonatomic, readonly) OneShotLocation *shared;
- (void)get:(void (^)(NSString *_Nullable json))completion;
@end

// JS side: src/native/NativeAlightAlert.ts.
@interface RCTAlightAlert : NSObject <NativeAlightAlertSpec>
@end

@implementation RCTAlightAlert

RCT_EXPORT_MODULE(AlightAlert)

// CoreLocation and the notification delegate want the main thread.
- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (void)start:(NSString *)planJson resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [AlightController.shared start:planJson
                      completion:^(NSString *error) {
                        if (error) {
                          reject(@"alight", error, nil);
                        } else {
                          resolve(nil);
                        }
                      }];
}

- (void)stop:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [AlightController.shared stop];
  resolve(nil);
}

- (void)getStatus:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve([AlightController.shared statusJson]);
}

- (void)getLocation:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [OneShotLocation.shared get:^(NSString *json) {
    resolve(json);
  }];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeAlightAlertSpecJSI>(params);
}

@end
