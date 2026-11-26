/**
 * Dashboard — top-level React UI for Cambridge Capture (Firefox/Lemur).
 *
 * Layout:
 *   - ConsentBanner (gate — capture is disabled until consent is granted)
 *   - Left column: Tab discovery + Camera source selector
 *   - Right column: Live preview
 *   - Bottom: Start / stop capture controls + error banner
 *
 * Mobile-first: touch-friendly buttons, stacked layout on small screens,
 * responsive grid on desktop.
 */

import { useState } from 'react';
import { useCaptureStore } from '@/stores/capture';
import { ConsentBanner } from './ConsentBanner';
import { CameraSourceSelector } from './CameraSourceSelector';
import { TabDiscovery } from './TabDiscovery';
import { LivePreview } from './LivePreview';

export function Dashboard() {
  const {
    state,
    clearError,
    startCapture,
    stopCapture,
    cameraSources,
    tabs,
  } = useCaptureStore();
  const { error } = state;

  const [selectedTabId, setSelectedTabId] = useState<number | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [captureMode, setCaptureMode] = useState<'tab' | 'camera' | null>(
    null,
  );

  const isCameraSelected = selectedDeviceId !== null;
  const isTabSelected = selectedTabId !== null;
  const canStart =
    state.consentGranted &&
    !state.isCapturing &&
    captureMode !== null &&
    ((captureMode === 'camera' && isCameraSelected) ||
      (captureMode === 'tab' && isTabSelected));

  const handleStart = async () => {
    if (!captureMode) return;
    let sourceId: string;
    if (captureMode === 'camera') {
      if (!selectedDeviceId) return;
      sourceId = selectedDeviceId;
    } else {
      if (!selectedTabId) return;
      sourceId = String(selectedTabId);
    }
    try {
      await startCapture({
        sourceType: captureMode,
        sourceId,
        consent: true,
      });
    } catch {
      // startCapture already records the error in state.
    }
  };

  return (
    <main className="dashboard">
      <header className="header">
        <div className="brand">
          <div className="brand-mark">C</div>
          <div>
            <h1>Cambridge Capture</h1>
            <span>Camera &amp; tab capture</span>
          </div>
        </div>
        <div className="status-row">
          <span className="status-pill">
            <span className={`dot ${state.isCapturing ? 'on' : 'off'}`}></span>
            {state.isCapturing ? 'Capturing' : 'Idle'}
          </span>
          <span className="status-pill">
            <span className={`dot ${state.consentGranted ? 'on' : 'off'}`}></span>
            {state.consentGranted ? 'Consent granted' : 'Consent required'}
          </span>
        </div>
      </header>

      <ConsentBanner />

      {!state.consentGranted && (
        <div className="empty" style={{ gridColumn: '1 / -1' }}>
          <div className="placeholder">
            Grant consent above to enable capture.
          </div>
        </div>
      )}

      <div className="main">
        <div className="panel glass" style={{ display: 'contents' }}>
          <TabDiscovery
            selectedTabId={selectedTabId}
            onSelect={(id: number) => {
              setSelectedTabId(id);
            }}
          />
        </div>
        <div className="panel glass" style={{ display: 'contents' }}>
          <CameraSourceSelector
            selectedDeviceId={selectedDeviceId}
            onSelect={(id) => setSelectedDeviceId(id)}
          />
        </div>
        <LivePreview />
      </div>

      <div className="controls glass">
        <div className="control-row" style={{ gap: 8 }}>
          <button
            className={`btn ${
              captureMode === 'tab' ? 'btn-primary' : 'btn-outline'
            } flex-1`}
            disabled={state.isCapturing}
            onClick={() => setCaptureMode('tab')}
          >
            Capture tab (snapshot)
          </button>
          <button
            className={`btn ${
              captureMode === 'camera' ? 'btn-primary' : 'btn-outline'
            } flex-1`}
            disabled={state.isCapturing}
            onClick={() => setCaptureMode('camera')}
          >
            Capture camera (live)
          </button>
        </div>

        <div className="control-row" style={{ marginTop: 8 }}>
          <button
            className="btn btn-primary flex-1"
            disabled={!canStart || state.isCapturing}
            onClick={() => void handleStart()}
          >
            {state.isCapturing ? 'Capturing…' : 'Start capture'}
          </button>
          <button
            className="btn btn-outline flex-1"
            disabled={!state.isCapturing}
            onClick={() => void stopCapture()}
          >
            Stop
          </button>
        </div>

        <div className="control-row">
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Source:&nbsp;
            <strong>
              {state.sourceType === 'camera'
                ? `camera (${cameraSources.find((c) => c.deviceId === state.sourceId)?.label || state.sourceId})`
                : state.sourceType === 'tab'
                ? `tab ${state.sourceId}`
                : captureMode
                ? `ready: ${captureMode}`
                : 'none'}
            </strong>
          </label>
        </div>
      </div>

      {error && (
        <div className="error-banner glass">
          <span className="code">{error.code}</span>
          {error.message}
          <button
            className="btn btn-outline btn-icon"
            onClick={() => void clearError()}
            style={{ padding: 6, fontSize: '0.75rem' }}
          >
            dismiss
          </button>
        </div>
      )}
    </main>
  );
}
