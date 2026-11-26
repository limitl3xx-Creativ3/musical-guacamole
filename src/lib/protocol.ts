/**
 * Shared TypeScript protocol definitions for Cambridge Capture.
 *
 * These types define the contract between the extension's popup (React
 * dashboard), background service worker, content scripts, and the AGY
 * native companion host. No implementation details are assumed here —
 * only the shape of data exchanged across contexts.
 */

/** Kind of capture source. */
export type CaptureSourceType = 'tab' | 'camera' | 'native';

/** Describes a browser tab eligible for capture. */
export interface TabInfo {
  id: number;
  title: string;
  url: string;
  favIconUrl?: string | null;
  active: boolean;
  audible?: boolean;
}

/** Describes a real camera/video input device discovered via enumerateDevices. */
export interface CameraSource {
  deviceId: string;
  label: string;
  facing?: 'user' | 'environment' | 'left' | 'right' | null;
  groupId: string;
}

/** Describes a real capture device discovered via the AGY native host. */
export interface NativeDevice {
  deviceId: string;
  label: string;
  kind: 'videoinput' | 'audioinput';
  facing?: 'user' | 'environment' | 'left' | 'right' | null;
  platform: 'linux' | 'darwin' | 'windows' | 'unknown';
  node?: string | null;
}

/** Handle returned by the AGY native host for an active native capture. */
export interface NativeCaptureHandle {
  captureId: string;
  status: string;
  sourceType: CaptureSourceType;
  sourceId: string;
}

/** Runtime capture session state. */
export interface CaptureState {
  sessionId: string | null;
  isCapturing: boolean;
  sourceType: CaptureSourceType | null;
  sourceId: string | null; // tab id, camera device id, or native capture handle id
  streamId: string | null; // MediaStream.id when a stream is active
  stream: MediaStream | null; // the actual stream (popup context only)
  nativeHandle: NativeCaptureHandle | null; // AGY native capture handle
  consentGranted: boolean;
  error: CaptureError | null;
  startedAt: number | null;
}

/** Request to begin a capture session. */
export interface CaptureRequest {
  sourceType: CaptureSourceType;
  sourceId: string;
  consent: boolean;
}

/** Response to a capture request. */
export interface CaptureResponse {
  ok: boolean;
  streamId?: string | null;
  error?: string | null;
}

/** Persisted consent record stored in chrome.storage.local. */
export interface ConsentRecord {
  granted: boolean;
  grantedAt: number | null;
  revokedAt: number | null;
}

/** Discriminated messages passed between extension contexts. */
export interface StartCaptureMessage {
  type: 'START_CAPTURE';
  payload: CaptureRequest;
}
export interface StopCaptureMessage {
  type: 'STOP_CAPTURE';
}
export interface GrantConsentMessage {
  type: 'GRANT_CONSENT';
}
export interface RevokeConsentMessage {
  type: 'REVOKE_CONSENT';
}
export interface QueryStateMessage {
  type: 'QUERY_STATE';
}
export interface StateReplyMessage {
  type: 'STATE_REPLY';
  state: CaptureState;
}

/** Messages passed between the extension and the AGY native host. */
export interface NativeEnumerateDevicesMessage {
  type: 'NATIVE_ENUMERATE_DEVICES';
}
export interface NativeStartCaptureMessage {
  type: 'NATIVE_START_CAPTURE';
  payload: {
    sourceType: 'native' | 'camera' | 'desktop';
    sourceId: string;
    video: boolean;
    audio: boolean;
  };
}
export interface NativeStopCaptureMessage {
  type: 'NATIVE_STOP_CAPTURE';
  payload: {
    captureId: string;
  };
}
export interface NativeGetStatusMessage {
  type: 'NATIVE_GET_STATUS';
}
export interface NativeDevicesReplyMessage {
  type: 'NATIVE_DEVICES_REPLY';
  payload: {
    devices: NativeDevice[];
  };
}
export interface NativeCaptureStartedReplyMessage {
  type: 'NATIVE_CAPTURE_STARTED';
  payload: NativeCaptureHandle;
}
export interface NativeCaptureStoppedReplyMessage {
  type: 'NATIVE_CAPTURE_STOPPED';
  payload: {
    captureId: string;
    status: string;
  };
}
export interface NativeStatusReplyMessage {
  type: 'NATIVE_STATUS_REPLY';
  payload: {
    active: boolean;
    captures: NativeCaptureHandle[];
  };
}
export interface NativeErrorMessage {
  type: 'NATIVE_ERROR';
  payload: {
    code: string;
    message: string;
  };
}

export type CaptureMessage =
  | StartCaptureMessage
  | StopCaptureMessage
  | GrantConsentMessage
  | RevokeConsentMessage
  | QueryStateMessage
  | StateReplyMessage;

export type NativeMessage =
  | NativeEnumerateDevicesMessage
  | NativeStartCaptureMessage
  | NativeStopCaptureMessage
  | NativeGetStatusMessage
  | NativeDevicesReplyMessage
  | NativeCaptureStartedReplyMessage
  | NativeCaptureStoppedReplyMessage
  | NativeStatusReplyMessage
  | NativeErrorMessage;

/** Keys used in chrome.storage.local. */
export const STORAGE_KEYS = {
  CONSENT: 'cambridge_consent',
  STATE: 'cambridge_capture_state',
} as const;

/** AGY native messaging host name. */
export const AGY_HOST_NAME = 'com.apollot3ch.agy';

/** Well-known error codes surfaced by the extension. */
export const CaptureErrorCode = {
  NO_CONSENT: 'no_consent',
  NO_SOURCE: 'no_source',
  ENUMERATION_FAILED: 'enumeration_failed',
  TAB_QUERY_FAILED: 'tab_query_failed',
  CAPTURE_FAILED: 'capture_failed',
  CAMERA_ACCESS_DENIED: 'camera_access_denied',
  STREAM_UNAVAILABLE: 'stream_unavailable',
  NATIVE_HOST_UNAVAILABLE: 'native_host_unavailable',
  NATIVE_HOST_ERROR: 'native_host_error',
  UNKNOWN: 'unknown',
} as const;

export type CaptureErrorCode =
  (typeof CaptureErrorCode)[keyof typeof CaptureErrorCode];

export interface CaptureError {
  code: CaptureErrorCode;
  message: string;
  source: 'tab' | 'camera' | 'native' | 'system';
}
