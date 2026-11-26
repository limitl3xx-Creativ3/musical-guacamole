/**
 * Cambridge Capture — Background service worker (Manifest V3, Firefox/Lemur).
 *
 * Firefox/Lemur does not support chrome.tabCapture. Instead we use
 * browser.tabs.captureVisibleTab() which captures the currently active tab.
 * Native messaging (AGY host) is NOT supported on Firefox for Android, so
 * native capture is gracefully unavailable on this platform.
 */

import { defineBackground } from 'wxt/utils/define-background';
import type { StateReplyMessage } from '@/lib/protocol';

const CONSENT_KEY = 'cambridge_consent';

type ConsentRecord = {
  granted: boolean;
  grantedAt: number | null;
  revokedAt: number | null;
};

/** Read persisted capture state from browser.storage.local. */
async function readPersistedState() {
  const result = (await browser.storage.local.get([
    CONSENT_KEY,
  ])) as Record<string, unknown>;
  const consent = result[CONSENT_KEY] as ConsentRecord | undefined;
  const granted = Boolean(consent?.granted);
  return {
    sessionId: null,
    isCapturing: false,
    sourceType: null,
    sourceId: null,
    streamId: null,
    stream: null,
    tabSnapshot: null,
    error: null,
    startedAt: null,
    consentGranted: granted, // consent is authoritative
  };
}

/** Respond to QUERY_STATE messages with the latest persisted state. */
async function handleQueryState(): Promise<StateReplyMessage> {
  const state = await readPersistedState();
  return { type: 'STATE_REPLY', state };
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    void browser.storage.local.set({
      [CONSENT_KEY]: {
        granted: false,
        grantedAt: null,
        revokedAt: null,
      },
    });
    console.log('[Cambridge Capture] installed', reason);
  });

  browser.runtime.onMessage.addListener((message) => {
    if (message.type === 'QUERY_STATE') {
      void handleQueryState();
      return true; // keep channel open for async response
    }
    return false;
  });
});
