import { firebaseService } from './firebaseService';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }
];

export type WebRTCConnectionState = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'failed';

export class WebRTCViewer {
  private pc: RTCPeerConnection | null = null;
  private unsubOffer: (() => void) | null = null;
  private unsubIce: (() => void) | null = null;
  private remoteStream: MediaStream | null = null;
  private answeredOfferSdp: string | null = null;

  async startSession(
    deviceId: string,
    mode: 'video' | 'audio',
    onRemoteStream: (stream: MediaStream) => void,
    onStateChange: (state: WebRTCConnectionState) => void
  ): Promise<void> {
    this.stopSession();
    onStateChange('connecting');

    await firebaseService.clearSignaling(deviceId);

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    this.remoteStream = new MediaStream();

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        this.remoteStream?.addTrack(track);
      });
      if (!event.streams[0] && event.track) {
        this.remoteStream?.addTrack(event.track);
      }
      if (this.remoteStream) {
        onRemoteStream(this.remoteStream);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        firebaseService.addViewerIceCandidate(deviceId, event.candidate.toJSON()).catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      switch (pc.connectionState) {
        case 'connected':
          onStateChange('connected');
          break;
        case 'connecting':
          onStateChange('connecting');
          break;
        case 'disconnected':
        case 'closed':
          onStateChange('disconnected');
          break;
        case 'failed':
          onStateChange('failed');
          break;
      }
    };

    // Listen for SDP Offer from the Android device
    this.unsubOffer = firebaseService.listenWebRTCOffer(deviceId, async (offer) => {
      if (!offer || !offer.sdp || this.answeredOfferSdp === offer.sdp || !this.pc) return;
      try {
        this.answeredOfferSdp = offer.sdp;
        await this.pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        await firebaseService.sendWebRTCAnswer(deviceId, answer);
      } catch (err) {
        console.error('WebRTC Offer handling error:', err);
        onStateChange('failed');
      }
    });

    // Listen for ICE candidates from Android
    this.unsubIce = firebaseService.listenAndroidIceCandidates(deviceId, async (candidate) => {
      if (!this.pc) return;
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore late candidates
      }
    });

    // Trigger Android device to start WebRTC stream
    await firebaseService.sendCommand(
      deviceId,
      mode === 'video' ? 'start_camera' : 'start_audio',
      { resolution: 'hd', facing: 'back' }
    );
  }

  stopSession(): void {
    if (this.unsubOffer) {
      this.unsubOffer();
      this.unsubOffer = null;
    }
    if (this.unsubIce) {
      this.unsubIce();
      this.unsubIce = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    if (this.remoteStream) {
      this.remoteStream.getTracks().forEach((t) => t.stop());
      this.remoteStream = null;
    }
    this.answeredOfferSdp = null;
  }
}
