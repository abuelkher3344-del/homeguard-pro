package io.github.abuelkher3344_del.homeguardpro

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.ValueEventListener
import org.webrtc.*
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean

class WebRTCStreamer(
    private val context: Context,
    private val deviceId: String
) {
    private var eglBase: EglBase? = null
    private var factory: PeerConnectionFactory? = null
    private var peerConnection: PeerConnection? = null
    private var videoCapturer: CameraVideoCapturer? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var videoSource: VideoSource? = null
    private var audioSource: AudioSource? = null
    private var answerListener: ValueEventListener? = null
    private var iceListener: ValueEventListener? = null
    private val seenCandidates = mutableSetOf<String>()
    private val captureNextFrame = AtomicBoolean(false)
    private var isFrontCamera = false

    fun startStream(includeVideo: Boolean, frontCamera: Boolean = false) {
        stopStream()
        isFrontCamera = frontCamera

        try {
            eglBase = EglBase.create()
            PeerConnectionFactory.initialize(
                PeerConnectionFactory.InitializationOptions.builder(context.applicationContext)
                    .setEnableInternalTracer(false)
                    .createInitializationOptions()
            )

            val encoderFactory = DefaultVideoEncoderFactory(eglBase!!.eglBaseContext, true, true)
            val decoderFactory = DefaultVideoDecoderFactory(eglBase!!.eglBaseContext)
            factory = PeerConnectionFactory.builder()
                .setVideoEncoderFactory(encoderFactory)
                .setVideoDecoderFactory(decoderFactory)
                .createPeerConnectionFactory()

            val iceServers = listOf(
                PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
                PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer()
            )
            val rtcConfig = PeerConnection.RTCConfiguration(iceServers)

            peerConnection = factory!!.createPeerConnection(rtcConfig, object : PeerConnection.Observer {
                override fun onIceCandidate(candidate: IceCandidate) {
                    FirebaseManager.deviceRef(deviceId)?.child("webrtc")?.child("androidCandidates")?.push()?.setValue(
                        mapOf(
                            "candidate" to candidate.sdp,
                            "sdpMid" to candidate.sdpMid,
                            "sdpMLineIndex" to candidate.sdpMLineIndex
                        )
                    )
                }

                override fun onSignalingChange(p0: PeerConnection.SignalingState?) {}
                override fun onIceConnectionChange(p0: PeerConnection.IceConnectionState?) {}
                override fun onIceConnectionReceivingChange(p0: Boolean) {}
                override fun onIceGatheringChange(p0: PeerConnection.IceGatheringState?) {}
                override fun onIceCandidatesRemoved(p0: Array<out IceCandidate>?) {}
                override fun onAddStream(p0: MediaStream?) {}
                override fun onRemoveStream(p0: MediaStream?) {}
                override fun onDataChannel(p0: DataChannel?) {}
                override fun onRenegotiationNeeded() {}
            })

            // Audio track (always active for live listening + camera sound)
            val audioConstraints = MediaConstraints()
            audioSource = factory!!.createAudioSource(audioConstraints)
            val audioTrack = factory!!.createAudioTrack("HG_AUDIO", audioSource)
            peerConnection?.addTrack(audioTrack, listOf("HG_STREAM"))

            // HD Video track (1280x720 @ 30fps)
            if (includeVideo) {
                val capturer = createCameraCapturer(frontCamera)
                if (capturer != null) {
                    videoCapturer = capturer
                    surfaceTextureHelper = SurfaceTextureHelper.create("HGCaptureThread", eglBase!!.eglBaseContext)
                    videoSource = factory!!.createVideoSource(capturer.isScreencast)
                    capturer.initialize(surfaceTextureHelper, context.applicationContext, videoSource!!.capturerObserver)
                    capturer.startCapture(1280, 720, 30)

                    val videoTrack = factory!!.createVideoTrack("HG_VIDEO", videoSource)
                    videoTrack.addSink { frame ->
                        if (captureNextFrame.compareAndSet(true, false)) {
                            saveFrameSnapshot(frame)
                        }
                    }
                    peerConnection?.addTrack(videoTrack, listOf("HG_STREAM"))
                }
            }

            // Create SDP Offer and publish to Firebase RTDB
            val sdpConstraints = MediaConstraints().apply {
                mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "false"))
                mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "false"))
            }

            peerConnection?.createOffer(object : SdpObserver {
                override fun onCreateSuccess(desc: SessionDescription) {
                    peerConnection?.setLocalDescription(SimpleSdpObserver(), desc)
                    FirebaseManager.deviceRef(deviceId)?.child("webrtc")?.child("offer")?.setValue(
                        mapOf(
                            "type" to desc.type.canonicalForm(),
                            "sdp" to desc.description,
                            "timestamp" to System.currentTimeMillis()
                        )
                    )
                    listenForAnswerAndIce()
                }
                override fun onSetSuccess() {}
                override fun onCreateFailure(p0: String?) {}
                override fun onSetFailure(p0: String?) {}
            }, sdpConstraints)
        } catch (_: Exception) {
            stopStream()
        }
    }

    fun switchCamera() {
        videoCapturer?.switchCamera(object : CameraVideoCapturer.CameraSwitchHandler {
            override fun onCameraSwitchDone(isFront: Boolean) {
                isFrontCamera = isFront
                FirebaseManager.updateStatus(
                    deviceId,
                    mapOf("cameraFacing" to if (isFront) "front" else "back")
                )
            }
            override fun onCameraSwitchError(errorDescription: String?) {}
        })
    }

    fun requestSnapshot() {
        captureNextFrame.set(true)
    }

    private fun saveFrameSnapshot(frame: VideoFrame) {
        try {
            val i420 = frame.buffer.toI420() ?: return
            val width = i420.width
            val height = i420.height
            val nv21 = ByteArray(width * height * 3 / 2)
            val yPlane = i420.dataY
            val uPlane = i420.dataU
            val vPlane = i420.dataV
            val yStride = i420.strideY
            val uStride = i420.strideU
            val vStride = i420.strideV

            var pos = 0
            for (row in 0 until height) {
                yPlane.position(row * yStride)
                yPlane.get(nv21, pos, width)
                pos += width
            }
            for (row in 0 until height / 2) {
                for (col in 0 until width / 2) {
                    nv21[pos++] = vPlane.get(row * vStride + col)
                    nv21[pos++] = uPlane.get(row * uStride + col)
                }
            }
            i420.release()

            val yuvImage = YuvImage(nv21, ImageFormat.NV21, width, height, null)
            val out = ByteArrayOutputStream()
            yuvImage.compressToJpeg(Rect(0, 0, width, height), 88, out)

            val file = File(context.cacheDir, "snap_${System.currentTimeMillis()}.jpg")
            FileOutputStream(file).use { it.write(out.toByteArray()) }

            FirebaseManager.uploadFileAndRegister(
                deviceId = deviceId,
                file = file,
                type = "snapshot",
                title = "لقطة فورية - ${if (isFrontCamera) "أمامي" else "خلفي"}"
            )
        } catch (_: Exception) {
        }
    }

    private fun listenForAnswerAndIce() {
        val webrtcRef = FirebaseManager.deviceRef(deviceId)?.child("webrtc") ?: return

        answerListener = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                val sdp = snapshot.child("sdp").getValue(String::class.java) ?: return
                val type = snapshot.child("type").getValue(String::class.java) ?: "answer"
                val desc = SessionDescription(SessionDescription.Type.fromCanonicalForm(type), sdp)
                peerConnection?.setRemoteDescription(SimpleSdpObserver(), desc)
            }
            override fun onCancelled(error: DatabaseError) {}
        }
        webrtcRef.child("answer").addValueEventListener(answerListener!!)

        iceListener = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                for (child in snapshot.children) {
                    val key = child.key ?: continue
                    if (seenCandidates.add(key)) {
                        val cand = child.child("candidate").getValue(String::class.java) ?: continue
                        val sdpMid = child.child("sdpMid").getValue(String::class.java) ?: ""
                        val idx = child.child("sdpMLineIndex").getValue(Int::class.java) ?: 0
                        peerConnection?.addIceCandidate(IceCandidate(sdpMid, idx, cand))
                    }
                }
            }
            override fun onCancelled(error: DatabaseError) {}
        }
        webrtcRef.child("viewerCandidates").addValueEventListener(iceListener!!)
    }

    private fun createCameraCapturer(front: Boolean): CameraVideoCapturer? {
        val enumerator = Camera2Enumerator(context)
        val names = enumerator.deviceNames
        val preferred = names.firstOrNull { if (front) enumerator.isFrontFacing(it) else enumerator.isBackFacing(it) }
            ?: names.firstOrNull()
            ?: return null
        return enumerator.createCapturer(preferred, null)
    }

    fun stopStream() {
        try {
            val webrtcRef = FirebaseManager.deviceRef(deviceId)?.child("webrtc")
            answerListener?.let { webrtcRef?.child("answer")?.removeEventListener(it) }
            iceListener?.let { webrtcRef?.child("viewerCandidates")?.removeEventListener(it) }
            answerListener = null
            iceListener = null
            seenCandidates.clear()

            videoCapturer?.stopCapture()
            videoCapturer?.dispose()
            videoCapturer = null
            surfaceTextureHelper?.dispose()
            surfaceTextureHelper = null
            videoSource?.dispose()
            videoSource = null
            audioSource?.dispose()
            audioSource = null
            peerConnection?.close()
            peerConnection = null
            factory?.dispose()
            factory = null
            eglBase?.release()
            eglBase = null
        } catch (_: Exception) {
        }
    }

    private open class SimpleSdpObserver : SdpObserver {
        override fun onCreateSuccess(p0: SessionDescription?) {}
        override fun onSetSuccess() {}
        override fun onCreateFailure(p0: String?) {}
        override fun onSetFailure(p0: String?) {}
    }
}
