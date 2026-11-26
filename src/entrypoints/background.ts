/**
 * Cambridge Capture — Background service worker (Manifest V3).
 *
 * Responsibilities:
 *   - Handle extension install lifecycle (seed consent record).
 *   - Serve capture-state queries from popup / content scripts via runtime
 *     messaging, reading consent + session state from chrome.storage.
 *   - Long-lived coordination (no MediaStreams live here — streams are owned
 *     by the popup context so they can bind to <video> for live preview).
 */

import { defineBackground } from 'wxt/utils/define-background';
import type { CaptureMessage, CaptureState, StateReplyMessage } from '@/lib/protocol';
import { STORAGE_KEYS } from '@/lib/protocol';

const CONSENT_KEY = STORAGE_KEYS.CONSENT;

type ConsentRecord = {
  granted: boolean;
  grantedAt: number | null;
  revokedAt: number | null;
};

/** Read persisted capture state from chrome.storage.local. */
async function readPersistedState(): Promise<CaptureState> {
  const result = (await chrome.storage.local.get([
    CONSENT_KEY,
    STORAGE_KEYS.STATE,
  ])) as Record<string, unknown>;
  const consent = result[CONSENT_KEY] as ConsentRecord | undefined;
  const granted = Boolean(consent?.granted);
  const persisted = result[STORAGE_KEYS.STATE] as
    | Partial<CaptureState>
    | undefined;
  return {
    sessionId: null,
    isCapturing: false,
    sourceType: null,
    sourceId: null,
    streamId: null,
    error: null,
    startedAt: null,
    ...persisted,
    consentGranted: granted, // consent is authoritative
    stream: null, // streams are never persisted across contexts
    nativeHandle: null, // native handles are host-side only
  };
}

/** Respond to QUERY_STATE messages with the latest persisted state. */
async function handleQueryState(): Promise<StateReplyMessage> {
  const state = await readPersistedState();
  return { type: 'STATE_REPLY', state };
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    void chrome.storage.local.set({
      [CONSENT_KEY]: {
        granted: false,
        grantedAt: null,
        revokedAt: null,
      },
    });
    console.log('[Cambridge Capture] installed', reason);
  });

  chrome.runtime.onMessage.addListener((message: CaptureMessage) => {
    if (message.type === 'QUERY_STATE') {
      void handleQueryState();
      return true; // keep channel open for async response
    }
    return false;
  });
});
