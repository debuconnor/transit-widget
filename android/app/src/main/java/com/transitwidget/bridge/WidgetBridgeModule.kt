package com.transitwidget.bridge

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.transitwidget.widget.TransitWidgetProvider
import com.transitwidget.widget.WidgetStore

class WidgetBridgeModule(private val context: ReactApplicationContext) :
  NativeWidgetBridgeSpec(context) {

  override fun saveConfig(json: String, promise: Promise) {
    WidgetStore.save(context, json)
    TransitWidgetProvider.refreshAll(context)
    promise.resolve(null)
  }

  override fun loadConfig(promise: Promise) {
    promise.resolve(WidgetStore.load(context))
  }
}
