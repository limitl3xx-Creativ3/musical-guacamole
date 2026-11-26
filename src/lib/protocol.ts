/**
 * Shared TypeScript protocol definitions for Cambridge Capture.
 *
 * Firefox/Lemur edition. Defines the contract between the extension's popup
 * (React dashboard), background service worker, and content scripts. No
 * implementation details are assumed here — only the shape of data exchanged
 * across contexts.
 */

/** Kind of capture source. */
export type CaptureSourceType = 'tab' | 'camera';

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

/** Snapshot data returned by Firefox's tabs.captureVisibleTab (data URL). */
export interface TabSnapshot {
  dataUrl: string;
  tabId: number;
}

/** Runtime capture session state. */
export interface CaptureState {
  sessionId: string | null;
  isCapturing: boolean;
  sourceType: CaptureSourceType | null;
  sourceId: string | null; // tab id (as string) or camera device id
  streamId: string | null; // MediaStream.id when a stream is active (camera)
  stream: MediaStream | null; // the actual stream (popup context only, camera)
  tabSnapshot: TabSnapshot | null; // snapshot data (tab capture, Firefox)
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

/** Persisted consent record stored in browser.storage.local. */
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

export type CaptureMessage =
  | StartCaptureMessage
  | StopCaptureMessage
  | GrantConsentMessage
  | RevokeConsentMessage
  | QueryStateMessage
  | StateReplyMessage;

/** Keys used in browser.storage.local. */
export const STORAGE_KEYS = {
  CONSENT: 'cambridge_consent',
  STATE: 'cambridge_capture_state',
} as const;

/** Well-known error codes surfaced by the extension. */
export const CaptureErrorCode = {
  NO_CONSENT: 'no_consent',
  NO_SOURCE: 'no_source',
  ENUMERATION_FAILED: 'enumeration_failed',
  TAB_QUERY_FAILED: 'tab_query_failed',
  CAPTURE_FAILED: 'capture_failed',
  CAMERA_ACCESS_DENIED: 'camera_access_denied',
  STREAM_UNAVAILABLE: 'stream_unavailable',
  TAB_CAPTURE_UNSUPPORTED: 'tab_capture_unsupported',
  UNKNOWN: 'unknown',
} as const;

export type CaptureErrorCode =
  (typeof CaptureErrorCode)[keyof typeof CaptureErrorCode];

export interface CaptureError {
  code: CaptureErrorCode;
  message: string;
  source: 'tab' | 'camera' | 'system';
}
