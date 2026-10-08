#import <Foundation/Foundation.h>
#import <TransitWidgetSpec/TransitWidgetSpec.h>
#import "TransitWidget-Swift.h"

// Must match the App Group enabled on both the app and widget targets.
static NSString *const kAppGroup = @"group.com.transitwidget";
static NSString *const kConfigKey = @"config";

@interface RCTWidgetBridge : NSObject <NativeWidgetBridgeSpec>
@end

@implementation RCTWidgetBridge

RCT_EXPORT_MODULE(WidgetBridge)

- (void)saveConfig:(NSString *)json
           resolve:(RCTPromiseResolveBlock)resolve
            reject:(RCTPromiseRejectBlock)reject
{
  NSUserDefaults *defaults = [[NSUserDefaults alloc] initWithSuiteName:kAppGroup];
  if (defaults == nil) {
    reject(@"no_app_group", @"App Group is not configured", nil);
    return;
  }
  [defaults setObject:json forKey:kConfigKey];
  [WidgetReloader reloadAll];
  resolve(nil);
}

- (void)loadConfig:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve([[[NSUserDefaults alloc] initWithSuiteName:kAppGroup] stringForKey:kConfigKey]);
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeWidgetBridgeSpecJSI>(params);
}

@end
