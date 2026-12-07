package io.github.abuelkher3344_del.homeguardpro

import android.content.Context
import android.net.Uri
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
    fun isValid(): Boolean =
        deviceId.isNotBlank() &&
            ConfigStore.isValidDatabaseUrl(databaseURL) &&
            apiKey.isNotBlank()
}

object ConfigStore {
    private const val PREFS = "homeguard_prefs_v1"
    const val DEFAULT_DATABASE_URL = "https://homeguard-pro-family-default-rtdb.firebaseio.com"
    const val DEFAULT_PROJECT_ID = "homeguard-pro-family"

    fun normalizeDatabaseUrl(raw: String?): String {
        val cleaned = raw?.trim()?.trimEnd('/') ?: ""
        return cleaned.ifBlank { DEFAULT_DATABASE_URL }
    }

    fun isValidDatabaseUrl(url: String): Boolean {
        val cleaned = url.trim()
        if (!cleaned.startsWith("https://")) return false
        val host = Uri.parse(cleaned).host
        return !host.isNullOrBlank() && host.contains('.')
    }

    fun deriveProjectId(databaseUrl: String): String {
        val host = Uri.parse(normalizeDatabaseUrl(databaseUrl)).host ?: return DEFAULT_PROJECT_ID
        val firstSegment = host.substringBefore('.')
        val stripped = firstSegment.removeSuffix("-default-rtdb")
        return stripped.ifBlank { DEFAULT_PROJECT_ID }
    }

    fun getEffectiveDatabaseUrl(context: Context): String {
        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString("databaseURL", "") ?: ""
        return normalizeDatabaseUrl(saved)
    }

    fun save(context: Context, cfg: GuardConfig) {
        val normalizedUrl = normalizeDatabaseUrl(cfg.databaseURL)
        val effectiveProjectId = cfg.projectId.trim().ifBlank { deriveProjectId(normalizedUrl) }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("deviceId", cfg.deviceId.trim())
            .putString("deviceName", cfg.deviceName.trim().ifBlank { "هاتف الحماية" })
            .putString("pairingCode", cfg.pairingCode.trim())
            .putString("apiKey", cfg.apiKey.trim())
            .putString("databaseURL", normalizedUrl)
            .putString("projectId", effectiveProjectId)
            .putString("storageBucket", cfg.storageBucket.trim())
            .putString("appId", cfg.appId.trim())
            .apply()
    }

    fun load(context: Context): GuardConfig? {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val deviceId = p.getString("deviceId", "")?.trim() ?: ""
        if (deviceId.isBlank()) return null
        val dbUrl = normalizeDatabaseUrl(p.getString("databaseURL", ""))
        val projectId = (p.getString("projectId", "") ?: "").trim().ifBlank { deriveProjectId(dbUrl) }
        return GuardConfig(
            deviceId = deviceId,
            deviceName = p.getString("deviceName", "هاتف الحماية") ?: "هاتف الحماية",
            pairingCode = p.getString("pairingCode", "") ?: "",
            apiKey = p.getString("apiKey", "") ?: "",
            databaseURL = dbUrl,
            projectId = projectId,
            storageBucket = p.getString("storageBucket", "") ?: "",
            appId = p.getString("appId", "") ?: ""
        )
    }

    fun parseQrPayload(raw: String): GuardConfig? {
        return try {
            val json = JSONObject(raw)
            if (json.optString("app") != "HomeGuardPro") return null
            val fb = json.optJSONObject("fb") ?: return null
            val dbUrl = normalizeDatabaseUrl(fb.optString("databaseURL"))
            val projectId = fb.optString("projectId").trim().ifBlank { deriveProjectId(dbUrl) }
            GuardConfig(
                deviceId = json.optString("deviceId").trim(),
                deviceName = json.optString("deviceName", "هاتف المنزل").ifBlank { "هاتف المنزل" },
                pairingCode = json.optString("code").trim(),
                apiKey = fb.optString("apiKey").trim(),
                databaseURL = dbUrl,
                projectId = projectId,
                storageBucket = fb.optString("storageBucket").trim(),
                appId = fb.optString("appId").trim()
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
