/**
 * Tests for the shared TypeScript protocol definitions.
 *
 * These validate runtime error/message helpers imported from
 * @/lib/protocol. Type-level correctness is enforced by `bun run lint`
 * (tsc --noEmit).
 */

import {
  CaptureErrorCode,
  type CaptureError,
  type CaptureRequest,
  type TabInfo,
  type CameraSource,
  STORAGE_KEYS,
} from '@/lib/protocol';
import { makeError } from '@/stores/capture';

describe('Cambridge protocol', () => {
  it('defines all expected error codes', () => {
    expect(CaptureErrorCode.NO_CONSENT).toBe('no_consent');
    expect(CaptureErrorCode.NO_SOURCE).toBe('no_source');
    expect(CaptureErrorCode.ENUMERATION_FAILED).toBe('enumeration_failed');
    expect(CaptureErrorCode.TAB_QUERY_FAILED).toBe('tab_query_failed');
    expect(CaptureErrorCode.CAPTURE_FAILED).toBe('capture_failed');
    expect(CaptureErrorCode.CAMERA_ACCESS_DENIED).toBe('camera_access_denied');
    expect(CaptureErrorCode.STREAM_UNAVAILABLE).toBe('stream_unavailable');
    expect(CaptureErrorCode.UNKNOWN).toBe('unknown');
  });

  it('exposes storage keys', () => {
    expect(STORAGE_KEYS.CONSENT).toBe('cambridge_consent');
    expect(STORAGE_KEYS.STATE).toBe('cambridge_capture_state');
  });

  it('makeError builds a CaptureError with code/message/source', () => {
    const err: CaptureError = makeError(
      CaptureErrorCode.CAMERA_ACCESS_DENIED,
      'User denied camera access',
      'camera',
    );
    expect(err.code).toBe(CaptureErrorCode.CAMERA_ACCESS_DENIED);
    expect(err.message).toBe('User denied camera access');
    expect(err.source).toBe('camera');
  });

  it('TabInfo / CameraSource / CaptureRequest are valid object shapes', () => {
    const tab: TabInfo = {
      id: 1,
      title: 'Example',
      url: 'https://example.com/',
      active: true,
    };
    expect(tab.id).toBe(1);
    expect(tab.active).toBe(true);

    const camera: CameraSource = {
      deviceId: 'dev-123',
      label: 'FaceTime HD',
      groupId: 'group-1',
      facing: 'user',
    };
    expect(camera.deviceId).toBe('dev-123');

    const request: CaptureRequest = {
      sourceType: 'tab',
      sourceId: '1',
      consent: true,
    };
    expect(request.consent).toBe(true);
  });
});
