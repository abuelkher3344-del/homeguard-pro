package io.github.abuelkher3344_del.homeguardpro

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.View
import android.widget.EditText
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import io.github.abuelkher3344_del.homeguardpro.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private var isPinUnlockedThisSession: Boolean = false
    private var captureAfterConsent: Boolean = false

    private val screenCaptureLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK && result.data != null) {
            val cfg = ConfigStore.load(this)
            if (cfg == null) {
                Toast.makeText(this, "يرجى ربط الجهاز بلوحة التحكم أولاً", Toast.LENGTH_SHORT).show()
                return@registerForActivityResult
            }
            val serviceIntent = Intent(this, GuardForegroundService::class.java).apply {
                action = GuardForegroundService.ACTION_ATTACH_MEDIA_PROJECTION
                putExtra(GuardForegroundService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(GuardForegroundService.EXTRA_RESULT_DATA, result.data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent)
            } else {
                startService(serviceIntent)
            }
            Toast.makeText(this, "تم تفعيل إذن لقطة الشاشة للدعم الفني ✓", Toast.LENGTH_LONG).show()
            if (captureAfterConsent) {
                captureAfterConsent = false
                binding.root.postDelayed({
                    val snapIntent = Intent(this, GuardForegroundService::class.java).apply {
                        action = GuardForegroundService.ACTION_CAPTURE_SCREEN_NOW
                    }
                    startService(snapIntent)
                    Toast.makeText(this, "جاري التقاط ورفع لقطة الشاشة...", Toast.LENGTH_SHORT).show()
                }, 900)
            }
            binding.root.postDelayed({ refreshUI() }, 500)
        } else {
            captureAfterConsent = false
            Toast.makeText(this, "تم إلغاء إذن لقطة الشاشة", Toast.LENGTH_SHORT).show()
        }
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        refreshUI()
    }

    private val qrLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK) {
            val payload = result.data?.getStringExtra("qr_payload") ?: return@registerForActivityResult
            val parsed = ConfigStore.parseQrPayload(payload)
            if (parsed != null) {
                ConfigStore.save(this, parsed)
                binding.etPairingCode.setText(parsed.pairingCode)
                binding.etDatabaseUrl.setText(parsed.databaseURL)
                Toast.makeText(this, "تم ربط الجهاز (${parsed.deviceName}) بنجاح ✓", Toast.LENGTH_LONG).show()
                startGuardService()
                refreshUI()
            } else {
                Toast.makeText(
                    this,
                    "كود QR لا يحتوي على إعدادات Firebase بعد — اربط Firebase في لوحة التحكم أولاً",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        // Pre-populate database URL (default permanent URL on fresh installs, editable anytime)
        val initialCfg = ConfigStore.load(this)
        binding.etDatabaseUrl.setText(ConfigStore.getEffectiveDatabaseUrl(this))
        if (initialCfg != null && initialCfg.pairingCode.isNotBlank()) {
            binding.etPairingCode.setText(initialCfg.pairingCode)
        }

        binding.btnGrantPermissions.setOnClickListener {
            requestAllPermissions()
        }

        binding.btnCard1NotificationAccess.setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            } catch (_: Exception) {
                Toast.makeText(this, "افتح إعدادات النظام > الوصول إلى الإشعارات > حارس العائلة", Toast.LENGTH_LONG).show()
            }
        }

        binding.btnScanQr.setOnClickListener {
            if (!hasPermission(Manifest.permission.CAMERA)) {
                Toast.makeText(this, "يرجى منح إذن الكاميرا أولاً لمسح كود QR", Toast.LENGTH_SHORT).show()
                requestAllPermissions()
                return@setOnClickListener
            }
            qrLauncher.launch(Intent(this, QrScannerActivity::class.java))
        }

        binding.btnManualPair.setOnClickListener {
            val code = binding.etPairingCode.text.toString().trim()
            val rawDbUrl = binding.etDatabaseUrl.text.toString().trim()
            val dbUrl = ConfigStore.normalizeDatabaseUrl(rawDbUrl)
            if (rawDbUrl.isBlank()) {
                binding.etDatabaseUrl.setText(dbUrl)
            }
            if (code.length != 6 || !code.all { it.isDigit() } || !ConfigStore.isValidDatabaseUrl(dbUrl)) {
                Toast.makeText(this, "أدخل رمزاً من 6 أرقام ورابط Firebase Database صحيح (يبدأ بـ https://)", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            binding.etDatabaseUrl.setText(dbUrl)
            val cfg = GuardConfig(
                deviceId = "hg_manual_$code",
                deviceName = "هاتف الأندرويد ($code)",
                pairingCode = code,
                apiKey = "manual-mode",
                databaseURL = dbUrl,
                projectId = ConfigStore.deriveProjectId(dbUrl),
                storageBucket = "",
                appId = "1:000000000000:android:homeguard"
            )
            ConfigStore.save(this, cfg)
            Toast.makeText(this, "تم حفظ الربط اليدوي بنجاح ✓", Toast.LENGTH_SHORT).show()
            startGuardService()
            refreshUI()
        }

        binding.btnToggleGuard.setOnClickListener {
            if (GuardForegroundService.isRunning) {
                stopService(Intent(this, GuardForegroundService::class.java))
                Toast.makeText(this, "تم إيقاف خدمة حارس العائلة", Toast.LENGTH_SHORT).show()
            } else {
                val cfg = ConfigStore.load(this)
                if (cfg == null) {
                    Toast.makeText(this, "يرجى ربط الجهاز أولاً بمسح كود QR أو بإدخال رمز الربط (6 أرقام)", Toast.LENGTH_SHORT).show()
                    return@setOnClickListener
                }
                startGuardService()
            }
            binding.root.postDelayed({ refreshUI() }, 300)
        }

        setupPhoneLinkControls()
        setupScreenSnapshotControls()
        setupIconCustomizerAndPinControls()
        updatePinOverlayVisibility()
        refreshUI()

        if (intent?.getBooleanExtra("request_screen_snapshot_consent", false) == true) {
            captureAfterConsent = true
            requestScreenCaptureConsent()
        }
    }

    private fun setupScreenSnapshotControls() {
        binding.btnGrantScreenSnapshot.setOnClickListener {
            captureAfterConsent = false
            requestScreenCaptureConsent()
        }

        binding.btnTestScreenSnapshot.setOnClickListener {
            val cfg = ConfigStore.load(this)
            if (cfg == null) {
                Toast.makeText(this, "يرجى ربط الجهاز بلوحة التحكم أولاً", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            if (!GuardForegroundService.isScreenCaptureReady) {
                captureAfterConsent = true
                requestScreenCaptureConsent()
                return@setOnClickListener
            }
            val snapIntent = Intent(this, GuardForegroundService::class.java).apply {
                action = GuardForegroundService.ACTION_CAPTURE_SCREEN_NOW
            }
            startService(snapIntent)
            Toast.makeText(this, "جاري التقاط ورفع لقطة الشاشة إلى المعرض ✓", Toast.LENGTH_SHORT).show()
        }
    }

    private fun requestScreenCaptureConsent() {
        val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        screenCaptureLauncher.launch(mpm.createScreenCaptureIntent())
    }

    private fun setupIconCustomizerAndPinControls() {
        binding.btnThemeDefault.setOnClickListener { applyAppIconTheme("default") }
        binding.btnThemeSettings.setOnClickListener { applyAppIconTheme("settings") }
        binding.btnThemeBattery.setOnClickListener { applyAppIconTheme("battery") }

        binding.btnSetupPin.setOnClickListener { showSetPinDialog() }
        binding.btnDisablePin.setOnClickListener {
            if (!ConfigStore.isPinLockEnabled(this)) {
                Toast.makeText(this, "القفل بالرقم السري غير مفعّل أصلاً", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            ConfigStore.clearPin(this)
            isPinUnlockedThisSession = true
            Toast.makeText(this, "تم إلغاء قفل الإعدادات بالرقم السري", Toast.LENGTH_SHORT).show()
            refreshUI()
        }

        binding.btnUnlockPin.setOnClickListener {
            val entered = binding.etUnlockPin.text.toString().trim()
            if (ConfigStore.verifyPin(this, entered)) {
                isPinUnlockedThisSession = true
                binding.etUnlockPin.setText("")
                updatePinOverlayVisibility()
                Toast.makeText(this, "تم فتح الإعدادات ✓", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(this, "الرقم السري غير صحيح، حاول مرة أخرى", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun applyAppIconTheme(theme: String) {
        val pkg = packageName
        val aliases = mapOf(
            "default" to "$pkg.MainActivityDefault",
            "settings" to "$pkg.MainActivitySettingsTheme",
            "battery" to "$pkg.MainActivityBatteryTheme"
        )
        val pm = packageManager
        aliases.forEach { (key, className) ->
            val state = if (key == theme) {
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            } else {
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            }
            pm.setComponentEnabledSetting(
                ComponentName(this, className),
                state,
                PackageManager.DONT_KILL_APP
            )
        }
        ConfigStore.setSelectedIconTheme(this, theme)
        val label = when (theme) {
            "settings" -> "إعدادات الجهاز"
            "battery" -> "مراقب البطارية"
            else -> "حارس العائلة"
        }
        Toast.makeText(
            this,
            "تم تغيير أيقونة واسم التطبيق إلى «$label» ✓ (قد يستغرق اللانشر بضع ثوانٍ للتحديث)",
            Toast.LENGTH_LONG
        ).show()
        refreshUI()
    }

    private fun showSetPinDialog() {
        val input = EditText(this).apply {
            hint = "أدخل رقماً سرياً (4 إلى 6 أرقام)"
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
            setPadding(48, 32, 48, 32)
        }
        AlertDialog.Builder(this)
            .setTitle("تعيين الرقم السري لقفل الإعدادات")
            .setMessage("سيُطلب هذا الرقم السري عند فتح صفحة إعدادات HomeGuard Pro.")
            .setView(input)
            .setPositiveButton("حفظ الرقم السري") { _, _ ->
                val pin = input.text.toString().trim()
                if (pin.length < 4 || pin.length > 6) {
                    Toast.makeText(this, "يرجى إدخال رقم سري مكون من 4 إلى 6 أرقام", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                ConfigStore.setPin(this, pin)
                isPinUnlockedThisSession = true
                Toast.makeText(this, "تم تفعيل قفل الإعدادات بالرقم السري ✓", Toast.LENGTH_SHORT).show()
                refreshUI()
            }
            .setNegativeButton("إلغاء", null)
            .show()
    }

    private fun updatePinOverlayVisibility() {
        val shouldLock = ConfigStore.isPinLockEnabled(this) && !isPinUnlockedThisSession
        binding.layoutPinLockOverlay.visibility = if (shouldLock) View.VISIBLE else View.GONE
    }

    private fun setupPhoneLinkControls() {
        binding.switchPhoneLinkConsent.setOnClickListener {
            val wantsEnable = binding.switchPhoneLinkConsent.isChecked
            if (wantsEnable) {
                AlertDialog.Builder(this)
                    .setTitle("موافقة مزامنة الهاتف مع الكمبيوتر")
                    .setMessage(
                        "عند التفعيل، سيقوم تطبيق HomeGuard Pro بمزامنة الإشعارات الواردة، وسجل المكالمات الأخيرة، وإحصائيات استخدام التطبيقات اليومية إلى لوحة التحكم الخاصة بك على الكمبيوتر أو التابلت، مع إشعار دائم ظاهر على الهاتف طوال وقت التفعيل. يمكنك إيقاف المزامنة في أي لحظة."
                    )
                    .setPositiveButton("أوافق وأفعّل المزامنة") { _, _ ->
                        ConfigStore.setPhoneLinkConsentAccepted(this, true)
                        triggerImmediatePhoneLinkSync()
                        refreshUI()
                    }
                    .setNegativeButton("إلغاء") { _, _ ->
                        ConfigStore.setPhoneLinkConsentAccepted(this, false)
                        binding.switchPhoneLinkConsent.isChecked = false
                        refreshUI()
                    }
                    .setOnCancelListener {
                        binding.switchPhoneLinkConsent.isChecked = ConfigStore.isPhoneLinkConsentAccepted(this)
                    }
                    .show()
            } else {
                ConfigStore.setPhoneLinkConsentAccepted(this, false)
                triggerImmediatePhoneLinkSync()
                Toast.makeText(this, "تم إيقاف مزامنة الهاتف مع الكمبيوتر", Toast.LENGTH_SHORT).show()
                refreshUI()
            }
        }

        binding.switchNotificationMirror.setOnClickListener {
            val enabled = binding.switchNotificationMirror.isChecked
            ConfigStore.setNotificationSyncEnabled(this, enabled)
            triggerImmediatePhoneLinkSync()
            Toast.makeText(
                this,
                if (enabled) "تم تفعيل مزامنة الإشعارات الفورية ✓" else "تم إيقاف مزامنة الإشعارات مؤقتاً",
                Toast.LENGTH_SHORT
            ).show()
            refreshUI()
        }

        binding.btnNotificationAccess.setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            } catch (_: Exception) {
                Toast.makeText(this, "افتح إعدادات النظام > الوصول إلى الإشعارات > حارس العائلة", Toast.LENGTH_LONG).show()
            }
        }

        binding.btnCallLogAccess.setOnClickListener {
            permissionLauncher.launch(arrayOf(Manifest.permission.READ_CALL_LOG))
        }

        binding.btnUsageStatsAccess.setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
            } catch (_: Exception) {
                Toast.makeText(this, "افتح إعدادات النظام > الوصول إلى بيانات الاستخدام > حارس العائلة", Toast.LENGTH_LONG).show()
            }
        }

        binding.btnSyncPhoneLinkNow.setOnClickListener {
            val cfg = ConfigStore.load(this)
            if (cfg == null) {
                Toast.makeText(this, "يرجى ربط الجهاز بلوحة التحكم أولاً", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            if (!ConfigStore.isPhoneLinkConsentAccepted(this)) {
                Toast.makeText(this, "يرجى تفعيل الموافقة الصريحة على المزامنة أولاً", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            triggerImmediatePhoneLinkSync()
            Toast.makeText(this, "تمت مزامنة المكالمات ووقت الشاشة مع لوحة التحكم ✓", Toast.LENGTH_SHORT).show()
        }
    }

    private fun triggerImmediatePhoneLinkSync() {
        val cfg = ConfigStore.load(this) ?: return
        if (FirebaseManager.ensureInitialized(this, cfg)) {
            PhoneLinkSyncHelper.syncAllAsync(this, cfg.deviceId)
        }
    }

    override fun onResume() {
        super.onResume()
        updatePinOverlayVisibility()
        refreshUI()
    }

    override fun onStop() {
        super.onStop()
        if (ConfigStore.isPinLockEnabled(this)) {
            isPinUnlockedThisSession = false
        }
    }

    private fun startGuardService() {
        val intent = Intent(this, GuardForegroundService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(intent)
        } else {
            startService(intent)
        }
    }

    private fun requiredPermissions(): Array<String> {
        val list = mutableListOf(
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.READ_CALL_LOG,
            Manifest.permission.READ_SMS,
            Manifest.permission.READ_CONTACTS
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            list.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        return list.toTypedArray()
    }

    private fun requestAllPermissions() {
        permissionLauncher.launch(requiredPermissions())
    }

    private fun hasPermission(perm: String): Boolean =
        ContextCompat.checkSelfPermission(this, perm) == PackageManager.PERMISSION_GRANTED

    private fun refreshUI() {
        val camOk = hasPermission(Manifest.permission.CAMERA)
        val micOk = hasPermission(Manifest.permission.RECORD_AUDIO)
        val locOk = hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)
        val callOk = PhoneLinkSyncHelper.hasCallLogPermission(this)
        val smsOk = PhoneLinkSyncHelper.hasSmsPermission(this)
        val contactsOk = PhoneLinkSyncHelper.hasContactsPermission(this)
        val notifAccessOk = PhoneLinkSyncHelper.hasNotificationListenerPermission(this)

        binding.tvPermissionsStatus.text = buildString {
            append(if (camOk) "✅ الكاميرا: مفعّلة\n" else "⬜ الكاميرا: بانتظار الموافقة\n")
            append(if (micOk) "✅ المايكروفون: مفعّل\n" else "⬜ المايكروفون: بانتظار الموافقة\n")
            append(if (locOk) "✅ الموقع الدقيق (High Accuracy GPS): مفعّل\n" else "⬜ الموقع الدقيق (High Accuracy GPS): بانتظار الموافقة\n")
            append(if (notifAccessOk) "✅ الوصول إلى الإشعارات (WhatsApp والتطبيقات): مفعّل\n" else "⬜ الوصول إلى الإشعارات (WhatsApp والتطبيقات): بانتظار التفعيل\n")
            append(if (callOk) "✅ سجل المكالمات (READ_CALL_LOG): مفعّل\n" else "⬜ سجل المكالمات (READ_CALL_LOG): بانتظار الموافقة\n")
            append(if (smsOk) "✅ الرسائل النصية (READ_SMS): مفعّل\n" else "⬜ الرسائل النصية (READ_SMS): بانتظار الموافقة\n")
            append(if (contactsOk) "✅ جهات الاتصال (READ_CONTACTS): مفعّل" else "⬜ جهات الاتصال (READ_CONTACTS): بانتظار الموافقة")
        }

        val allRuntimeGranted = camOk && micOk && locOk && callOk && smsOk && contactsOk
        binding.btnGrantPermissions.text =
            if (allRuntimeGranted) "تم منح جميع الأذونات النظامية ✓" else "منح الأذونات النظامية المطلوبة الآن"
        binding.btnCard1NotificationAccess.text =
            if (notifAccessOk) "تم تفعيل إذن الوصول إلى الإشعارات ✓" else "تفعيل إذن الوصول إلى الإشعارات (WhatsApp والتطبيقات)"

        val cfg = ConfigStore.load(this)
        if (!binding.etDatabaseUrl.hasFocus() && binding.etDatabaseUrl.text.isNullOrBlank()) {
            binding.etDatabaseUrl.setText(ConfigStore.getEffectiveDatabaseUrl(this))
        }
        if (cfg != null) {
            binding.tvPairingInfo.text =
                "✅ مرتبط بلوحة التحكم: ${cfg.deviceName} (الرمز: ${cfg.pairingCode})\n🔗 قاعدة البيانات: ${cfg.databaseURL}"
        } else {
            binding.tvPairingInfo.text =
                "رابط Firebase مُعد ومفعّل تلقائياً — امسح كود QR من لوحة التحكم أو أدخل رمز الربط (6 أرقام) مباشرة."
        }

        if (GuardForegroundService.isRunning) {
            binding.tvGuardStatus.text = "🟢 الحماية نشطة الآن — البث المباشر وتتبع GPS جاهزان للتحكم عن بُعد"
            binding.btnToggleGuard.text = "إيقاف وضع الحارس مؤقتاً"
        } else {
            binding.tvGuardStatus.text = "⚪ متوقف حالياً — اضغط للبدء بعد الربط ومنح الأذونات"
            binding.btnToggleGuard.text = "تشغيل وضع كاميرا الأمان والتتبع"
        }

        // Cross-Device Phone Link Sync Status
        val consentOk = ConfigStore.isPhoneLinkConsentAccepted(this)
        val notifSyncOn = ConfigStore.isNotificationSyncEnabled(this)
        val notifPermOk = PhoneLinkSyncHelper.hasNotificationListenerPermission(this)
        val callPermOk = PhoneLinkSyncHelper.hasCallLogPermission(this)
        val usagePermOk = PhoneLinkSyncHelper.hasUsageStatsPermission(this)

        binding.switchPhoneLinkConsent.isChecked = consentOk
        binding.switchNotificationMirror.isChecked = notifSyncOn
        binding.switchNotificationMirror.isEnabled = consentOk

        binding.tvPhoneLinkStatus.text = buildString {
            append(if (consentOk) "✅ موافقة المزامنة الصريحة: مفعّلة\n" else "⬜ موافقة المزامنة الصريحة: غير مفعّلة\n")
            append(if (notifPermOk) "✅ إذن قراءة الإشعارات: مفعّل\n" else "⬜ إذن قراءة الإشعارات: بانتظار التفعيل\n")
            append(if (callPermOk) "✅ إذن سجل المكالمات: مفعّل\n" else "⬜ إذن سجل المكالمات: بانتظار الموافقة\n")
            append(if (smsOk) "✅ إذن الرسائل النصية (SMS): مفعّل\n" else "⬜ إذن الرسائل النصية (SMS): بانتظار الموافقة\n")
            append(if (contactsOk) "✅ إذن جهات الاتصال: مفعّل\n" else "⬜ إذن جهات الاتصال: بانتظار الموافقة\n")
            append(if (usagePermOk) "✅ إذن وقت الشاشة (UsageStats): مفعّل" else "⬜ إذن وقت الشاشة (UsageStats): بانتظار التفعيل")
        }

        // Screen Snapshot Status
        binding.tvScreenSnapshotStatus.text = if (GuardForegroundService.isScreenCaptureReady) {
            "🟢 إذن لقطة الشاشة للدعم الفني: مفعّل وجاهز للطلب عن بُعد"
        } else {
            "⬜ إذن لقطة الشاشة: بانتظار موافقتك عبر MediaProjection"
        }

        // App Icon Customizer & PIN Lock Status
        val activeTheme = ConfigStore.getSelectedIconTheme(this)
        val themeLabel = when (activeTheme) {
            "settings" -> "أيقونة الإعدادات البسيطة (إعدادات الجهاز)"
            "battery" -> "أيقونة البطارية (مراقب البطارية)"
            else -> "الافتراضي (حارس العائلة)"
        }
        binding.tvIconThemeStatus.text = "الأيقونة النشطة حالياً: $themeLabel"

        val pinOn = ConfigStore.isPinLockEnabled(this)
        binding.tvPinLockStatus.text = if (pinOn) {
            "🔒 قفل الإعدادات برقم سري (PIN): مفعّل"
        } else {
            "🔓 قفل الإعدادات برقم سري (PIN): غير مفعّل"
        }
        binding.btnDisablePin.isEnabled = pinOn
    }
}
