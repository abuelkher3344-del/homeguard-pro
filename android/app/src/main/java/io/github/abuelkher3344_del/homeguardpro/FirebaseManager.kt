package io.github.abuelkher3344_del.homeguardpro

import android.content.Context
import android.net.Uri
import android.os.Build
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.database.DatabaseReference
import com.google.firebase.database.FirebaseDatabase
import com.google.firebase.storage.FirebaseStorage
import java.io.File

object FirebaseManager {
    private const val APP_NAME = "homeguard_dynamic"
    private var app: FirebaseApp? = null
    private var db: FirebaseDatabase? = null
    private var storage: FirebaseStorage? = null
    private var activeConfig: GuardConfig? = null

    fun ensureInitialized(context: Context, cfg: GuardConfig): Boolean {
        return try {
            if (activeConfig == cfg && db != null) return true
            val existing = FirebaseApp.getApps(context).firstOrNull { it.name == APP_NAME }
            existing?.delete()

            val optionsBuilder = FirebaseOptions.Builder()
                .setApiKey(cfg.apiKey.ifBlank { "AIzaSyPlaceholderKey" })
                .setApplicationId(cfg.appId.ifBlank { "1:000000000000:android:homeguard" })
                .setDatabaseUrl(cfg.databaseURL)
                .setProjectId(cfg.projectId.ifBlank { "homeguard-pro" })

            if (cfg.storageBucket.isNotBlank()) {
                optionsBuilder.setStorageBucket(cfg.storageBucket)
            }

            val newApp = FirebaseApp.initializeApp(context.applicationContext, optionsBuilder.build(), APP_NAME)
            app = newApp
            db = FirebaseDatabase.getInstance(newApp, cfg.databaseURL)
            storage = if (cfg.storageBucket.isNotBlank()) FirebaseStorage.getInstance(newApp) else null
            activeConfig = cfg
            true
        } catch (_: Exception) {
            false
        }
    }

    fun deviceRef(deviceId: String): DatabaseReference? = db?.reference?.child("devices")?.child(deviceId)

    fun claimPairing(cfg: GuardConfig) {
        if (cfg.pairingCode.isBlank()) return
        db?.reference?.child("pairing")?.child(cfg.pairingCode)?.setValue(
            mapOf(
                "status" to "paired",
                "deviceId" to cfg.deviceId,
                "deviceName" to cfg.deviceName,
                "model" to "${Build.MANUFACTURER} ${Build.MODEL}",
                "pairedAt" to System.currentTimeMillis()
            )
        )
    }

    fun updateStatus(deviceId: String, statusMap: Map<String, Any>) {
        deviceRef(deviceId)?.child("status")?.updateChildren(statusMap)
    }

    fun updateLocation(deviceId: String, lat: Double, lng: Double, accuracy: Float) {
        val now = System.currentTimeMillis()
        val point = mapOf(
            "lat" to lat,
            "lng" to lng,
            "accuracy" to accuracy.toDouble(),
            "timestamp" to now
        )
        deviceRef(deviceId)?.child("location")?.child("current")?.setValue(point)
        deviceRef(deviceId)?.child("location")?.child("history")?.push()?.setValue(point)
    }

    fun uploadFileAndRegister(
        deviceId: String,
        file: File,
        type: String, // "video" | "audio" | "snapshot"
        title: String,
        durationSec: Int = 0,
        onComplete: ((Boolean) -> Unit)? = null
    ) {
        val st = storage ?: run {
            onComplete?.invoke(false)
            return
        }
        val folder = when (type) {
            "video" -> "videos"
            "audio" -> "audio"
            else -> "snapshots"
        }
        val path = "devices/$deviceId/$folder/${file.name}"
        val ref = st.reference.child(path)
        ref.putFile(Uri.fromFile(file))
            .continueWithTask { task ->
                if (!task.isSuccessful) throw (task.exception ?: Exception("Upload failed"))
                ref.downloadUrl
            }
            .addOnSuccessListener { downloadUri ->
                val recRef = deviceRef(deviceId)?.child("recordings")?.push()
                val recId = recRef?.key ?: "rec_${System.currentTimeMillis()}"
                recRef?.setValue(
                    mapOf(
                        "id" to recId,
                        "type" to type,
                        "title" to title,
                        "url" to downloadUri.toString(),
                        "storagePath" to path,
                        "durationSec" to durationSec,
                        "sizeBytes" to file.length(),
                        "timestamp" to System.currentTimeMillis()
                    )
                )
                file.delete()
                onComplete?.invoke(true)
            }
            .addOnFailureListener {
                onComplete?.invoke(false)
            }
    }
}
