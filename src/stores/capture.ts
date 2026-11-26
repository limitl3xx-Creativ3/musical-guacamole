/**
 * Zustand state management for Cambridge Capture.
 *
 * The store owns all in-memory capture state within the popup (React
 * dashboard) context. It is the single source of truth for:
 *   - discovered tabs and camera sources
   - discovered native devices (via AGY native host / platform drivers)
 *   - capture consent
 *   - the active MediaStream and its lifecycle
 *   - capture errors
 *
 * MediaStreams are created and released in the popup context only, so the
 * stream object can be bound directly to a <video> element for live preview.
 *
 * Consent is persisted to chrome.storage.local separately (see grantConsent /
 * revokeConsent) and loaded on mount via loadConsent().
 *
 * Native platform drivers (AGY host) are reached via
 * chrome.runtime.nativeMessage. The host is optional: if it is not
 * installed, native capture is simply unavailable and reported honestly.
 */

import { create } from 'zustand';
import type {
  CaptureState,
  CaptureRequest,
  CaptureSourceType,
  CameraSource,
  NativeCaptureHandle,
  NativeDevice,
  TabInfo,
} from '@/lib/protocol';
import {
  CaptureErrorCode,
  type CaptureError,
  AGY_HOST_NAME,
} from '@/lib/protocol';

export interface CaptureStore {
  // Discovered sources
  tabs: TabInfo[];
  cameraSources: CameraSource[];
  nativeDevices: NativeDevice[];
  isLoadingTabs: boolean;
  isEnumeratingCameras: boolean;
  isEnumeratingNativeDevices: boolean;
  nativeHostAvailable: boolean;

  // Capture state
  state: CaptureState;

  // Actions - discovery
  setTabs: (tabs: TabInfo[]) => void;
  setLoadingTabs: (loading: boolean) => void;
  setCameraSources: (sources: CameraSource[]) => void;
  setEnumeratingCameras: (enumerating: boolean) => void;
  setNativeDevices: (devices: NativeDevice[]) => void;
  setEnumeratingNativeDevices: (enumerating: boolean) => void;
  setNativeHostAvailable: (available: boolean) => void;
  discoverTabs: () => Promise<void>;
  enumerateCameraSources: () => Promise<void>;
  discoverNativeDevices: () => Promise<void>;

  // Actions - consent
  loadConsent: () => Promise<void>;
  grantConsent: () => Promise<void>;
  revokeConsent: () => Promise<void>;

  // Actions - capture lifecycle
  startCapture: (request: CaptureRequest) => Promise<void>;
  stopCapture: () => Promise<void>;
  startNativeCapture: (request: {
    sourceType: 'native' | 'camera' | 'desktop';
    sourceId: string;
    video: boolean;
    audio: boolean;
  }) => Promise<void>;
  stopNativeCapture: (captureId: string) => Promise<void>;
  getNativeStatus: () => Promise<void>;
  setError: (error: CaptureError | null) => void;
  clearError: () => void;
}

const initialState: CaptureState = {
  sessionId: null,
  isCapturing: false,
  sourceType: null,
  sourceId: null,
  streamId: null,
  stream: null,
  nativeHandle: null,
  consentGranted: false,
  error: null,
  startedAt: null,
};

const CONSENT_KEY = 'cambridge_consent';
const NATIVE_HOST_TIMEOUT_MS = 5000;

