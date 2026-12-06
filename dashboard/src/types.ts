export interface FirebaseConfigData {
  apiKey: string;
  authDomain?: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId?: string;
  appId: string;
}

export interface DeviceStatus {
  online: boolean;
  batteryLevel: number;
  isCharging: boolean;
  networkType: 'Wi-Fi' | '5G' | '4G' | '3G' | 'Offline' | string;
  signalStrength: number; // 0-100
  cameraActive: boolean;
  cameraFacing: 'back' | 'front';
  audioActive: boolean;
  isRecordingVideo: boolean;
  isRecordingAudio: boolean;
  lastSeen: number;
  model?: string;
  androidVersion?: string;
}

export interface LocationPoint {
  lat: number;
  lng: number;
  accuracy: number;
  speed?: number;
  timestamp: number;
  address?: string;
}

export interface SafeZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radius: number; // meters
  active: boolean;
  alertOnExit: boolean;
  alertOnEnter: boolean;
}

export interface GeofenceAlert {
  id: string;
  zoneId: string;
  zoneName: string;
  type: 'enter' | 'exit';
  timestamp: number;
  read: boolean;
}

export interface RecordingItem {
  id: string;
  type: 'video' | 'audio' | 'snapshot';
  title: string;
  url: string;
  storagePath?: string;
  durationSec?: number;
  sizeBytes?: number;
  timestamp: number;
  cameraFacing?: 'back' | 'front';
}

export interface PairedDevice {
  id: string;
  name: string;
  pairingCode: string;
  pairedAt: number;
  status: DeviceStatus;
  location: LocationPoint;
  locationHistory: LocationPoint[];
}

export type ActiveTab = 'overview' | 'camera' | 'audio' | 'map' | 'gallery' | 'pairing';

export type RemoteCommandType =
  | 'start_camera'
  | 'stop_camera'
  | 'switch_camera'
  | 'take_snapshot'
  | 'start_video_recording'
  | 'stop_video_recording'
  | 'start_audio'
  | 'stop_audio'
  | 'start_audio_recording'
  | 'stop_audio_recording'
  | 'request_location';
