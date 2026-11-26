/**
 * Tests for the Zustand capture store — Firefox/Lemur edition.
 *
 * Firefox extension APIs (browser.storage, browser.tabs) and the MediaDevices
 * API are mocked so the store logic can be exercised without a real browser
 * extension host. No camera/tab capture is faked as "available" — mocks only
 * provide the plumbing the store depends on; availability results come from
 * the mocks' return values.
 */

import { useCaptureStore } from '@/stores/capture';
import { CaptureErrorCode } from '@/lib/protocol';

// ---- browser.storage.local mock ----
const storage = new Map<string, unknown>();
const browserStorage = {
  local: {
    get: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      const result: Record<string, unknown> = {};
      for (const k of list) if (storage.has(k)) result[k] = storage.get(k);
      return result;
    },
    set: async (items: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(items)) storage.set(k, v);
    },
  },
};

// ---- browser.* mock ----
(globalThis as any).browser = {
  storage: browserStorage,
  tabs: {
    query: async () => [],
    captureVisibleTab: async () => 'data:image/png;base64,test',
  },
  runtime: { lastError: undefined },
};

// ---- MediaDevices mock ----
(globalThis as any).navigator.mediaDevices = {
  enumerateDevices: async () => [],
  getUserMedia: async () => ({
    id: 'test-stream-1',
    getTracks: () => [],
  }),
};

function getStore() {
  return useCaptureStore.getState();
}

describe('Capture store', () => {
  beforeEach(() => {
    storage.clear();
    useCaptureStore.setState({
      tabs: [],
      cameraSources: [],
      isLoadingTabs: false,
      isEnumeratingCameras: false,
      state: {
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
      },
    });
  });

  it('initializes with no consent and not capturing', () => {
    const s = getStore();
    expect(s.state.consentGranted).toBe(false);
    expect(s.state.isCapturing).toBe(false);
    expect(s.state.error).toBeNull();
  });

  it('grantConsent sets consentGranted and persists to storage', async () => {
    const store = useCaptureStore;
    await store.getState().grantConsent();
    const s = getStore();
    expect(s.state.consentGranted).toBe(true);
    const persisted = await browserStorage.local.get('cambridge_consent');
    expect((persisted as any)['cambridge_consent'].granted).toBe(true);
  });

  it('revokeConsent clears consent and stops capture', async () => {
    await useCaptureStore.getState().grantConsent();
    await useCaptureStore.getState().revokeConsent();
    const s = getStore();
    expect(s.state.consentGranted).toBe(false);
  });

  it('startCapture without consent throws NO_CONSENT and records error', async () => {
    await expect(
      useCaptureStore.getState().startCapture({
        sourceType: 'camera',
        sourceId: 'dev-1',
        consent: false,
      }),
    ).rejects.toMatchObject({ code: CaptureErrorCode.NO_CONSENT });
    const s = getStore();
    expect(s.state.error?.code).toBe(CaptureErrorCode.NO_CONSENT);
  });

  it('startCapture with consent + camera succeeds and sets capturing', async () => {
    await useCaptureStore.getState().grantConsent();
    await useCaptureStore.getState().startCapture({
      sourceType: 'camera',
      sourceId: 'dev-1',
      consent: true,
    });
    const s = getStore();
    expect(s.state.isCapturing).toBe(true);
    expect(s.state.sourceType).toBe('camera');
    expect(s.state.streamId).toBe('test-stream-1');
    expect(s.state.error).toBeNull();
  });

  it('stopCapture resets capturing state and releases stream', async () => {
    await useCaptureStore.getState().grantConsent();
    await useCaptureStore.getState().startCapture({
      sourceType: 'camera',
      sourceId: 'dev-1',
      consent: true,
    });
    await useCaptureStore.getState().stopCapture();
    const s = getStore();
    expect(s.state.isCapturing).toBe(false);
    expect(s.state.stream).toBeNull();
    expect(s.state.streamId).toBeNull();
  });

  it('setError and clearError toggle the error', () => {
    const err = {
      code: CaptureErrorCode.CAPTURE_FAILED,
      message: 'boom',
      source: 'system' as const,
    };
    useCaptureStore.getState().setError(err);
    expect(getStore().state.error).toEqual(err);
    useCaptureStore.getState().clearError();
    expect(getStore().state.error).toBeNull();
  });

  it('discoverTabs populates tabs from browser.tabs.query', async () => {
    (globalThis as any).browser.tabs.query = async () => [
      { id: 7, title: 'T', url: 'https://example.com', active: true },
    ];
    await useCaptureStore.getState().discoverTabs();
    expect(getStore().tabs).toHaveLength(1);
    expect(getStore().tabs[0].id).toBe(7);
  });
});
