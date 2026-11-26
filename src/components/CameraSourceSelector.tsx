/**
 * CameraSourceSelector — real camera device discovery.
 *
 * Calls navigator.mediaDevices.enumerateDevices() for genuine video input
 * devices. Nothing is fabricated: if enumeration fails or returns no devices,
 * that is reported honestly. Selecting a device stores it as the capture
 * source; actual camera access happens only after explicit consent + start.
 */

import { useEffect } from 'react';
import { useCaptureStore } from '@/stores/capture';

interface Props {
  selectedDeviceId: string | null;
  onSelect: (deviceId: string) => void;
}

export function CameraSourceSelector({
  selectedDeviceId,
  onSelect,
}: Props) {
  const {
    cameraSources,
    isEnumeratingCameras,
    state,
    clearError,
    enumerateCameraSources,
  } = useCaptureStore();
  const error = state.error;

  useEffect(() => {
    void enumerateCameraSources();
    return () => void clearError();
  }, [enumerateCameraSources, clearError]);

  return (
    <section className="panel glass">
      <h2>
        <span className="source-badge">camera</span>
        Camera source
      </h2>

      {isEnumeratingCameras ? (
        <div className="empty">
          <div className="placeholder">Discovering cameras…</div>
        </div>
      ) : cameraSources.length === 0 ? (
        <div className="empty">
          <div className="placeholder">
            {error?.code === 'enumeration_failed'
              ? 'Unable to enumerate cameras.'
              : 'No video input devices found.'}
          </div>
          <button
            className="btn btn-outline btn-icon"
            onClick={() => void enumerateCameraSources()}
          >
            ↻ Retry
          </button>
        </div>
      ) : (
        <div className="source-list">
          {cameraSources.map((src) => {
            const selected = src.deviceId === selectedDeviceId;
            return (
              <div
                key={src.deviceId}
                className={`source-item ${selected ? 'selected' : ''}`}
                onClick={() => onSelect(src.deviceId)}
              >
                <div className="source-info">
                  <div className="source-name">{src.label}</div>
                  <div className="source-meta">
                    {src.deviceId.slice(0, 12)}… • group {src.groupId.slice(
                      0,
                      8,
                    )}…
                  </div>
                </div>
                <div className="source-badge">{selected ? 'selected' : ''}</div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
