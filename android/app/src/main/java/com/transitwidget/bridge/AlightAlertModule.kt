package com.transitwidget.bridge

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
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

  override fun getLocation(promise: Promise) {
    if (LOCATION.any(::granted)) {
      fix(promise)
      return
    }
    val activity = context.currentActivity as? PermissionAwareActivity
    if (activity == null) {
      promise.resolve(null)
      return
    }
    activity.requestPermissions(LOCATION.toTypedArray(), LOCATION_REQUEST_CODE) { code, _, _ ->
      if (code != LOCATION_REQUEST_CODE) return@requestPermissions false
      // Approximate location is enough to find nearby stops.
      if (LOCATION.any(::granted)) fix(promise) else promise.resolve(null)
      true
    }
  }

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  /** A fix from the last 2 minutes if there is one, else one fresh fix (null after 15 s). */
  @SuppressLint("MissingPermission")
  private fun fix(promise: Promise) {
    val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
      .filter { lm.isProviderEnabled(it) }
    val recent = providers.mapNotNull { lm.getLastKnownLocation(it) }
      .filter { System.currentTimeMillis() - it.time < RECENT_MS }
      .minByOrNull { it.accuracy }
    if (recent != null) {
      promise.resolve(json(recent))
      return
    }
    // Network answers fast indoors; GPS when network location is off.
    val provider = providers.lastOrNull()
    if (provider == null) {
      promise.resolve(null)
      return
    }
    val handler = Handler(Looper.getMainLooper())
    var done = false
    lateinit var listener: LocationListener
    val finish = { loc: Location? ->
      if (!done) {
        done = true
        lm.removeUpdates(listener)
        handler.removeCallbacksAndMessages(null)
        promise.resolve(loc?.let(::json))
      }
    }
    // All methods spelled out: before API 30 the others have no default body.
    listener = object : LocationListener {
      override fun onLocationChanged(location: Location) = finish(location)
      override fun onProviderEnabled(provider: String) {}
      override fun onProviderDisabled(provider: String) {}
      override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    }
    handler.postDelayed({ finish(null) }, FIX_TIMEOUT_MS)
    lm.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
  }

  private fun json(loc: Location) = JSONObject()
    .put("lat", loc.latitude)
    .put("lng", loc.longitude)
    .put("accuracy", if (loc.hasAccuracy()) loc.accuracy.toDouble() else 0.0)
    .toString()

  private companion object {
    const val REQUEST_CODE = 4101
    const val LOCATION_REQUEST_CODE = 4102
    const val RECENT_MS = 2 * 60_000L
    const val FIX_TIMEOUT_MS = 15_000L
    val LOCATION = listOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)
    val PERMISSIONS = buildList {
      // Android 12+ ignores a fine request without coarse in the same call.
      add(Manifest.permission.ACCESS_COARSE_LOCATION)
      add(Manifest.permission.ACCESS_FINE_LOCATION)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) add(Manifest.permission.POST_NOTIFICATIONS)
    }
  }
}
