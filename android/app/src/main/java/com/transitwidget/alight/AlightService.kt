package com.transitwidget.alight

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.transitwidget.MainActivity
import com.transitwidget.R
import java.util.Locale

/**
 * Follows one bus ride with GPS while the app is in the background, as a
 * location foreground service (started from the app's screen, so only
 * while-in-use location permission is needed). Alerts N stops before the
 * destination with a notification and vibration, and speaks it when
 * earphones or Bluetooth audio are connected.
 */
class AlightService : Service(), LocationListener {

  private val handler = Handler(Looper.getMainLooper())
  private var tracker: AlightTracker? = null
  private var nearMode = false
  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private var pendingSpeech: String? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    createChannels()
    tts = TextToSpeech(this) { status ->
      ttsReady = status == TextToSpeech.SUCCESS
      if (ttsReady) {
        tts?.language = Locale.KOREAN
        tts?.setAudioAttributes(SPEECH_ATTRS)
        pendingSpeech?.let(::speak)
      }
      pendingSpeech = null
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      finish("stopped")
      return START_NOT_STICKY
    }
    // Also reached with a null intent when the system restarts the service.
    val status = AlightStore.load(this)
    if (status == null || status.has("ended")) {
      stopSelf()
      return START_NOT_STICKY
    }
    val t = AlightStore.tracker(status)
    tracker = t
    ServiceCompat.startForeground(
      this,
      ONGOING_ID,
      ongoingNotification(t),
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0,
    )
    nearMode = false
    requestLocation()
    handler.removeCallbacksAndMessages(null)
    val left = status.getLong("startedAt") + TIMEOUT_MS - System.currentTimeMillis()
    handler.postDelayed({ finish("timeout") }, left.coerceAtLeast(0))
    handle(t.dueEvents())
    return START_REDELIVER_INTENT
  }

  override fun onLocationChanged(location: Location) {
    val t = tracker ?: return
    val before = t.passed
    val accuracy = if (location.hasAccuracy()) location.accuracy.toDouble() else 0.0
    val events = t.update(location.latitude, location.longitude, accuracy)
    if (t.passed != before) {
      AlightStore.saveProgress(this, t)
      notificationManager().notify(ONGOING_ID, ongoingNotification(t))
      if (!nearMode && t.stopsLeft - t.plan.alertBefore <= NEAR_STOPS) {
        nearMode = true
        requestLocation()
      }
    }
    handle(events)
  }

  // Older Android calls these and crashes without them.
  @Deprecated("Deprecated in Java")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
  override fun onProviderEnabled(provider: String) {}
  override fun onProviderDisabled(provider: String) {}

  /** Far from the alert stop: a fix every 5 s / 30 m. Near it: every 2 s. */
  @SuppressLint("MissingPermission") // Checked by AlightAlertModule before starting.
  private fun requestLocation() {
    val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
    lm.removeUpdates(this)
    val (ms, metres) = if (nearMode) 2_000L to 0f else 5_000L to 30f
    for (provider in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
      if (lm.isProviderEnabled(provider)) {
        lm.requestLocationUpdates(provider, ms, metres, this, Looper.getMainLooper())
      }
    }
  }

  private fun handle(events: List<AlightEvent>) {
    val t = tracker ?: return
    for (e in events) {
      when (e) {
        is AlightEvent.Alert -> alert(t, e.stopsLeft)
        AlightEvent.Arrived -> {
          finish("arrived")
          return
        }
      }
    }
  }

  private fun alert(t: AlightTracker, left: Int) {
    AlightStore.saveProgress(this, t)
    notificationManager().notify(
      ALERT_ID,
      NotificationCompat.Builder(this, ALERT_CHANNEL)
        .setSmallIcon(R.drawable.ic_stat_bus)
        .setContentTitle("${t.plan.routeName}번 하차 알림")
        .setContentText(t.alertText(left))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(NotificationCompat.CATEGORY_REMINDER)
        .setContentIntent(openApp())
        .setAutoCancel(true)
        .build(),
    )
    if (t.plan.vibrate) vibrate()
    if (t.plan.voice && earphonesConnected()) speak(t.speechText(left))
  }

  private fun finish(reason: String) {
    AlightStore.end(this, reason)
    handler.removeCallbacksAndMessages(null)
    (getSystemService(Context.LOCATION_SERVICE) as LocationManager).removeUpdates(this)
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    (getSystemService(Context.LOCATION_SERVICE) as LocationManager).removeUpdates(this)
    tts?.shutdown()
    super.onDestroy()
  }

  private fun vibrate() {
    val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      vibrator.vibrate(VibrationEffect.createWaveform(VIBRATION, -1))
    } else {
      @Suppress("DEPRECATION")
      vibrator.vibrate(VIBRATION, -1)
    }
  }

  /** Wired, USB or any Bluetooth audio output; speakers are not told apart. */
  private fun earphonesConnected(): Boolean {
    val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    return am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in EARPHONE_TYPES }
  }

  private fun speak(text: String) {
    if (!ttsReady) {
      pendingSpeech = text
      return
    }
    // Lower music while speaking, then give it back.
    val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val focus = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(SPEECH_ATTRS)
        .build()
        .also { am.requestAudioFocus(it) }
    } else null
    tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(id: String?) {}
      override fun onDone(id: String?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focus != null) am.abandonAudioFocusRequest(focus)
      }
      @Deprecated("Deprecated in Java")
      override fun onError(id: String?) = onDone(id)
    })
    tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "alight")
  }

  private fun ongoingNotification(t: AlightTracker): Notification {
    val next = t.plan.stops[minOf(t.passed + 1, t.plan.stops.size - 1)]
    return NotificationCompat.Builder(this, ONGOING_CHANNEL)
      .setSmallIcon(R.drawable.ic_stat_bus)
      .setContentTitle("${t.plan.routeName}번 · ${t.plan.dest.name}까지 ${t.stopsLeft}정거장")
      .setContentText("다음 정류장 ${next.name}")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(openApp())
      .addAction(
        0,
        "알림 끄기",
        PendingIntent.getService(
          this,
          1,
          Intent(this, AlightService::class.java).setAction(ACTION_STOP),
          PendingIntent.FLAG_IMMUTABLE,
        ),
      )
      .build()
  }

  private fun openApp(): PendingIntent = PendingIntent.getActivity(
    this,
    0,
    Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
    PendingIntent.FLAG_IMMUTABLE,
  )

  private fun createChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = notificationManager()
    nm.createNotificationChannel(
      NotificationChannel(ONGOING_CHANNEL, "하차 알림 진행 중", NotificationManager.IMPORTANCE_LOW),
    )
    // Vibration is done by hand so the in-app toggle can turn it off.
    nm.createNotificationChannel(
      NotificationChannel(ALERT_CHANNEL, "하차 알림", NotificationManager.IMPORTANCE_HIGH).apply {
        enableVibration(false)
      },
    )
  }

  private fun notificationManager() = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  companion object {
    const val ACTION_START = "com.transitwidget.alight.START"
    const val ACTION_STOP = "com.transitwidget.alight.STOP"
    private const val ONGOING_CHANNEL = "alight_ongoing"
    private const val ALERT_CHANNEL = "alight_alert"
    private const val ONGOING_ID = 41
    private const val ALERT_ID = 42
    private const val TIMEOUT_MS = 90 * 60 * 1000L
    /** Switch to frequent fixes this many stops before the alert stop. */
    private const val NEAR_STOPS = 3
    private val VIBRATION = longArrayOf(0, 400, 200, 400, 200, 400)
    private val SPEECH_ATTRS = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
      .build()
    private val EARPHONE_TYPES = buildSet {
      add(AudioDeviceInfo.TYPE_WIRED_HEADSET)
      add(AudioDeviceInfo.TYPE_WIRED_HEADPHONES)
      add(AudioDeviceInfo.TYPE_USB_HEADSET)
      add(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
      add(AudioDeviceInfo.TYPE_BLUETOOTH_SCO)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) add(AudioDeviceInfo.TYPE_BLE_HEADSET)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) add(AudioDeviceInfo.TYPE_BLE_SPEAKER)
    }
  }
}
