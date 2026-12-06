import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  VideoOff,
  SwitchCamera,
  Camera,
  Circle,
  Square,
  Volume2,
  VolumeX,
  Maximize2,
  Radio,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import { PairedDevice, RecordingItem } from '../types';
import { firebaseService } from '../services/firebaseService';
import { WebRTCConnectionState, WebRTCViewer } from '../services/webrtcService';
import { formatDuration } from '../utils/geo';

interface LiveCameraPanelProps {
  device: PairedDevice;
  isLiveMode: boolean;
  onAddLocalRecording: (item: RecordingItem) => void;
  onStatusPatch: (patch: Partial<PairedDevice['status']>) => void;
}

export const LiveCameraPanel: React.FC<LiveCameraPanelProps> = ({
  device,
  isLiveMode,
  onAddLocalRecording,
  onStatusPatch
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const webrtcRef = useRef<WebRTCViewer | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const demoAnimRef = useRef<number | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);

  const [connState, setConnState] = useState<WebRTCConnectionState>('idle');
  const [facing, setFacing] = useState<'back' | 'front'>(device.status.cameraFacing || 'back');
  const [muted, setMuted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (!isRecording) {
      setRecSeconds(0);
      return;
    }
    const timer = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw live realistic security camera simulation in Demo Mode
  const startDemoCanvasStream = (camFacing: 'back' | 'front') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frame = 0;
    const render = () => {
      frame++;
      // Calm dark security feed gradient
      const grad = ctx.createLinearGradient(0, 0, 1280, 720);
      if (camFacing === 'back') {
        grad.addColorStop(0, '#0B1324');
        grad.addColorStop(0.5, '#132038');
        grad.addColorStop(1, '#0A101F');
      } else {
        grad.addColorStop(0, '#10192D');
        grad.addColorStop(0.5, '#1A2942');
        grad.addColorStop(1, '#0F172A');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);

      // Subtle architectural grid lines
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < 1280; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 720);
        ctx.stroke();
      }
      for (let y = 0; y < 720; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(1280, y);
        ctx.stroke();
      }

      // Moving radar sweep circle
      const cx = 640 + Math.sin(frame * 0.015) * 120;
      const cy = 360 + Math.cos(frame * 0.012) * 55;
      const radGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
      radGrad.addColorStop(0, 'rgba(16, 185, 129, 0.18)');
      radGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 240, 0, Math.PI * 2);
      ctx.fill();

      // Center camera reticle
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(560, 290, 160, 140);

      // Text HUD
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 26px Cairo, sans-serif';
      ctx.fillText(
        `HomeGuard Pro HD • ${camFacing === 'back' ? 'الكاميرا الخلفية' : 'الكاميرا الأمامية'} (معاينة)`,
        40,
        56
      );
      ctx.fillStyle = '#38BDF8';
      ctx.font = '600 20px monospace';
      ctx.fillText(`1280x720 • 30 FPS • ${new Date().toLocaleTimeString('en-GB')}`, 40, 92);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 18px Cairo, sans-serif';
      ctx.fillText('اربط حساب Firebase من تبويب "الربط السريع" لبث كاميرا هاتف الأندرويد الحقيقية', 40, 680);

      demoAnimRef.current = requestAnimationFrame(render);
    };

    if (demoAnimRef.current) cancelAnimationFrame(demoAnimRef.current);
    render();

    const stream = canvas.captureStream(30);
    activeStreamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  };

  const startStream = async () => {
    if (isLiveMode && firebaseService.isConnected()) {
      const viewer = new WebRTCViewer();
      webrtcRef.current = viewer;
      await viewer.startSession(
        device.id,
        'video',
        (stream) => {
          activeStreamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        },
        (state) => {
          setConnState(state);
          if (state === 'connected') {
            onStatusPatch({ cameraActive: true, cameraFacing: facing });
          }
        }
      );
    } else {
      setConnState('connecting');
      setTimeout(() => {
        startDemoCanvasStream(facing);
        setConnState('connected');
        onStatusPatch({ cameraActive: true, cameraFacing: facing });
        showToast('تم تشغيل البث المباشر HD (وضع المعاينة)');
      }, 650);
    }
  };

  const stopStream = async () => {
    if (isRecording) {
      await stopRecording();
    }
    if (demoAnimRef.current) {
      cancelAnimationFrame(demoAnimRef.current);
      demoAnimRef.current = null;
    }
    if (webrtcRef.current) {
      webrtcRef.current.stopSession();
      webrtcRef.current = null;
    }
    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'stop_camera');
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    activeStreamRef.current = null;
    setConnState('idle');
    onStatusPatch({ cameraActive: false });
  };

  const handleSwitchCamera = async () => {
    const nextFacing = facing === 'back' ? 'front' : 'back';
    setFacing(nextFacing);
    onStatusPatch({ cameraFacing: nextFacing });
    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'switch_camera', { facing: nextFacing });
      showToast(`تم إرسال أمر التبديل إلى ${nextFacing === 'back' ? 'الكاميرا الخلفية' : 'الكاميرا الأمامية'}`);
    } else if (connState === 'connected') {
      startDemoCanvasStream(nextFacing);
      showToast(`تم التبديل إلى ${nextFacing === 'back' ? 'الكاميرا الخلفية' : 'الكاميرا الأمامية'}`);
    }
  };

  const handleSnapshot = async () => {
    const video = videoRef.current;
    if (!video || connState !== 'connected') {
      showToast('قم بتشغيل البث المباشر أولاً لالتقاط صورة فورية');
      return;
    }

    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'take_snapshot');
    }

    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = video.videoWidth || 1280;
    snapCanvas.height = video.videoHeight || 720;
    const ctx = snapCanvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);

    snapCanvas.toBlob(async (blob) => {
      if (!blob) return;
      const title = `لقطة فورية - ${facing === 'back' ? 'خلفي' : 'أمامي'}`;
      if (isLiveMode && firebaseService.isConnected()) {
        const uploaded = await firebaseService.uploadRecordingBlob(device.id, blob, 'snapshot', 'jpg', title);
        if (uploaded) {
          showToast('تم حفظ الصورة الفورية في السحابة ومعرض التسجيلات');
          return;
        }
      }
      const url = URL.createObjectURL(blob);
      onAddLocalRecording({
        id: `snap_${Date.now()}`,
        type: 'snapshot',
        title,
        url,
        sizeBytes: blob.size,
        timestamp: Date.now(),
        cameraFacing: facing
      });
      showToast('تم التقاط الصورة وحفظها في معرض التسجيلات');
    }, 'image/jpeg', 0.92);
  };

  const startRecording = async () => {
    if (connState !== 'connected' || !activeStreamRef.current) {
      showToast('قم بتشغيل الكاميرا المباشرة أولاً لبدء التسجيل');
      return;
    }

    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'start_video_recording');
    }

    try {
      recordedChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(activeStreamRef.current, { mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const duration = recSeconds || 1;
        const title = `تسجيل فيديو HD (${facing === 'back' ? 'خلفي' : 'أمامي'})`;
        if (isLiveMode && firebaseService.isConnected()) {
          const uploaded = await firebaseService.uploadRecordingBlob(
            device.id,
            blob,
            'video',
            'webm',
            title,
            duration
          );
          if (uploaded) {
            showToast('تم رفع وحفظ الفيديو HD في Firebase Storage');
            return;
          }
        }
        const url = URL.createObjectURL(blob);
        onAddLocalRecording({
          id: `vid_${Date.now()}`,
          type: 'video',
          title,
          url,
          durationSec: duration,
          sizeBytes: blob.size,
          timestamp: Date.now(),
          cameraFacing: facing
        });
        showToast('تم حفظ مقطع الفيديو HD في معرض التسجيلات');
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      onStatusPatch({ isRecordingVideo: true });
    } catch {
      showToast('تعذر بدء تسجيل المتصفح؛ تم إرسال أمر التسجيل لهاتف الأندرويد');
      setIsRecording(true);
    }
  };

  const stopRecording = async () => {
    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'stop_video_recording');
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    onStatusPatch({ isRecordingVideo: false });
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Hidden canvas for Demo Mode */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Video Player Viewport */}
      <div
        ref={containerRef}
        className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-700/80 aspect-video w-full shadow-2xl"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className="w-full h-full object-cover"
        />

        {/* Idle Overlay */}
        {connState === 'idle' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F172A]/90 p-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 mb-4">
              <Video className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-100">كاميرا الأمان المباشرة HD (WebRTC)</h3>
            <p className="text-sm text-slate-400 mt-1.5 max-w-md">
              اضغط على زر تشغيل البث لفتح الكاميرا {facing === 'back' ? 'الخلفية' : 'الأمامية'} على جهاز{' '}
              <span className="text-sky-400 font-semibold">{device.name}</span> بجودة 720p HD
            </p>
            <button
              onClick={startStream}
              className="mt-5 px-6 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Radio className="w-4 h-4" />
              تشغيل البث المباشر الآن
            </button>
          </div>
        )}

        {/* Connecting Overlay */}
        {connState === 'connecting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F172A]/85">
            <Loader2 className="w-10 h-10 text-sky-400 animate-spin mb-3" />
            <p className="text-sm font-bold text-slate-200">جاري إنشاء اتصال WebRTC المشفّر...</p>
          </div>
        )}

        {/* Top HUD Overlay */}
        <div className="absolute top-3 right-3 left-3 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2">
            {connState === 'connected' && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                LIVE HD
              </span>
            )}
            {isRecording && (
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/25 border border-rose-500/50 text-rose-200 text-xs font-bold flex items-center gap-1.5 backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                REC {formatDuration(recSeconds)}
              </span>
            )}
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-slate-900/75 border border-slate-700/70 text-slate-200 text-xs font-semibold backdrop-blur-md">
            {facing === 'back' ? 'الكاميرا الخلفية' : 'الكاميرا الأمامية'}
          </span>
        </div>

        {/* Toast Notification */}
        {toast && (
          <div className="absolute bottom-4 right-1/2 translate-x-1/2 px-4 py-2 rounded-xl bg-slate-900/95 border border-sky-500/40 text-sky-200 text-xs font-bold flex items-center gap-2 shadow-lg">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            {toast}
          </div>
        )}
      </div>

      {/* Camera Control Bar */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {connState === 'connected' || connState === 'connecting' ? (
            <button
              onClick={stopStream}
              className="px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <VideoOff className="w-4 h-4" />
              إيقاف البث
            </button>
          ) : (
            <button
              onClick={startStream}
              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Video className="w-4 h-4" />
              بدء البث HD
            </button>
          )}

          <button
            onClick={handleSwitchCamera}
            className="px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-sm transition flex items-center gap-2 cursor-pointer"
          >
            <SwitchCamera className="w-4 h-4 text-sky-400" />
            تبديل الكاميرا
          </button>

          <button
            onClick={handleSnapshot}
            className="px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-sm transition flex items-center gap-2 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-emerald-400" />
            التقاط صورة فورية
          </button>

          {isRecording ? (
            <button
              onClick={stopRecording}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              إيقاف وحفظ الفيديو ({formatDuration(recSeconds)})
            </button>
          ) : (
            <button
              onClick={startRecording}
              className="px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Circle className="w-4 h-4 fill-rose-500 text-rose-500" />
              تسجيل فيديو HD
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setMuted((m) => !m)}
            title={muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
            className="p-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 transition cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
          </button>
          <button
            onClick={toggleFullscreen}
            title="ملء الشاشة"
            className="p-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 transition cursor-pointer"
          >
            <Maximize2 className="w-4 h-4 text-slate-300" />
          </button>
        </div>
      </div>
    </div>
  );
};