function newSessionId(): string {
  return `cambridge_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function makeError(
  code: CaptureErrorCode,
  message: string,
  source: CaptureError['source'],
): CaptureError {
  return { code, message, source };
}

/** Send a message to the AGY native host and await its reply. */
async function sendToNativeHost<T = any>(message: any): Promise<T> {
  if (
    typeof chrome === 'undefined' ||
    !chrome.runtime ||
    typeof chrome.runtime.sendNativeMessage !== 'function'
  ) {
    throw makeError(
      CaptureErrorCode.NATIVE_HOST_UNAVAILABLE,
      'Native messaging is not available in this context',
      'system',
    );
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
  }, NATIVE_HOST_TIMEOUT_MS);

  try {
    const response = await chrome.runtime.sendNativeMessage(AGY_HOST_NAME, message);
    clearTimeout(timer);
    if (timedOut) {
      throw makeError(
        CaptureErrorCode.NATIVE_HOST_ERROR,
        'AGY native host did not respond in time',
        'native',
      );
    }
    if (response && response.type === 'NATIVE_ERROR') {
      throw makeError(
        CaptureErrorCode.NATIVE_HOST_ERROR,
        response.payload?.message || 'Native host error',
        'native',
      );
    }
    return response;
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && (err as unknown as CaptureError).code) {
      throw err as unknown as CaptureError;
    }
    throw makeError(
      CaptureErrorCode.NATIVE_HOST_ERROR,
      err instanceof Error ? err.message : 'AGY native host not installed',
      'system',
    );
  }
}

export const useCaptureStore = create<CaptureStore>((set, get) => ({
  tabs: [],
  cameraSources: [],
  nativeDevices: [],
  isLoadingTabs: false,
  isEnumeratingCameras: false,
  isEnumeratingNativeDevices: false,
  nativeHostAvailable: false,
  state: initialState,

  setTabs: (tabs) => set({ tabs }),
  setLoadingTabs: (isLoadingTabs) => set({ isLoadingTabs }),
  setCameraSources: (cameraSources) => set({ cameraSources }),
  setEnumeratingCameras: (isEnumeratingCameras) =>
    set({ isEnumeratingCameras }),
  setNativeDevices: (nativeDevices) => set({ nativeDevices }),
  setEnumeratingNativeDevices: (isEnumeratingNativeDevices) =>
    set({ isEnumeratingNativeDevices }),
  setNativeHostAvailable: (nativeHostAvailable) =>
    set({ nativeHostAvailable }),

  discoverTabs: async () => {
    set({ isLoadingTabs: true, state: { ...get().state, error: null } });
    try {
      const tabs = (await chrome.tabs.query({})) as TabInfo[];
      set({
        tabs: tabs.map((t) => ({
          id: t.id!,
          title: t.title ?? '',
          url: t.url ?? '',
          favIconUrl: t.favIconUrl ?? null,
          active: t.active ?? false,
          audible: t.audible ?? undefined,
        })),
        isLoadingTabs: false,
      });
    } catch (err) {
      set({
        isLoadingTabs: false,
        state: {
          ...get().state,
          error: makeError(
            CaptureErrorCode.TAB_QUERY_FAILED,
            err instanceof Error ? err.message : 'Failed to query tabs',
            'system',
          ),
        },
      });
    }
  },

  enumerateCameraSources: async () => {
    set({
      isEnumeratingCameras: true,
      state: { ...get().state, error: null },
    });
    try {
      if (
        !navigator.mediaDevices ||
        !navigator.mediaDevices.enumerateDevices
      ) {
        throw new Error('enumerateDevices is not available in this context');
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter((d) => d.kind === 'videoinput');
      const sources: CameraSource[] = videoDevices.map((d) => ({
        deviceId: d.deviceId,
        label: d.label || 'Unnamed camera',
        groupId: d.groupId,
        facing: undefined, // not exposed by enumerateDevices; do not fabricate
      }));
      set({
        cameraSources: sources,
        isEnumeratingCameras: false,
      });
      if (sources.length === 0) {
        set({
          state: {
            ...get().state,
            error: makeError(
              CaptureErrorCode.STREAM_UNAVAILABLE,
              'No video input devices found',
              'camera',
            ),
          },
        });
      }
    } catch (err) {
      set({
        isEnumeratingCameras: false,
        state: {
          ...get().state,
          error: makeError(
            CaptureErrorCode.ENUMERATION_FAILED,
            err instanceof Error ? err.message : 'Failed to enumerate cameras',
            'camera',
          ),
        },
      });
    }
  },

  discoverNativeDevices: async () => {
    set({
      isEnumeratingNativeDevices: true,
      state: { ...get().state, error: null },
    });
    try {
      const devices: NativeDevice[] = await sendToNativeHost({
        type: 'NATIVE_ENUMERATE_DEVICES',
      });
      set({
        nativeDevices: devices,
        nativeHostAvailable: true,
        isEnumeratingNativeDevices: false,
      });
      if (devices.length === 0) {
        set({
          state: {
            ...get().state,
            error: makeError(
              CaptureErrorCode.STREAM_UNAVAILABLE,
              'No native capture devices found',
              'native',
            ),
          },
        });
      }
    } catch (err) {
      const known = err as CaptureError;
      set({
        isEnumeratingNativeDevices: false,
        nativeHostAvailable: false,
      });
      // If the host isn't installed, that's not a fatal store error; just
      // record it and continue. Native capture remains unavailable.
      if (known.code === CaptureErrorCode.NATIVE_HOST_UNAVAILABLE) {
        // Host not installed — surface gently.
        set({
          state: {
            ...get().state,
            error: makeError(
              CaptureErrorCode.NATIVE_HOST_UNAVAILABLE,
              known.message,
              'system',
            ),
          },
        });
      } else {
        set({
          state: {
            ...get().state,
            error: known,
          },
        });
      }
    }
  },

  loadConsent: async () => {
    try {
      const result = await chrome.storage.local.get(CONSENT_KEY);
      const record = result[CONSENT_KEY] as
        | { granted: boolean; grantedAt: number | null; revokedAt: number | null }
        | undefined;
      const granted = Boolean(record?.granted);
      set((s) => ({
        state: { ...s.state, consentGranted: granted },
      }));
    } catch {
      // Consent simply remains unset on failure.
    }
  },

  grantConsent: async () => {
    const record = {
      granted: true,
      grantedAt: Date.now(),
      revokedAt: null,
    };
    await chrome.storage.local.set({ [CONSENT_KEY]: record });
    set((s) => ({
      state: { ...s.state, consentGranted: true, error: null },
    }));
  },

  revokeConsent: async () => {
    const record = {
      granted: false,
      grantedAt: null,
      revokedAt: Date.now(),
    };
    await chrome.storage.local.set({ [CONSENT_KEY]: record });
    set((s) => ({
      state: { ...s.state, consentGranted: false },
    }));
    // Stop any active capture when consent is revoked.
    if (get().state.isCapturing) {
      await get().stopCapture();
    }
    const nativeHandle = get().state.nativeHandle;
    if (nativeHandle) {
      await get().stopNativeCapture(nativeHandle.captureId);
    }
  },

  startCapture: async (request: CaptureRequest) => {
    const { state } = get();

    if (!request.consent || !state.consentGranted) {
      const err = makeError(
        CaptureErrorCode.NO_CONSENT,
        'Explicit capture consent is required before starting',
        'system',
      );
      set({ state: { ...state, error: err } });
      throw err;
    }

    if (!request.sourceId) {
      const err = makeError(
        CaptureErrorCode.NO_SOURCE,
        'No capture source selected',
        'system',
      );
      set({ state: { ...state, error: err } });
      throw err;
    }

    // Release any existing stream (stop its tracks) before starting a new one.
    const prevStream = state.stream;
    if (prevStream) {
      prevStream.getTracks().forEach((track) => track.stop());
    }
    const prevStreamId = state.streamId;
    if (prevStreamId) {
      const prevEl = document.querySelector(
        `video[stream-id="${prevStreamId}"]`,
      ) as HTMLVideoElement | null;
      if (prevEl) {
        prevEl.srcObject = null;
      }
    }
    // Stop any previous native capture.
    const prevNative = state.nativeHandle;
    if (prevNative) {
      try {
        await sendToNativeHost({
          type: 'NATIVE_STOP_CAPTURE',
          payload: { captureId: prevNative.captureId },
        });
      } catch {
        // ignore; best-effort cleanup
      }
    }

    try {
      let stream: MediaStream;

      if (request.sourceType === 'camera') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: request.sourceId } },
          audio: false,
        });
      } else {
        const tabId = Number(request.sourceId);
        if (!Number.isFinite(tabId)) {
          throw new Error('Invalid tab id');
        }
        stream = await new Promise<MediaStream>((resolve, reject) => {
          chrome.tabCapture.capture(
            { audio: false, video: true },
            (s) => {
              if (chrome.runtime.lastError || !s) {
                reject(
                  new Error(
                    chrome.runtime.lastError?.message ||
                      'Tab capture failed',
                  ),
                );
              } else {
                resolve(s);
              }
            },
          );
        });
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (activeTab?.id) {
          request.sourceId = String(activeTab.id);
        }
      }

      if (!stream) {
        throw new Error('Capture returned no stream');
      }

      const sessionId = newSessionId();
      set({
        state: {
          sessionId,
          isCapturing: true,
          sourceType: request.sourceType,
          sourceId: request.sourceId,
          streamId: stream.id,
          stream,
          nativeHandle: null,
          consentGranted: true,
          error: null,
          startedAt: Date.now(),
        },
      });
    } catch (err) {
      const isCamera = request.sourceType === 'camera';
      let code: CaptureErrorCode = CaptureErrorCode.CAPTURE_FAILED;
      let msg = err instanceof Error ? err.message : 'Capture failed';
      if (isCamera && /permission|notallowed|denied/i.test(msg)) {
        code = CaptureErrorCode.CAMERA_ACCESS_DENIED;
      }
      const error = makeError(code, msg, isCamera ? 'camera' : 'tab');
      set({ state: { ...get().state, error } });
      throw error;
    }
  },

  stopCapture: async () => {
    const { state } = get();
    if (state.stream) {
      state.stream.getTracks().forEach((track) => track.stop());
    }
    const el = document.querySelector(
      `video[stream-id="${state.streamId ?? ''}"]`,
    ) as HTMLVideoElement | null;
    if (el) {
      el.srcObject = null;
    }
    set({
      state: {
        ...state,
        isCapturing: false,
        sessionId: null,
        sourceType: null,
        sourceId: null,
        streamId: null,
        stream: null,
        startedAt: null,
      },
    });
  },

  startNativeCapture: async (request) => {
    const { state } = get();

    if (!state.consentGranted) {
      const err = makeError(
        CaptureErrorCode.NO_CONSENT,
        'Explicit capture consent is required before starting',
        'system',
      );
      set({ state: { ...state, error: err } });
      throw err;
    }

    if (!request.sourceId) {
      const err = makeError(
        CaptureErrorCode.NO_SOURCE,
        'No native capture source selected',
        'system',
      );
      set({ state: { ...state, error: err } });
      throw err;
    }

    try {
      const handle: NativeCaptureHandle = await sendToNativeHost({
        type: 'NATIVE_START_CAPTURE',
        payload: {
          sourceType: request.sourceType,
          sourceId: request.sourceId,
          video: request.video,
          audio: request.audio,
        },
      });

      const sessionId = newSessionId();
      set({
        state: {
          sessionId,
          isCapturing: true,
          sourceType: 'native',
          sourceId: request.sourceId,
          streamId: null,
          stream: null,
          nativeHandle: handle,
          consentGranted: true,
          error: null,
          startedAt: Date.now(),
        },
      });
    } catch (err) {
      const error = err instanceof Error ? err : makeError(
        CaptureErrorCode.CAPTURE_FAILED,
        'Native capture failed',
        'native',
      );
      if (!((error as CaptureError).code)) {
        // ensure a code
      }
      set({ state: { ...get().state, error: error as CaptureError } });
      throw error;
    }
  },

  stopNativeCapture: async (captureId: string) => {
    try {
      await sendToNativeHost({
        type: 'NATIVE_STOP_CAPTURE',
        payload: { captureId },
      });
    } catch {
      // ignore errors; cleanup is best-effort
    }
    const { state } = get();
    if (state.nativeHandle?.captureId === captureId) {
      set({
        state: {
          ...state,
          isCapturing: false,
          sessionId: null,
          sourceType: null,
          sourceId: null,
          streamId: null,
          stream: null,
          nativeHandle: null,
          startedAt: null,
        },
      });
    }
  },

  getNativeStatus: async () => {
    try {
      const status = await sendToNativeHost({
        type: 'NATIVE_GET_STATUS',
      });
      set({ nativeHostAvailable: true });
      if (status.active && status.captures.length > 0) {
        const [capture] = status.captures;
        set((s) => ({
          state: {
            ...s.state,
            nativeHandle: capture,
            isCapturing: true,
            sourceType: capture.sourceType as CaptureSourceType,
            sourceId: capture.sourceId,
          },
        }));
      } else {
        set({ nativeHostAvailable: true });
      }
    } catch {
      set({ nativeHostAvailable: false });
    }
  },

  setError: (error) => set({ state: { ...get().state, error } }),
  clearError: () => set({ state: { ...get().state, error: null } }),
}));
