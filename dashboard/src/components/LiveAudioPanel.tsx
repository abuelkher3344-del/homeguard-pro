import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Circle, Square, Volume2, Radio, CheckCircle2 } from 'lucide-react';
import { PairedDevice, RecordingItem } from '../types';
import { firebaseService } from '../services/firebaseService';
import { WebRTCViewer } from '../services/webrtcService';
import { formatDuration } from '../utils/geo';

interface LiveAudioPanelProps {
  device: PairedDevice;
  isLiveMode: boolean;
  onAddLocalRecording: (item: RecordingItem) => void;
  onStatusPatch: (patch: Partial<PairedDevice['status']>) => void;
}

export const LiveAudioPanel: React.FC<LiveAudioPanelProps> = ({
  device,
  isLiveMode,
  onAddLocalRecording,
  onStatusPatch
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const webrtcRef = useRef<WebRTCViewer | null>(null);
  const animRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [listening, setListening] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (!recording) {
      setRecSec(0);
      return;
    }
    const t = setInterval(() => setRecSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  useEffect(() => {
    drawIdleWave();
    return () => {
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drawIdleWave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();
  };

  const startVisualizer = (analyser?: AnalyserNode) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bars = 48;
    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let phase = 0;

    const draw = () => {
      phase += 0.08;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
      }
      const barWidth = canvas.width / bars;
      for (let i = 0; i < bars; i++) {
        let magnitude = 0.15;
        if (dataArray) {
          const idx = Math.floor((i / bars) * (dataArray.length * 0.6));
          magnitude = Math.max(0.08, dataArray[idx] / 255);
        } else {
          // Smooth ambient simulation wave in demo mode
          magnitude =
            0.18 +
            Math.abs(Math.sin(phase + i * 0.35)) * 0.42 +
            Math.abs(Math.cos(phase * 0.6 - i * 0.2)) * 0.22;
        }
        const h = magnitude * (canvas.height - 20);
        const x = i * barWidth + 2;
        const y = (canvas.height - h) / 2;

        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#38BDF8');
        grad.addColorStop(1, '#10B981');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(3, barWidth - 5), h, 4);
        ctx.fill();
      }
      animRef.current = requestAnimationFrame(draw);
    };
    if (animRef.current) cancelAnimationFrame(animRef.current);
    draw();
  };

  const startListening = async () => {
    if (isLiveMode && firebaseService.isConnected()) {
      const viewer = new WebRTCViewer();
      webrtcRef.current = viewer;
      await viewer.startSession(
        device.id,
        'audio',
        (stream) => {
          streamRef.current = stream;
          if (audioRef.current) {
            audioRef.current.srcObject = stream;
            audioRef.current.play().catch(() => {});
          }
          try {
            const ctx = new AudioContext();
            audioCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            src.connect(analyser);
            startVisualizer(analyser);
          } catch {
            startVisualizer();
          }
        },
        (state) => {
          if (state === 'connected') {
            setListening(true);
            onStatusPatch({ audioActive: true });
          }
        }
      );
      setListening(true);
      onStatusPatch({ audioActive: true });
    } else {
      setListening(true);
      onStatusPatch({ audioActive: true });
      startVisualizer();
      showToast('تم فتح قناة الاستماع الصوتي المباشر (وضع المعاينة)');
    }
  };

  const stopListening = async () => {
    if (recording) await stopAudioRecording();
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (webrtcRef.current) {
      webrtcRef.current.stopSession();
      webrtcRef.current = null;
    }
    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'stop_audio');
    }
    if (audioRef.current) audioRef.current.srcObject = null;
    streamRef.current = null;
    setListening(false);
    onStatusPatch({ audioActive: false });
    drawIdleWave();
  };

  const startAudioRecording = async () => {
    if (!listening) {
      showToast('قم بفتح الاستماع الصوتي المباشر أولاً');
      return;
    }
    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'start_audio_recording');
    }

    if (streamRef.current) {
      try {
        chunksRef.current = [];
        const recorder = new MediaRecorder(streamRef.current, { mimeType: 'audio/webm' });
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = async () => {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          const title = `تسجيل صوتي محيطي - ${device.name}`;
          if (isLiveMode && firebaseService.isConnected()) {
            const uploaded = await firebaseService.uploadRecordingBlob(
              device.id,
              blob,
              'audio',
              'webm',
              title,
              recSec || 1
            );
            if (uploaded) {
              showToast('تم حفظ المقطع الصوتي في السحابة');
              return;
            }
          }
          onAddLocalRecording({
            id: `aud_${Date.now()}`,
            type: 'audio',
            title,
            url: URL.createObjectURL(blob),
            durationSec: recSec || 1,
            sizeBytes: blob.size,
            timestamp: Date.now()
          });
          showToast('تم حفظ المقطع الصوتي في المعرض');
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      } catch {
        // Fallback to Android-side recording
      }
    }
    setRecording(true);
    onStatusPatch({ isRecordingAudio: true });
  };

  const stopAudioRecording = async () => {
    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.sendCommand(device.id, 'stop_audio_recording');
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else if (!isLiveMode) {
      // Create a short silent WAV demo clip so user can test playback & download in gallery
      const wavBlob = createDemoToneWav(Math.min(5, Math.max(2, recSec || 3)));
      onAddLocalRecording({
        id: `aud_${Date.now()}`,
        type: 'audio',
        title: `مقطع صوتي تجريبي - ${device.name}`,
        url: URL.createObjectURL(wavBlob),
        durationSec: recSec || 3,
        sizeBytes: wavBlob.size,
        timestamp: Date.now()
      });
      showToast('تم حفظ المقطع الصوتي في معرض التسجيلات');
    }
    setRecording(false);
    onStatusPatch({ isRecordingAudio: false });
  };

  return (
    <div className="space-y-5 pb-6">
      <audio ref={audioRef} autoPlay className="hidden" />

      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-6 flex flex-col items-center text-center">
        {/* Animated Mic Emblem */}
        <div className="relative mb-5">
          {listening && (
            <span className="absolute inset-0 rounded-full bg-emerald-500/25 animate-pulse-ring" />
          )}
          <div
            className={`relative w-20 h-20 rounded-full flex items-center justify-center border-2 transition ${
              listening
                ? 'bg-emerald-500/15 border-emerald-400 text-emerald-400'
                : 'bg-[#0F172A] border-slate-700 text-slate-400'
            }`}
          >
            {listening ? <Radio className="w-9 h-9" /> : <Mic className="w-9 h-9" />}
          </div>
        </div>

        <h2 className="text-xl font-extrabold text-slate-100">الاستماع الصوتي المباشر والتسجيل</h2>
        <p className="text-sm text-slate-400 mt-1 max-w-lg">
          افتح المايكروفون عن بُعد للاستماع المباشر للأجواء المحيطة بجهاز{' '}
          <span className="text-sky-400 font-semibold">{device.name}</span> مع إمكانية تسجيل المقاطع الصوتية وحفظها سحابياً.
        </p>

        {/* Live Waveform Canvas */}
        <div className="w-full max-w-2xl mt-6 rounded-2xl bg-[#0F172A] border border-slate-700/70 p-4">
          <canvas ref={canvasRef} width={640} height={130} className="w-full h-32" />
          <div className="flex items-center justify-between text-xs text-slate-400 mt-2 px-1">
            <span>{listening ? '🟢 البث الصوتي المباشر نشط (WebRTC)' : '⚪ في وضع الاستعداد'}</span>
            {recording && (
              <span className="text-rose-400 font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                جاري التسجيل {formatDuration(recSec)}
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {listening ? (
            <button
              onClick={stopListening}
              className="px-6 py-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <MicOff className="w-4 h-4" />
              إغلاق المايكروفون
            </button>
          ) : (
            <button
              onClick={startListening}
              className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              بدء الاستماع المباشر
            </button>
          )}

          {recording ? (
            <button
              onClick={stopAudioRecording}
              className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              إيقاف وحفظ المقطع ({formatDuration(recSec)})
            </button>
          ) : (
            <button
              onClick={startAudioRecording}
              className="px-6 py-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-600 text-slate-200 font-bold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Circle className="w-4 h-4 fill-rose-500 text-rose-500" />
              تسجيل مقطع صوتي
            </button>
          )}
        </div>

        {/* Volume Slider */}
        <div className="mt-6 w-full max-w-sm flex items-center gap-3 bg-[#0F172A] px-4 py-3 rounded-xl border border-slate-700/60">
          <Volume2 className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-xs text-slate-400 shrink-0">مستوى الصوت</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="flex-1 accent-sky-400 cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-200 w-9 text-left">
            {Math.round(volume * 100)}%
          </span>
        </div>

        {toast && (
          <div className="mt-4 px-4 py-2 rounded-xl bg-slate-900 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {toast}
          </div>
        )}
      </div>
    </div>
  );
};

// Generates a clean soft sine-chime WAV blob for Demo Mode testing
function createDemoToneWav(durationSec: number): Blob {
  const sampleRate = 22050;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const sample = Math.sin(2 * Math.PI * 440 * t) * Math.exp(-t * 0.8) * 0.15;
    view.setInt16(44 + i * 2, sample * 32767, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}
