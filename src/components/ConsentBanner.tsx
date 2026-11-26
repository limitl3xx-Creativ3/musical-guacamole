/**
 * ConsentBanner — explicit capture consent.
 *
 * Capture must never begin without the user explicitly granting consent.
 * This banner is the consent gate: it renders until grantConsent() is called,
 * and persists the decision to chrome.storage.local via the store.
 */

import { useEffect } from 'react';
import { useCaptureStore } from '@/stores/capture';

export function ConsentBanner() {
  const { state, grantConsent, revokeConsent, loadConsent } = useCaptureStore();
  const { consentGranted } = state;

  useEffect(() => {
    void loadConsent();
  }, [loadConsent]);

  if (consentGranted) return null;

  return (
    <section className="consent-banner glass">
      <p>
        Cambridge Capture requires your explicit consent before capturing any
        tab or camera stream. No media is accessed until you click "Grant
        consent" below. You can revoke consent at any time.
      </p>
      <div className="consent-actions">
        <button
          className="btn btn-primary flex-1"
          onClick={() => void grantConsent()}
        >
          Grant consent
        </button>
        <button
          className="btn btn-outline"
          onClick={() => void revokeConsent()}
          disabled
          title="Consent not yet granted"
        >
          Revoke consent
        </button>
      </div>
    </section>
  );
}
