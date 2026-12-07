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
  screenCaptureReady?: boolean;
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

export interface LiveDeviceSummary {
  id: string;
  name: string;
  model?: string;
  online: boolean;
  batteryLevel: number;
  isCharging: boolean;
  networkType: string;
  lastSeen: number;
}

export interface SyncedNotification {
  id: string;
  packageName: string;
  appName: string;
  title: string;
  text: string;
  timestamp: number;
  category?: string;
  isOngoing?: boolean;
}

export type CallType = 'incoming' | 'outgoing' | 'missed' | 'rejected';

export interface CallLogEntry {
  id: string;
  name: string;
  number: string;
  type: CallType;
  durationSec: number;
  timestamp: number;
}

export interface SmsMessageEntry {
  id: string;
  senderName: string;
  address: string;
  body: string;
  type: 'inbox' | 'sent';
  timestamp: number;
}

export interface ContactEntry {
  id: string;
  name: string;
  number: string;
}

export interface AppUsageEntry {
  packageName: string;
  appName: string;
  durationMs: number;
  lastTimeUsed: number;
}

export interface AppUsageSummary {
  updatedAt: number;
  totalDurationMs: number;
  apps: AppUsageEntry[];
}

export interface PhoneLinkSettings {
  consentAccepted: boolean;
  notificationSyncEnabled: boolean;
  callLogSyncEnabled: boolean;
  usageStatsSyncEnabled: boolean;
  notificationAccessGranted: boolean;
  callLogGranted: boolean;
  smsGranted?: boolean;
  contactsGranted?: boolean;
  usageStatsGranted: boolean;
  updatedAt: number;
}

export type ActiveTab =
  | 'overview'
  | 'notifications'
  | 'calls'
  | 'messages'
  | 'wellbeing'
  | 'camera'
  | 'audio'
  | 'map'
  | 'gallery'
  | 'pairing';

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
  | 'request_location'
  | 'sync_phone_link'
  | 'set_notification_sync'
  | 'clear_notifications'
  | 'take_screen_snapshot';
