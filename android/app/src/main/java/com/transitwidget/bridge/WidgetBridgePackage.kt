package com.transitwidget.bridge

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class WidgetBridgePackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    when (name) {
      NativeWidgetBridgeSpec.NAME -> WidgetBridgeModule(reactContext)
      NativeAlightAlertSpec.NAME -> AlightAlertModule(reactContext)
      else -> null
    }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    listOf(NativeWidgetBridgeSpec.NAME, NativeAlightAlertSpec.NAME).associateWith {
      ReactModuleInfo(
        it,
        it,
        false, // canOverrideExistingModule
        false, // needsEagerInit
        false, // isCxxModule
        true, // isTurboModule
      )
    }
  }
}
