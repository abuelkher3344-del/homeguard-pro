package io.github.abuelkher3344_del.homeguardpro

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.Looper
import android.util.DisplayMetrics
import android.view.WindowManager
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean

class ScreenSnapshotHelper(private val context: Context) {

    private var mediaProjection: MediaProjection? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private val isCapturing = AtomicBoolean(false)

    val isReady: Boolean
        get() = mediaProjection != null

    fun attachProjection(resultCode: Int, data: Intent): Boolean {
        return try {
            release()
            val mpm = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val projection = mpm.getMediaProjection(resultCode, data) ?: return false
            projection.registerCallback(object : MediaProjection.Callback() {
                override fun onStop() {
                    mediaProjection = null
                    ConfigStore.load(context)?.deviceId?.let { id ->
                        FirebaseManager.updateStatus(id, mapOf("screenCaptureReady" to false))
                    }
                }
            }, mainHandler)
            mediaProjection = projection
            ConfigStore.load(context)?.deviceId?.let { id ->
                FirebaseManager.updateStatus(id, mapOf("screenCaptureReady" to true))
            }
            true
        } catch (_: Exception) {
            mediaProjection = null
            false
        }
    }

    fun captureAndUpload(deviceId: String, onComplete: ((Boolean) -> Unit)? = null) {
        val projection = mediaProjection
        if (projection == null) {
            onComplete?.invoke(false)
            return
        }
        if (!isCapturing.compareAndSet(false, true)) {
            onComplete?.invoke(false)
            return
        }

        try {
            val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
            val metrics = DisplayMetrics()
            @Suppress("DEPRECATION")
            wm.defaultDisplay.getRealMetrics(metrics)

            // Scale to max 1080px width for fast, crisp uploads and 60fps memory efficiency
            val scale = if (metrics.widthPixels > 1080) 1080f / metrics.widthPixels else 1f
            val width = (metrics.widthPixels * scale).toInt().coerceAtLeast(360)
            val height = (metrics.heightPixels * scale).toInt().coerceAtLeast(640)
            val density = metrics.densityDpi

            val imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
            var virtualDisplay: VirtualDisplay? = null
            val handled = AtomicBoolean(false)

            val cleanup = {
                try {
                    virtualDisplay?.release()
                } catch (_: Exception) {
                }
                try {
                    imageReader.close()
                } catch (_: Exception) {
                }
                isCapturing.set(false)
            }

            // Safety timeout if no frame arrives within 5 seconds
            val timeoutRunnable = Runnable {
                if (handled.compareAndSet(false, true)) {
                    cleanup()
                    onComplete?.invoke(false)
                }
            }
            mainHandler.postDelayed(timeoutRunnable, 5000L)

            imageReader.setOnImageAvailableListener({ reader ->
                if (!handled.compareAndSet(false, true)) return@setOnImageAvailableListener
                mainHandler.removeCallbacks(timeoutRunnable)

                val image = try {
                    reader.acquireLatestImage()
                } catch (_: Exception) {
                    null
                }

                if (image == null) {
                    cleanup()
                    onComplete?.invoke(false)
                    return@setOnImageAvailableListener
                }

                try {
                    val planes = image.planes
                    val buffer = planes[0].buffer
                    val pixelStride = planes[0].pixelStride
                    val rowStride = planes[0].rowStride
                    val rowPadding = rowStride - pixelStride * width

                    val rawBitmap = Bitmap.createBitmap(
                        width + rowPadding / pixelStride,
                        height,
                        Bitmap.Config.ARGB_8888
                    )
                    rawBitmap.copyPixelsFromBuffer(buffer)
                    val cropped = Bitmap.createBitmap(rawBitmap, 0, 0, width, height)
                    if (cropped !== rawBitmap) {
                        rawBitmap.recycle()
                    }

                    val outFile = File(context.cacheDir, "screen_snapshot_${System.currentTimeMillis()}.jpg")
                    FileOutputStream(outFile).use { fos ->
                        cropped.compress(Bitmap.CompressFormat.JPEG, 88, fos)
                    }
                    cropped.recycle()
                    image.close()
                    cleanup()

                    FirebaseManager.uploadFileAndRegister(
                        deviceId = deviceId,
                        file = outFile,
                        type = "snapshot",
                        title = "لقطة شاشة للدعم الفني",
                        durationSec = 0,
                        onComplete = onComplete
                    )
                } catch (_: Exception) {
                    try {
                        image.close()
                    } catch (_: Exception) {
                    }
                    cleanup()
                    onComplete?.invoke(false)
                }
            }, mainHandler)

            virtualDisplay = projection.createVirtualDisplay(
                "HomeGuardSupportSnapshot",
                width,
                height,
                density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                imageReader.surface,
                null,
                mainHandler
            )
        } catch (_: Exception) {
            isCapturing.set(false)
            onComplete?.invoke(false)
        }
    }

    fun release() {
        try {
            mediaProjection?.stop()
        } catch (_: Exception) {
        }
        mediaProjection = null
        isCapturing.set(false)
    }
}
