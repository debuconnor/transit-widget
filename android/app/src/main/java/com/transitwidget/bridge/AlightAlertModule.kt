package com.transitwidget.bridge

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.PermissionAwareActivity
import com.transitwidget.alight.AlightService
import com.transitwidget.alight.AlightStore
import com.transitwidget.alight.TripPlan
import org.json.JSONObject

/** JS side: src/native/NativeAlightAlert.ts. */
class AlightAlertModule(private val context: ReactApplicationContext) :
  NativeAlightAlertSpec(context) {

  override fun start(planJson: String, promise: Promise) {
    val plan = try {
      TripPlan.parse(JSONObject(planJson))
    } catch (e: Exception) {
      promise.reject("bad_plan", e)
      return
    }
    val missing = PERMISSIONS.filter {
      ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED
    }
    if (missing.isEmpty()) {
      launch(plan, promise)
      return
    }
    val activity = context.currentActivity as? PermissionAwareActivity
    if (activity == null) {
      promise.reject("no_activity", "앱 화면에서 다시 시도해 주세요.")
      return
    }
    activity.requestPermissions(missing.toTypedArray(), REQUEST_CODE) { code, _, _ ->
      if (code != REQUEST_CODE) return@requestPermissions false
      // "Approximate" location alone is too coarse to count stops.
      val fineOk = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED
      val notifyOk = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED
      if (fineOk && notifyOk) {
        launch(plan, promise)
      } else {
        promise.reject("permission", "정확한 위치와 알림 권한이 있어야 하차 알림을 쓸 수 있어요.")
      }
      true
    }
  }

  private fun launch(plan: TripPlan, promise: Promise) {
    AlightStore.start(context, plan)
    ContextCompat.startForegroundService(
      context,
      Intent(context, AlightService::class.java).setAction(AlightService.ACTION_START),
    )
    promise.resolve(null)
  }

  override fun stop(promise: Promise) {
    AlightStore.end(context, "stopped")
    context.startService(Intent(context, AlightService::class.java).setAction(AlightService.ACTION_STOP))
    promise.resolve(null)
  }

  override fun getStatus(promise: Promise) {
    // Same shape as AlightStatus in src/types.ts (extra fields are ignored).
    promise.resolve(AlightStore.loadJson(context))
  }

  private companion object {
    const val REQUEST_CODE = 4101
    val PERMISSIONS = buildList {
      // Android 12+ ignores a fine request without coarse in the same call.
      add(Manifest.permission.ACCESS_COARSE_LOCATION)
      add(Manifest.permission.ACCESS_FINE_LOCATION)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) add(Manifest.permission.POST_NOTIFICATIONS)
    }
  }
}
