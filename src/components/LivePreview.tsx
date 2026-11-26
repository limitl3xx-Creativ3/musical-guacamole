/**
 * LivePreview — renders the active capture into the popup.
 *
 * Supports two capture types on Firefox/Lemur:
 *   - Camera: MediaStream bound to <video srcObject> (live video)
 *   - Tab: data URL snapshot from tabs.captureVisibleTab bound to  (still image)
 *
 * No stream or snapshot is fabricated: if none is active, a placeholder is
 * shown.
 */

import { useEffect, useRef } from 'react';
import { useCaptureStore } from '@/stores/capture';

export function LivePreview() {
  const { state, stopCapture } = useCaptureStore();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    const img = imgRef.current;

    if (state.stream) {
      // Camera: live video via MediaStream.
      if (video) {
        video.srcObject = state.stream;
        video.setAttribute('stream-id', state.streamId ?? '');
        video.style.display = 'block';
        video.play().catch(() => {
          // Autoplay may be blocked until user interaction; not fatal.
        });
      }
      if (img) {
        img.src = '';
        img.style.display = 'none';
      }
    } else if (state.tabSnapshot) {
      // Tab: still image snapshot via data URL.
      if (img) {
        img.src = state.tabSnapshot.dataUrl;
        img.setAttribute('snapshot-id', String(state.tabSnapshot.tabId));
        img.style.display = 'block';
      }
      if (video) {
        video.srcObject = null;
        video.style.display = 'none';
      }
    } else {
      if (video) {
        video.srcObject = null;
        video.style.display = 'none';
      }
      if (img) {
        img.src = '';
        img.style.display = 'none';
      }
    }

    return () => {
      if (video) video.srcObject = null;
      if (img) img.src = '';
    };
  }, [state.stream, state.streamId, state.tabSnapshot]);

  const isCamera = state.sourceType === 'camera';
  const isTab = state.sourceType === 'tab';

  return (
    <section className="panel glass preview-wrap">
      <h2>Live preview</h2>
      <div className="video-frame glass">
        {state.isCapturing && isCamera && state.stream ? (
          <>
            <div className="live-indicator">
              <span className="dot"></span>
              LIVE (camera)
            </div>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              stream-id={state.streamId ?? ''}
            />
          </>
        ) : state.isCapturing && isTab && state.tabSnapshot ? (
          <>
            <div className="live-indicator">
              <span className="dot"></span>
              TAB SNAPSHOT
            </div>
            <img ref={imgRef} snapshot-id={String(state.tabSnapshot.tabId)} />
          </>
        ) : (
          <div className="placeholder">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
            <div>No active capture</div>
            {state.error && (
              <div style={{ fontSize: '0.75rem', color: 'var(--error)' }}>
                {state.error.message}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="actions">
        <button
          className="btn btn-danger btn-icon"
          onClick={() => void stopCapture()}
          disabled={!state.isCapturing}
        >
          Stop capture
        </button>
      </div>
      <div className="actions" style={{ marginTop: 8 }}>
        <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0 }}>
          {isCamera
            ? 'Camera: live video stream (MediaStream)'
            : isTab
            ? 'Tab: still snapshot (Firefox captureVisibleTab)'
            : ''}
        </p>
      </div>
    </section>
  );
}
