/**
 * LivePreview — renders the active MediaStream into a <video> element.
 *
 * The MediaStream is created in the popup context by the capture store and
 * held directly in Zustand state (not serialized). It is bound here via a DOM
 * ref using srcObject. No stream is fabricated: if none is active, a
 * placeholder is shown.
 */

import { useEffect, useRef } from 'react';
import { useCaptureStore } from '@/stores/capture';

export function LivePreview() {
  const { state, stopCapture } = useCaptureStore();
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

  return (
    <section className="panel glass preview-wrap">
      <h2>Live preview</h2>
      <div className="video-frame glass">
        {state.isCapturing && state.stream ? (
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
    </section>
  );
}
