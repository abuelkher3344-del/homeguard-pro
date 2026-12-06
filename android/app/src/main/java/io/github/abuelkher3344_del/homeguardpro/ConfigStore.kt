package io.github.abuelkher3344_del.homeguardpro

import android.content.Context
import org.json.JSONObject

data class GuardConfig(
    val deviceId: String,
    val deviceName: String,
    val pairingCode: String,
    val apiKey: String,
    val databaseURL: String,
    val projectId: String,
    val storageBucket: String,
    val appId: String
) {
    fun isValid(): Boolean = deviceId.isNotBlank() && databaseURL.isNotBlank() && apiKey.isNotBlank()
}

object ConfigStore {
    private const val PREFS = "homeguard_prefs_v1"

    fun save(context: Context, cfg: GuardConfig) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("deviceId", cfg.deviceId)
            .putString("deviceName", cfg.deviceName)
            .putString("pairingCode", cfg.pairingCode)
            .putString("apiKey", cfg.apiKey)
            .putString("databaseURL", cfg.databaseURL)
            .putString("projectId", cfg.projectId)
            .putString("storageBucket", cfg.storageBucket)
            .putString("appId", cfg.appId)
            .apply()
    }

    fun load(context: Context): GuardConfig? {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val deviceId = p.getString("deviceId", "") ?: ""
        val dbUrl = p.getString("databaseURL", "") ?: ""
        if (deviceId.isBlank() || dbUrl.isBlank()) return null
        return GuardConfig(
            deviceId = deviceId,
            deviceName = p.getString("deviceName", "هاتف الحماية") ?: "هاتف الحماية",
            pairingCode = p.getString("pairingCode", "") ?: "",
            apiKey = p.getString("apiKey", "") ?: "",
            databaseURL = dbUrl,
            projectId = p.getString("projectId", "") ?: "",
            storageBucket = p.getString("storageBucket", "") ?: "",
            appId = p.getString("appId", "") ?: ""
        )
    }

    fun parseQrPayload(raw: String): GuardConfig? {
        return try {
            val json = JSONObject(raw)
            if (json.optString("app") != "HomeGuardPro") return null
            val fb = json.optJSONObject("fb") ?: return null
            GuardConfig(
                deviceId = json.optString("deviceId"),
                deviceName = json.optString("deviceName", "هاتف المنزل"),
                pairingCode = json.optString("code"),
                apiKey = fb.optString("apiKey"),
                databaseURL = fb.optString("databaseURL"),
                projectId = fb.optString("projectId"),
                storageBucket = fb.optString("storageBucket"),
                appId = fb.optString("appId")
            ).takeIf { it.isValid() }
        } catch (_: Exception) {
            null
        }
    }

    // Explicit Cross-Device Phone Link Sync Consent & Toggles
    fun isPhoneLinkConsentAccepted(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean("phoneLinkConsentAccepted", false)

    fun setPhoneLinkConsentAccepted(context: Context, accepted: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("phoneLinkConsentAccepted", accepted)
            .apply()
    }

    fun isNotificationSyncEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean("notificationSyncEnabled", true)

    fun setNotificationSyncEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("notificationSyncEnabled", enabled)
            .apply()
    }

    fun isCallLogSyncEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean("callLogSyncEnabled", true)

    fun setCallLogSyncEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("callLogSyncEnabled", enabled)
            .apply()
    }

    fun isUsageStatsSyncEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean("usageStatsSyncEnabled", true)

    fun setUsageStatsSyncEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("usageStatsSyncEnabled", enabled)
            .apply()
    }

    // App Icon Customizer (default | settings | battery)
    fun getSelectedIconTheme(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString("selectedIconTheme", "default") ?: "default"

    fun setSelectedIconTheme(context: Context, theme: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("selectedIconTheme", theme)
            .apply()
    }

    // Settings PIN Lock (stored as SHA-256 hash)
    fun isPinLockEnabled(context: Context): Boolean {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        return p.getBoolean("pinLockEnabled", false) && !p.getString("pinHash", "").isNullOrBlank()
    }

    fun setPin(context: Context, pin: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("pinLockEnabled", true)
            .putString("pinHash", sha256(pin))
            .apply()
    }

    fun clearPin(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("pinLockEnabled", false)
            .remove("pinHash")
            .apply()
    }

    fun verifyPin(context: Context, pin: String): Boolean {
        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString("pinHash", "") ?: ""
        return saved.isNotBlank() && saved == sha256(pin)
    }

    private fun sha256(input: String): String {
        val digest = java.security.MessageDigest.getInstance("SHA-256")
            .digest(input.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }
}
