/**
 * NativeDeviceSelector — devices discovered via the AGY native host.
 *
 * Calls the AGY native host (platform drivers) via chrome.runtime.nativeMessage
 * to enumerate real capture devices on the host OS. Nothing is fabricated:
 * if the host is not installed or returns no devices, that is reported
 * honestly. Selecting a device stores it as the native capture source;
 * actual native capture happens only after explicit consent + start.
 */

import { useEffect } from 'react';
import { useCaptureStore } from '@/stores/capture';
import type { NativeDevice } from '@/lib/protocol';

interface Props {
  devices: NativeDevice[];
  isEnumerating: boolean;
  hostAvailable: boolean;
  selectedDeviceId: string | null;
  onSelect: (deviceId: string) => void;
  onDiscover: () => void;
}

export function NativeDeviceSelector({
  devices,
  isEnumerating,
  hostAvailable,
  selectedDeviceId,
  onSelect,
  onDiscover,
}: Props) {
  const { discoverNativeDevices, setNativeHostAvailable } = useCaptureStore();

  useEffect(() => {
    // Probe native host availability on mount (best-effort, non-fatal).
    void discoverNativeDevices();
    return () => {};
  }, [discoverNativeDevices]);

  if (!hostAvailable) {
    return (
      <section className="panel glass">
        <h2>
          <span className="source-badge">native</span>
          AGY platform drivers
        </h2>
        <div className="empty">
          <div className="placeholder">
            AGY native companion not installed. Native capture is unavailable.
          </div>
          <div className="actions" style={{ marginTop: 10 }}>
            <button
              className="btn btn-outline btn-icon"
              onClick={() => void onDiscover()}
              disabled={isEnumerating}
            >
              ↻ Retry discovery
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                if (typeof navigator !== 'undefined') {
                  navigator.clipboard.writeText(
                    'native-host/com.apollot3ch.agy.json',
                  );
                }
              }}
            >
              Copy host manifest path
            </button>
          </div>
        </div>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          Install the AGY native host ({HOST_NAME}) on your desktop machine,
          then reload the extension to enable native platform-driver capture.
        </p>
      </section>
    );
  }

  return (
    <section className="panel glass">
      <h2>
        <span className="source-badge">native</span>
        AGY platform devices
      </h2>

      {isEnumerating ? (
        <div className="empty">
          <div className="placeholder">Discovering native devices…</div>
        </div>
      ) : devices.length === 0 ? (
        <div className="empty">
          <div className="placeholder">
            No native capture devices found on the host.
          </div>
          <button
            className="btn btn-outline btn-icon"
            onClick={() => void onDiscover()}
            disabled={isEnumerating}
          >
            ↻ Retry
          </button>
        </div>
      ) : (
        <div className="source-list">
          {devices.map((dev) => {
            const selected = dev.deviceId === selectedDeviceId;
            return (
              <div
                key={dev.deviceId}
                className={`source-item ${selected ? 'selected' : ''}`}
                onClick={() => onSelect(dev.deviceId)}
              >
                <div className="source-info">
                  <div className="source-name">{dev.label}</div>
                  <div className="source-meta">
                    {dev.kind} • {dev.platform}
                    {dev.node ? ` • ${dev.node}` : ''}
                  </div>
                </div>
                <div className="source-badge">
                  {selected ? 'selected' : dev.kind}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

const HOST_NAME = 'com.apollot3ch.agy';
