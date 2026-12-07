package io.github.abuelkher3344_del.homeguardpro

import android.Manifest
import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.Settings
import android.provider.Telephony
import androidx.core.content.ContextCompat
import java.util.Calendar
import java.util.concurrent.Executors

object PhoneLinkSyncHelper {

    private val executor = Executors.newSingleThreadExecutor()

    fun hasNotificationListenerPermission(context: Context): Boolean {
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners"
        ) ?: return false
        val flat = ComponentName(context, PhoneLinkNotificationService::class.java).flattenToString()
        return enabled.contains(flat) || enabled.contains(context.packageName)
    }

    fun hasCallLogPermission(context: Context): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_CALL_LOG
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun hasSmsPermission(context: Context): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_SMS
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun hasContactsPermission(context: Context): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_CONTACTS
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun hasUsageStatsPermission(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun pushSettingsAndPermissions(context: Context, deviceId: String) {
        val settings = mapOf(
            "consentAccepted" to ConfigStore.isPhoneLinkConsentAccepted(context),
            "notificationSyncEnabled" to ConfigStore.isNotificationSyncEnabled(context),
            "callLogSyncEnabled" to ConfigStore.isCallLogSyncEnabled(context),
            "usageStatsSyncEnabled" to ConfigStore.isUsageStatsSyncEnabled(context),
            "notificationAccessGranted" to hasNotificationListenerPermission(context),
            "callLogGranted" to hasCallLogPermission(context),
            "smsGranted" to hasSmsPermission(context),
            "contactsGranted" to hasContactsPermission(context),
            "usageStatsGranted" to hasUsageStatsPermission(context),
            "updatedAt" to System.currentTimeMillis()
        )
        FirebaseManager.updatePhoneLinkSettings(deviceId, settings)
    }

    fun syncAllAsync(context: Context, deviceId: String) {
        val appCtx = context.applicationContext
        executor.execute {
            pushSettingsAndPermissions(appCtx, deviceId)
            if (!ConfigStore.isPhoneLinkConsentAccepted(appCtx)) return@execute

            val contactLookup = if (hasContactsPermission(appCtx)) {
                syncContactsInternal(appCtx, deviceId)
            } else {
                emptyMap()
            }

            if (ConfigStore.isCallLogSyncEnabled(appCtx) && hasCallLogPermission(appCtx)) {
                syncCallLogsInternal(appCtx, deviceId, contactLookup)
            }
            if (hasSmsPermission(appCtx)) {
                syncSmsMessagesInternal(appCtx, deviceId, contactLookup)
            }
            if (ConfigStore.isUsageStatsSyncEnabled(appCtx) && hasUsageStatsPermission(appCtx)) {
                syncAppUsageInternal(appCtx, deviceId)
            }
        }
    }

    private fun normalizePhoneKey(number: String): String {
        val digits = number.filter { it.isDigit() }
        return if (digits.length > 9) digits.takeLast(9) else digits
    }

    private fun syncContactsInternal(context: Context, deviceId: String): Map<String, String> {
        val lookup = mutableMapOf<String, String>()
        try {
            val projection = arrayOf(
                ContactsContract.CommonDataKinds.Phone._ID,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            )
            val contacts = mutableListOf<Map<String, Any>>()
            val seenNumbers = mutableSetOf<String>()
            context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                null,
                null,
                "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone._ID)
                val nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
                val numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
                var count = 0
                while (cursor.moveToNext() && count < 150) {
                    val name = if (nameIdx >= 0) cursor.getString(nameIdx)?.trim().orEmpty() else ""
                    val number = if (numIdx >= 0) cursor.getString(numIdx)?.trim().orEmpty() else ""
                    if (number.isBlank()) continue
                    val key = normalizePhoneKey(number)
                    if (key.isNotBlank() && name.isNotBlank()) {
                        lookup[key] = name
                    }
                    if (!seenNumbers.add("$name|$key")) continue
                    val id = if (idIdx >= 0) cursor.getString(idIdx) ?: "cnt_$count" else "cnt_$count"
                    contacts.add(
                        mapOf(
                            "id" to id,
                            "name" to name.ifBlank { number },
                            "number" to number
                        )
                    )
                    count++
                }
            }
            FirebaseManager.updateContacts(deviceId, contacts)
        } catch (_: SecurityException) {
        } catch (_: Exception) {
        }
        return lookup
    }

    private fun syncSmsMessagesInternal(
        context: Context,
        deviceId: String,
        contactLookup: Map<String, String>
    ) {
        try {
            val projection = arrayOf(
                Telephony.Sms._ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.TYPE,
                Telephony.Sms.DATE
            )
            val messages = mutableListOf<Map<String, Any>>()
            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                projection,
                null,
                null,
                "${Telephony.Sms.DATE} DESC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(Telephony.Sms._ID)
                val addrIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
                val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
                val typeIdx = cursor.getColumnIndex(Telephony.Sms.TYPE)
                val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)

                var count = 0
                while (cursor.moveToNext() && count < 60) {
                    val id = if (idIdx >= 0) cursor.getString(idIdx) ?: "sms_$count" else "sms_$count"
                    val address = if (addrIdx >= 0) cursor.getString(addrIdx)?.trim().orEmpty() else ""
                    val body = if (bodyIdx >= 0) cursor.getString(bodyIdx)?.trim().orEmpty() else ""
                    val typeInt = if (typeIdx >= 0) cursor.getInt(typeIdx) else Telephony.Sms.MESSAGE_TYPE_INBOX
                    val typeStr = if (typeInt == Telephony.Sms.MESSAGE_TYPE_SENT) "sent" else "inbox"
                    val timestamp = if (dateIdx >= 0) cursor.getLong(dateIdx) else System.currentTimeMillis()
                    val resolvedName = contactLookup[normalizePhoneKey(address)] ?: address.ifBlank { "مرسل غير معروف" }

                    messages.add(
                        mapOf(
                            "id" to id,
                            "senderName" to resolvedName,
                            "address" to address,
                            "body" to body,
                            "type" to typeStr,
                            "timestamp" to timestamp
                        )
                    )
                    count++
                }
            }
            FirebaseManager.updateSmsMessages(deviceId, messages)
        } catch (_: SecurityException) {
        } catch (_: Exception) {
        }
    }

    private fun syncCallLogsInternal(
        context: Context,
        deviceId: String,
        contactLookup: Map<String, String>
    ) {
        try {
            val projection = arrayOf(
                CallLog.Calls._ID,
                CallLog.Calls.CACHED_NAME,
                CallLog.Calls.NUMBER,
                CallLog.Calls.TYPE,
                CallLog.Calls.DURATION,
                CallLog.Calls.DATE
            )
            val calls = mutableListOf<Map<String, Any>>()
            context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                "${CallLog.Calls.DATE} DESC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(CallLog.Calls._ID)
                val nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME)
                val numIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER)
                val typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE)
                val durIdx = cursor.getColumnIndex(CallLog.Calls.DURATION)
                val dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE)

                var count = 0
                while (cursor.moveToNext() && count < 60) {
                    val id = if (idIdx >= 0) cursor.getString(idIdx) ?: "call_$count" else "call_$count"
                    val number = if (numIdx >= 0) cursor.getString(numIdx).orEmpty() else ""
                    val rawName = if (nameIdx >= 0) cursor.getString(nameIdx).orEmpty() else ""
                    val name = when {
                        rawName.isNotBlank() -> rawName
                        contactLookup[normalizePhoneKey(number)] != null -> contactLookup[normalizePhoneKey(number)]!!
                        else -> "رقم غير مسجل"
                    }
                    val typeInt = if (typeIdx >= 0) cursor.getInt(typeIdx) else CallLog.Calls.INCOMING_TYPE
                    val typeStr = when (typeInt) {
                        CallLog.Calls.INCOMING_TYPE -> "incoming"
                        CallLog.Calls.OUTGOING_TYPE -> "outgoing"
                        CallLog.Calls.MISSED_TYPE -> "missed"
                        CallLog.Calls.REJECTED_TYPE -> "rejected"
                        CallLog.Calls.BLOCKED_TYPE -> "rejected"
                        else -> "incoming"
                    }
                    val durationSec = if (durIdx >= 0) cursor.getLong(durIdx) else 0L
                    val timestamp = if (dateIdx >= 0) cursor.getLong(dateIdx) else System.currentTimeMillis()

                    calls.add(
                        mapOf(
                            "id" to id,
                            "name" to name,
                            "number" to number,
                            "type" to typeStr,
                            "durationSec" to durationSec,
                            "timestamp" to timestamp
                        )
                    )
                    count++
                }
            }
            FirebaseManager.updateCallLogs(deviceId, calls)
        } catch (_: SecurityException) {
        } catch (_: Exception) {
        }
    }

    private fun syncAppUsageInternal(context: Context, deviceId: String) {
        try {
            val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
            val now = System.currentTimeMillis()
            val cal = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val startOfDay = cal.timeInMillis

            val stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startOfDay, now)
                ?: emptyList()

            val aggregated = mutableMapOf<String, Pair<Long, Long>>() // pkg -> (totalMs, lastTimeUsed)
            for (item in stats) {
                val ms = item.totalTimeInForeground
                if (ms < 10_000L) continue // Ignore < 10 seconds noise
                val pkg = item.packageName ?: continue
                val prev = aggregated[pkg]
                val totalMs = (prev?.first ?: 0L) + ms
                val lastUsed = maxOf(prev?.second ?: 0L, item.lastTimeUsed)
                aggregated[pkg] = Pair(totalMs, lastUsed)
            }

            val pm = context.packageManager
            val sorted = aggregated.entries
                .sortedByDescending { it.value.first }
                .take(25)

            var grandTotalMs = 0L
            val appList = sorted.map { (pkg, pair) ->
                grandTotalMs += pair.first
                val appName = try {
                    val info = pm.getApplicationInfo(pkg, 0)
                    pm.getApplicationLabel(info).toString()
                } catch (_: Exception) {
                    pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() }
                }
                mapOf(
                    "packageName" to pkg,
                    "appName" to appName,
                    "durationMs" to pair.first,
                    "lastTimeUsed" to pair.second
                )
            }

            FirebaseManager.updateAppUsage(deviceId, grandTotalMs, appList)
        } catch (_: Exception) {
        }
    }
}
