/**
 * Zustand state management for Cambridge Capture — Firefox/Lemur edition.
 *
 * The store owns all in-memory capture state within the popup (React
 * dashboard) context. It is the single source of truth for:
 *   - discovered tabs
 *   - discovered camera sources
 *   - capture consent
 *   - the active MediaStream (camera) or tab snapshot (tab capture)
 *   - capture errors
 *
 * Firefox/Lemur notes:
 *   - chrome.tabCapture is NOT available. We use browser.tabs.captureVisibleTab()
 *     which captures the currently active tab and returns a data URL image.
 *   - Native messaging (AGY host) is NOT supported on Firefox for Android.
 *   - navigator.mediaDevices.getUserMedia() works for camera access.
 *
 * MediaStreams (camera) and tab snapshots are created in the popup context
 * only, so they can be bound directly to <video> /  elements for preview.
 *
 * Consent is persisted to browser.storage.local separately and loaded on
 * mount via loadConsent().
 */

import { create } from 'zustand';
import type {
  CaptureState,
  CaptureRequest,
  CaptureSourceType,
  CameraSource,
  TabInfo,
  TabSnapshot,
} from '@/lib/protocol';
import {
  CaptureErrorCode,
  type CaptureError,
} from '@/lib/protocol';

export interface CaptureStore {
  // Discovered sources
  tabs: TabInfo[];
  cameraSources: CameraSource[];
  isLoadingTabs: boolean;
  isEnumeratingCameras: boolean;

  // Capture state
  state: CaptureState;

  // Actions - discovery
  setTabs: (tabs: TabInfo[]) => void;
  setLoadingTabs: (loading: boolean) => void;
  setCameraSources: (sources: CameraSource[]) => void;
  setEnumeratingCameras: (enumerating: boolean) => void;
  discoverTabs: () => Promise<void>;
  enumerateCameraSources: () => Promise<void>;

  // Actions - consent
  loadConsent: () => Promise<void>;
  grantConsent: () => Promise<void>;
  revokeConsent: () => Promise<void>;

  // Actions - capture lifecycle
  startCapture: (request: CaptureRequest) => Promise<void>;
  stopCapture: () => Promise<void>;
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
  tabSnapshot: null,
  consentGranted: false,
  error: null,
  startedAt: null,
};

const CONSENT_KEY = 'cambridge_consent';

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

export const useCaptureStore = create<CaptureStore>((set, get) => ({
  tabs: [],
  cameraSources: [],
  isLoadingTabs: false,
  isEnumeratingCameras: false,
  state: initialState,

  setTabs: (tabs) => set({ tabs }),
  setLoadingTabs: (isLoadingTabs) => set({ isLoadingTabs }),
  setCameraSources: (cameraSources) => set({ cameraSources }),
  setEnumeratingCameras: (isEnumeratingCameras) =>
    set({ isEnumeratingCameras }),

  discoverTabs: async () => {
    set({ isLoadingTabs: true, state: { ...get().state, error: null } });
    try {
      const tabs = (await browser.tabs.query({})) as TabInfo[];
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
      // Real device discovery — no fabricated availability.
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

  loadConsent: async () => {
    try {
      const result = await browser.storage.local.get(CONSENT_KEY);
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
    await browser.storage.local.set({ [CONSENT_KEY]: record });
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
    await browser.storage.local.set({ [CONSENT_KEY]: record });
    set((s) => ({
      state: { ...s.state, consentGranted: false },
    }));
    // Stop any active capture when consent is revoked.
    if (get().state.isCapturing) {
      await get().stopCapture();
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

    // Release any existing stream / snapshot before starting a new one.
    const prevStream = state.stream;
    if (prevStream) {
      prevStream.getTracks().forEach((track) => track.stop());
    }

    try {
      if (request.sourceType === 'camera') {
        // Real camera access — the browser handles the user permission prompt.
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: request.sourceId } },
          audio: false,
        });

        if (!stream) {
          throw new Error('Capture returned no stream');
        }

        const sessionId = newSessionId();
        set({
          state: {
            sessionId,
            isCapturing: true,
            sourceType: 'camera',
            sourceId: request.sourceId,
            streamId: stream.id,
            stream,
            tabSnapshot: null,
            consentGranted: true,
            error: null,
            startedAt: Date.now(),
          },
        });
      } else {
        // Tab capture via Firefox API: captureVisibleTab captures the
        // currently active tab and returns a data URL image (snapshot).
        // This is the Firefox equivalent of chrome.tabCapture.capture().
        const [activeTab] = await browser.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!activeTab || !activeTab.id) {
          throw new Error('No active tab to capture');
        }

        const dataUrl = await new Promise<string>((resolve, reject) => {
          browser.tabs.captureVisibleTab(
            { format: 'png' },
            (result) => {
              if (browser.runtime.lastError || !result) {
                reject(
                  new Error(
                    browser.runtime.lastError?.message ||
                      'Tab capture failed',
                  ),
                );
              } else {
                resolve(result);
              }
            },
          );
        });

        const snapshot: TabSnapshot = { dataUrl, tabId: activeTab.id };
        const sessionId = newSessionId();
        set({
          state: {
            sessionId,
            isCapturing: true,
            sourceType: 'tab',
            sourceId: String(activeTab.id),
            streamId: null,
            stream: null,
            tabSnapshot: snapshot,
            consentGranted: true,
            error: null,
            startedAt: Date.now(),
          },
        });
      }
    } catch (err) {
      const isCamera = request.sourceType === 'camera';
      let code: CaptureErrorCode = CaptureErrorCode.CAPTURE_FAILED;
      let msg = err instanceof Error ? err.message : 'Capture failed';
      if (isCamera && /permission|notallowed|denied/i.test(msg)) {
        code = CaptureErrorCode.CAMERA_ACCESS_DENIED;
      } else if (!isCamera && /capture|unsupported|not implemented/i.test(msg)) {
        code = CaptureErrorCode.TAB_CAPTURE_UNSUPPORTED;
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
    const videoEl = document.querySelector(
      `video[stream-id="${state.streamId ?? ''}"]`,
    ) as HTMLVideoElement | null;
    if (videoEl) {
      videoEl.srcObject = null;
    }
    const imgEl = document.querySelector(
      `img[snapshot-id="${state.tabSnapshot?.tabId}"]`,
    ) as HTMLImageElement | null;
    if (imgEl) {
      imgEl.removeAttribute('src');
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
        tabSnapshot: null,
        startedAt: null,
      },
    });
  },

  setError: (error) => set({ state: { ...get().state, error } }),
  clearError: () => set({ state: { ...get().state, error: null } }),
}));
