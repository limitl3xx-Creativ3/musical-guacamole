/**
 * Dashboard — top-level React UI for Cambridge Capture.
 *
 * Layout:
 *   - ConsentBanner (gate — capture is disabled until consent is granted)
 *   - Left column: Tab discovery + Camera source selector + Native device selector
 *   - Right column: Live preview
 *   - Bottom: Start / stop capture controls + error banner
 */

import { useState } from 'react';
import { useCaptureStore } from '@/stores/capture';
import { ConsentBanner } from './ConsentBanner';
import { CameraSourceSelector } from './CameraSourceSelector';
import { TabDiscovery } from './TabDiscovery';
import { NativeDeviceSelector } from './NativeDeviceSelector';
import { LivePreview } from './LivePreview';

export function Dashboard() {
  const {
    state,
    clearError,
    startCapture,
    stopCapture,
    startNativeCapture,
    stopNativeCapture,
    cameraSources,
    tabs,
    nativeDevices,
    nativeHostAvailable,
    isEnumeratingNativeDevices,
    discoverNativeDevices,
  } = useCaptureStore();
  const { error } = state;

  const [selectedTabId, setSelectedTabId] = useState<number | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [selectedNativeDeviceId, setSelectedNativeDeviceId] =
    useState<string | null>(null);
  const [captureMode, setCaptureMode] = useState<'tab' | 'camera' | 'native' | null>(
    null,
  );

  const isCameraSelected = selectedDeviceId !== null;
  const isTabSelected = selectedTabId !== null;
  const isNativeSelected = selectedNativeDeviceId !== null;
  const canStart =
    state.consentGranted &&
    !state.isCapturing &&
    captureMode !== null &&
    ((captureMode === 'camera' && isCameraSelected) ||
      (captureMode === 'tab' && isTabSelected) ||
      (captureMode === 'native' && isNativeSelected && nativeHostAvailable));

  const handleStart = async () => {
    if (!captureMode) return;
    if (captureMode === 'native') {
      const device = nativeDevices.find((d) => d.deviceId === selectedNativeDeviceId);
      if (!device) return;
      try {
        await startNativeCapture({
          sourceType: device.kind === 'videoinput' ? 'camera' : 'desktop',
          sourceId: device.deviceId,
          video: device.kind === 'videoinput',
          audio: device.kind === 'audioinput',
        });
      } catch {
        // startNativeCapture already records the error in state.
      }
      return;
    }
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
            <span>Camera, tab &amp; native capture</span>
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
          <span className="status-pill">
            <span className={`dot ${nativeHostAvailable ? 'on' : 'off'}`}></span>
            {nativeHostAvailable ? 'AGY host ready' : 'AGY host offline'}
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
        <div className="panel glass" style={{ display: 'contents' }}>
          <NativeDeviceSelector
            devices={nativeDevices}
            isEnumerating={isEnumeratingNativeDevices}
            hostAvailable={nativeHostAvailable}
            selectedDeviceId={selectedNativeDeviceId}
            onSelect={(id) => setSelectedNativeDeviceId(id)}
            onDiscover={() => void discoverNativeDevices()}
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
            Capture tab
          </button>
          <button
            className={`btn ${
              captureMode === 'camera' ? 'btn-primary' : 'btn-outline'
            } flex-1`}
            disabled={state.isCapturing}
            onClick={() => setCaptureMode('camera')}
          >
            Capture camera
          </button>
          <button
            className={`btn ${
              captureMode === 'native' ? 'btn-primary' : 'btn-outline'
            } flex-1`}
            disabled={state.isCapturing || !nativeHostAvailable}
            onClick={() => setCaptureMode('native')}
          >
            Capture native (AGY)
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
            onClick={() => {
              if (state.sourceType === 'native' && state.nativeHandle) {
                void stopNativeCapture(state.nativeHandle.captureId);
              } else {
                void stopCapture();
              }
            }}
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
                : state.sourceType === 'native'
                ? `native (${nativeDevices.find((d) => d.deviceId === state.sourceId)?.label || state.sourceId})`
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
