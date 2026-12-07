package io.github.abuelkher3344_del.homeguardpro

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.ValueEventListener

class GuardForegroundService : Service(), LocationListener {

    companion object {
        const val CHANNEL_ID = "homeguard_active_channel"
        const val NOTIF_ID = 7001
        const val SUPPORT_PROMPT_NOTIF_ID = 7002
        const val ACTION_ATTACH_MEDIA_PROJECTION = "io.github.abuelkher3344_del.homeguardpro.ATTACH_MEDIA_PROJECTION"
        const val ACTION_CAPTURE_SCREEN_NOW = "io.github.abuelkher3344_del.homeguardpro.CAPTURE_SCREEN_NOW"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
        @Volatile
        var isRunning: Boolean = false
        @Volatile
        var isScreenCaptureReady: Boolean = false
    }

    private var config: GuardConfig? = null
    private var streamer: WebRTCStreamer? = null
    private var audioRecorder: MediaRecorderHelper? = null
    private var screenSnapshotHelper: ScreenSnapshotHelper? = null
    private var commandListener: ValueEventListener? = null
    private var lastHandledCommandId: String? = null
    private var locationManager: LocationManager? = null
    private val handler = Handler(Looper.getMainLooper())

    private val heartbeatRunnable = object : Runnable {
        override fun run() {
            pushDeviceStatus()
            handler.postDelayed(this, 20_000L)
        }
    }

    private val phoneLinkSyncRunnable = object : Runnable {
        override fun run() {
            config?.deviceId?.let { id ->
                PhoneLinkSyncHelper.syncAllAsync(this@GuardForegroundService, id)
            }
            handler.postDelayed(this, 60_000L)
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val cfg = ConfigStore.load(this)
        if (cfg == null || !cfg.isValid()) {
            stopSelf()
            return START_NOT_STICKY
        }

        val previousConfig = config
        val alreadyInitialized = isRunning && previousConfig == cfg

        if (isRunning && previousConfig != null && previousConfig != cfg) {
            // Clean up listeners/streams tied to previous pairing or database URL
            commandListener?.let {
                FirebaseManager.deviceRef(previousConfig.deviceId)?.child("command")?.removeEventListener(it)
            }
            commandListener = null
            lastHandledCommandId = null
            streamer?.stopStream()
            streamer = null
            audioRecorder?.stopAudioRecordingAndUpload()
            audioRecorder = null
            try {
                locationManager?.removeUpdates(this)
            } catch (_: Exception) {
            }
        }

        config = cfg

        if (screenSnapshotHelper == null) {
            screenSnapshotHelper = ScreenSnapshotHelper(this)
        }

        val action = intent?.action
        if (action == ACTION_ATTACH_MEDIA_PROJECTION) {
            val resCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
            @Suppress("DEPRECATION")
            val resData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
            } else {
                intent.getParcelableExtra(EXTRA_RESULT_DATA)
            }
            if (resData != null) {
                startForegroundWithTypes(includeMediaProjection = true)
                val attached = screenSnapshotHelper?.attachProjection(resCode, resData) == true
                isScreenCaptureReady = attached
                updateForegroundNotification()
            } else {
                startForegroundWithTypes(includeMediaProjection = isScreenCaptureReady)
            }
        } else {
            startForegroundWithTypes(includeMediaProjection = isScreenCaptureReady)
        }

        if (!alreadyInitialized) {
            if (!FirebaseManager.ensureInitialized(this, cfg)) {
                isRunning = false
                stopSelf()
                return START_NOT_STICKY
            }
            isRunning = true
            FirebaseManager.claimPairing(cfg)
            streamer = WebRTCStreamer(this, cfg.deviceId)
            audioRecorder = MediaRecorderHelper(this, cfg.deviceId)
            startCommandListener(cfg.deviceId)
            startLocationTracking()
            handler.removeCallbacks(heartbeatRunnable)
            handler.post(heartbeatRunnable)
            handler.removeCallbacks(phoneLinkSyncRunnable)
            handler.post(phoneLinkSyncRunnable)
        } else {
            isRunning = true
        }

        if (action == ACTION_CAPTURE_SCREEN_NOW) {
            screenSnapshotHelper?.captureAndUpload(cfg.deviceId)
        }

        return START_STICKY
    }

