package io.github.abuelkher3344_del.homeguardpro

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import java.io.File

class MediaRecorderHelper(
    private val context: Context,
    private val deviceId: String
) {
    private var recorder: MediaRecorder? = null
    private var outputFile: File? = null
    private var startTimeMs: Long = 0L

    fun startAudioRecording(): Boolean {
        stopAudioRecordingAndUpload()
        return try {
            val file = File(context.cacheDir, "audio_${System.currentTimeMillis()}.m4a")
            val r = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioEncodingBitRate(128000)
            r.setAudioSamplingRate(44100)
            r.setOutputFile(file.absolutePath)
            r.prepare()
            r.start()
            recorder = r
            outputFile = file
            startTimeMs = System.currentTimeMillis()
            true
        } catch (_: Exception) {
            false
        }
    }

    fun stopAudioRecordingAndUpload() {
        val r = recorder ?: return
        val file = outputFile
        val durationSec = ((System.currentTimeMillis() - startTimeMs) / 1000L).toInt().coerceAtLeast(1)
        try {
            r.stop()
        } catch (_: Exception) {
        } finally {
            r.release()
            recorder = null
            outputFile = null
        }

        if (file != null && file.exists() && file.length() > 0) {
            FirebaseManager.uploadFileAndRegister(
                deviceId = deviceId,
                file = file,
                type = "audio",
                title = "تسجيل صوتي من الجهاز",
                durationSec = durationSec
            )
        }
    }
}
