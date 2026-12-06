package io.github.abuelkher3344_del.homeguardpro

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import io.github.abuelkher3344_del.homeguardpro.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding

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

        binding.btnGrantPermissions.setOnClickListener {
            requestAllPermissions()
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
            val dbUrl = binding.etDatabaseUrl.text.toString().trim()
            if (code.length != 6 || !dbUrl.startsWith("https://")) {
                Toast.makeText(this, "أدخل رمزاً من 6 أرقام ورابط Firebase Database صحيح", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            val cfg = GuardConfig(
                deviceId = "hg_manual_$code",
                deviceName = "هاتف الأندرويد ($code)",
                pairingCode = code,
                apiKey = "manual-mode",
                databaseURL = dbUrl,
                projectId = "homeguard-pro",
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
                    Toast.makeText(this, "يرجى مسح كود QR من لوحة التحكم أولاً", Toast.LENGTH_SHORT).show()
                    return@setOnClickListener
                }
                startGuardService()
            }
            binding.root.postDelayed({ refreshUI() }, 300)
        }

        setupPhoneLinkControls()
        refreshUI()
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
        refreshUI()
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
            Manifest.permission.ACCESS_COARSE_LOCATION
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

        binding.tvPermissionsStatus.text = buildString {
            append(if (camOk) "✅ الكاميرا: مفعّلة\n" else "⬜ الكاميرا: بانتظار الموافقة\n")
            append(if (micOk) "✅ المايكروفون: مفعّل\n" else "⬜ المايكروفون: بانتظار الموافقة\n")
            append(if (locOk) "✅ الموقع GPS: مفعّل" else "⬜ الموقع GPS: بانتظار الموافقة")
        }

        val allGranted = camOk && micOk && locOk
        binding.btnGrantPermissions.text =
            if (allGranted) "تم منح جميع الأذونات النظامية ✓" else "منح الأذونات المطلوبة الآن"

        val cfg = ConfigStore.load(this)
        if (cfg != null) {
            binding.tvPairingInfo.text = "✅ مرتبط بلوحة التحكم: ${cfg.deviceName} (الرمز: ${cfg.pairingCode})"
        } else {
            binding.tvPairingInfo.text = "غير مرتبط بعد — امسح كود QR من لوحة تحكم الويب للربط خلال ثانية واحدة."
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
            append(if (usagePermOk) "✅ إذن وقت الشاشة (UsageStats): مفعّل" else "⬜ إذن وقت الشاشة (UsageStats): بانتظار التفعيل")
        }
    }
}