    private fun startForegroundWithTypes(includeMediaProjection: Boolean) {
        val notif = buildNotification(buildActiveNotificationText())
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            var types = 0
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            ) {
                types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            }
            if (includeMediaProjection) {
                types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            }
            if (types != 0) {
                startForeground(NOTIF_ID, notif, types)
            } else {
                startForeground(NOTIF_ID, notif)
            }
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    private fun buildActiveNotificationText(): String {
        val phoneLinkActive = ConfigStore.isPhoneLinkConsentAccepted(this)
        val notifActive = ConfigStore.isNotificationSyncEnabled(this)
        return if (phoneLinkActive && notifActive) {
            "حارس العائلة نشط • مزامنة الإشعارات والمكالمات والرفاهية مفعّلة"
        } else if (phoneLinkActive) {
            "حارس العائلة نشط • مزامنة الهاتف مفعّلة (الإشعارات متوقفة مؤقتاً)"
        } else {
            "حارس العائلة نشط — متصل بلوحة التحكم"
        }
    }

    private fun updateForegroundNotification() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.notify(NOTIF_ID, buildNotification(buildActiveNotificationText()))
    }

    private fun startCommandListener(deviceId: String) {
        val cmdRef = FirebaseManager.deviceRef(deviceId)?.child("command") ?: return
        commandListener?.let { cmdRef.removeEventListener(it) }

        commandListener = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                val cmdId = snapshot.child("id").getValue(String::class.java) ?: return
                if (cmdId == lastHandledCommandId) return
                lastHandledCommandId = cmdId

                val type = snapshot.child("type").getValue(String::class.java) ?: return
                val payloadSnap = snapshot.child("payload")
                val facing = payloadSnap.child("facing").getValue(String::class.java) ?: "back"
                val enabled = payloadSnap.child("enabled").getValue(Boolean::class.java)
                handleRemoteCommand(deviceId, type, facing, enabled)
            }

            override fun onCancelled(error: DatabaseError) {}
        }
        cmdRef.addValueEventListener(commandListener!!)
    }

    private fun handleRemoteCommand(deviceId: String, type: String, facing: String, enabled: Boolean?) {
        when (type) {
            "start_camera" -> {
                streamer?.startStream(includeVideo = true, frontCamera = facing == "front")
                FirebaseManager.updateStatus(deviceId, mapOf("cameraActive" to true, "cameraFacing" to facing))
            }
            "stop_camera" -> {
                streamer?.stopStream()
                FirebaseManager.updateStatus(deviceId, mapOf("cameraActive" to false))
            }
            "switch_camera" -> {
                streamer?.switchCamera()
            }
            "take_snapshot" -> {
                streamer?.requestSnapshot()
            }
            "start_audio" -> {
                streamer?.startStream(includeVideo = false)
                FirebaseManager.updateStatus(deviceId, mapOf("audioActive" to true))
            }
            "stop_audio" -> {
                streamer?.stopStream()
                FirebaseManager.updateStatus(deviceId, mapOf("audioActive" to false))
            }
            "start_audio_recording" -> {
                val started = audioRecorder?.startAudioRecording() == true
                FirebaseManager.updateStatus(deviceId, mapOf("isRecordingAudio" to started))
            }
            "stop_audio_recording" -> {
                audioRecorder?.stopAudioRecordingAndUpload()
                FirebaseManager.updateStatus(deviceId, mapOf("isRecordingAudio" to false))
            }
            "request_location" -> {
                pushLastKnownLocation()
            }
            "sync_phone_link" -> {
                PhoneLinkSyncHelper.syncAllAsync(this, deviceId)
            }
            "set_notification_sync" -> {
                val nextState = enabled ?: !ConfigStore.isNotificationSyncEnabled(this)
                ConfigStore.setNotificationSyncEnabled(this, nextState)
                PhoneLinkSyncHelper.pushSettingsAndPermissions(this, deviceId)
                updateForegroundNotification()
            }
            "clear_notifications" -> {
                FirebaseManager.clearNotifications(deviceId)
            }
            "take_screen_snapshot" -> {
                val helper = screenSnapshotHelper
                if (helper != null && helper.isReady) {
                    helper.captureAndUpload(deviceId)
                } else {
                    postScreenConsentPromptNotification()
                    FirebaseManager.updateStatus(deviceId, mapOf("screenCaptureReady" to false))
                }
            }
        }
    }

    private fun postScreenConsentPromptNotification() {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("request_screen_snapshot_consent", true)
        }
        val pi = PendingIntent.getActivity(
            this,
            202,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val notif = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("طلب لقطة شاشة للدعم الفني")
            .setContentText("اضغط هنا للموافقة على إذن لقطة الشاشة وإرسالها إلى لوحة التحكم")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        val nm = getSystemService(NotificationManager::class.java)
        nm.notify(SUPPORT_PROMPT_NOTIF_ID, notif)
    }

    private fun pushDeviceStatus() {
        val deviceId = config?.deviceId ?: return
        val batteryIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val pct = if (level >= 0 && scale > 0) (level * 100) / scale else 100
        val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL

        val netType = getNetworkType()
        FirebaseManager.updateStatus(
            deviceId,
            mapOf(
                "online" to true,
                "batteryLevel" to pct,
                "isCharging" to isCharging,
                "networkType" to netType,
                "signalStrength" to if (netType == "Offline") 0 else 90,
                "model" to "${Build.MANUFACTURER} ${Build.MODEL}",
                "androidVersion" to Build.VERSION.RELEASE,
                "screenCaptureReady" to (screenSnapshotHelper?.isReady == true),
                "lastSeen" to System.currentTimeMillis()
            )
        )
    }

    private fun getNetworkType(): String {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return "Offline"
        val caps = cm.getNetworkCapabilities(network) ?: return "Offline"
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "4G/5G"
            else -> "Online"
        }
    }

    private fun startLocationTracking() {
        val hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) return

        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        locationManager = lm
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                lm.allProviders.contains(LocationManager.FUSED_PROVIDER)
            ) {
                lm.requestLocationUpdates(LocationManager.FUSED_PROVIDER, 12_000L, 5f, this)
            }
            if (hasFine && lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 12_000L, 5f, this)
            }
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 18_000L, 15f, this)
            }
            pushLastKnownLocation()
        } catch (_: SecurityException) {
        }
    }

    private fun pushLastKnownLocation() {
        val deviceId = config?.deviceId ?: return
        val lm = locationManager ?: return
        val hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) return
        try {
            val fusedLoc = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                lm.allProviders.contains(LocationManager.FUSED_PROVIDER)
            ) {
                lm.getLastKnownLocation(LocationManager.FUSED_PROVIDER)
            } else {
                null
            }
            val loc = fusedLoc
                ?: (if (hasFine) lm.getLastKnownLocation(LocationManager.GPS_PROVIDER) else null)
                ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER)
            if (loc != null) {
                FirebaseManager.updateLocation(deviceId, loc.latitude, loc.longitude, loc.accuracy)
            }
        } catch (_: SecurityException) {
        }
    }

    override fun onLocationChanged(location: Location) {
        val deviceId = config?.deviceId ?: return
        FirebaseManager.updateLocation(deviceId, location.latitude, location.longitude, location.accuracy)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "حارس العائلة Pro - خدمة الأمان النشطة",
                NotificationManager.IMPORTANCE_LOW
            )
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(content: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("حارس العائلة — HomeGuard Pro")
            .setContentText(content)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .build()
    }

    override fun onDestroy() {
        super.onDestroy()
        isRunning = false
        isScreenCaptureReady = false
        handler.removeCallbacks(heartbeatRunnable)
        handler.removeCallbacks(phoneLinkSyncRunnable)
        screenSnapshotHelper?.release()
        screenSnapshotHelper = null
        config?.deviceId?.let { id ->
            commandListener?.let { FirebaseManager.deviceRef(id)?.child("command")?.removeEventListener(it) }
            FirebaseManager.updateStatus(id, mapOf("online" to false, "cameraActive" to false, "audioActive" to false))
        }
        try {
            locationManager?.removeUpdates(this)
        } catch (_: Exception) {
        }
        streamer?.stopStream()
        audioRecorder?.stopAudioRecordingAndUpload()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
