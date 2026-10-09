#import <Foundation/Foundation.h>
#import <TransitWidgetSpec/TransitWidgetSpec.h>

// Implemented in WidgetReloader.swift. Declared here rather than importing
// TransitWidget-Swift.h, which also exposes the Swift app delegate and fails
// to compile without React's app delegate headers.
@interface WidgetReloader : NSObject
+ (void)reloadAll;
@end

// group.$(APP_ID_PREFIX), written into Info.plist at build time; must match
// the App Group in both targets' entitlements.
static NSString *AppGroup(void)
{
  return [NSBundle.mainBundle objectForInfoDictionaryKey:@"AppGroup"];
}
static NSString *const kConfigKey = @"config";

@interface RCTWidgetBridge : NSObject <NativeWidgetBridgeSpec>
@end

@implementation RCTWidgetBridge

RCT_EXPORT_MODULE(WidgetBridge)

- (void)saveConfig:(NSString *)json
           resolve:(RCTPromiseResolveBlock)resolve
            reject:(RCTPromiseRejectBlock)reject
{
  NSUserDefaults *defaults = [[NSUserDefaults alloc] initWithSuiteName:AppGroup()];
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
  resolve([[[NSUserDefaults alloc] initWithSuiteName:AppGroup()] stringForKey:kConfigKey]);
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeWidgetBridgeSpecJSI>(params);
}

@end
