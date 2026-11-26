/**
 * LivePreview — renders the active MediaStream into a <video> element and
 * reports native (AGY host) capture status.
 *
 * MediaStreams created by browser capture (tab/camera) are bound via srcObject.
 * Native captures owned by the AGY host have no MediaStream in the extension
 * context, so a status panel is shown instead.
 */

import type { JSX } from 'react';
import { useEffect, useRef } from 'react';
import { useCaptureStore } from '@/stores/capture';

export function LivePreview() {
  const { state, stopCapture, stopNativeCapture } = useCaptureStore();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (state.stream) {
      video.srcObject = state.stream;
      video.setAttribute('stream-id', state.streamId ?? '');
      video.play().catch(() => {
        // Autoplay may be blocked until user interaction; not fatal.
      });
    } else {
      video.srcObject = null;
      video.removeAttribute('stream-id');
    }

    return () => {
      video.srcObject = null;
    };
  }, [state.stream, state.streamId]);

  const isNative = state.sourceType === 'native';
  const handle = state.nativeHandle;

  let previewContent: JSX.Element | null = null;
  if (state.isCapturing && isNative && handle) {
    previewContent = (
      <>
        <div className="live-indicator">
          <span className="dot"></span>
          LIVE (AGY host)
        </div>
        <div className="placeholder" style={{ height: '100%' }}>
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
          <div>Native capture active — owned by AGY host</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Handle: {handle.captureId}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Source: {handle.sourceType} / {handle.sourceId}
          </div>
        </div>
      </>
    );
  } else if (state.isCapturing && state.stream) {
    previewContent = (
      <>
        <div className="live-indicator">
          <span className="dot"></span>
          LIVE
        </div>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          stream-id={state.streamId ?? ''}
        />
      </>
    );
  } else {
    previewContent = (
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
    );
  }

  return (
    <section className="panel glass preview-wrap">
      <h2>Live preview</h2>
      <div className="video-frame glass">{previewContent}</div>
      <div className="actions">
        <button
          className="btn btn-danger btn-icon"
          onClick={() => {
            if (isNative && handle) {
              void stopNativeCapture(handle.captureId);
            } else {
              void stopCapture();
            }
          }}
          disabled={!state.isCapturing}
        >
          Stop capture
        </button>
      </div>
    </section>
  );
}
