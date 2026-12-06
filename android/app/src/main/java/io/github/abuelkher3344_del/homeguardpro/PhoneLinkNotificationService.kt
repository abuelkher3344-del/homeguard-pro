package io.github.abuelkher3344_del.homeguardpro

import android.app.Notification
import android.content.pm.PackageManager
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class PhoneLinkNotificationService : NotificationListenerService() {

    private var lastSignature: String = ""
    private var lastTimestamp: Long = 0L

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return

        // Require explicit user consent and active notification mirroring toggle
        if (!ConfigStore.isPhoneLinkConsentAccepted(this)) return
        if (!ConfigStore.isNotificationSyncEnabled(this)) return

        val pkg = sbn.packageName ?: return
        // Skip our own persistent foreground notification to avoid echo loops
        if (pkg == packageName) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
        val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val text = if (bigText.isNotEmpty()) bigText else shortText

        if (title.isEmpty() && text.isEmpty()) return

        // Avoid rapid duplicate notifications within 1.5 seconds
        val now = System.currentTimeMillis()
        val sig = "$pkg|$title|$text"
        if (sig == lastSignature && (now - lastTimestamp) < 1500L) return
        lastSignature = sig
        lastTimestamp = now

        val cfg = ConfigStore.load(this) ?: return
        if (!cfg.isValid()) return
        if (!FirebaseManager.ensureInitialized(this, cfg)) return

        val appName = resolveAppName(pkg)
        val item = mapOf(
            "packageName" to pkg,
            "appName" to appName,
            "title" to title,
            "text" to text,
            "timestamp" to if (sbn.postTime > 0L) sbn.postTime else now,
            "category" to (sbn.notification.category ?: "general"),
            "isOngoing" to sbn.isOngoing
        )
        FirebaseManager.pushNotificationItem(cfg.deviceId, item)
    }

    private fun resolveAppName(pkg: String): String {
        return try {
            val pm = packageManager
            val appInfo = pm.getApplicationInfo(pkg, 0)
            pm.getApplicationLabel(appInfo).toString()
        } catch (_: PackageManager.NameNotFoundException) {
            pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() }
        } catch (_: Exception) {
            pkg
        }
    }
}
