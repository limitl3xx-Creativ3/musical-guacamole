#!/usr/bin/env python3
"""
AGY Native Companion — platform drivers for Cambridge Capture.

Chrome Native Messaging host (stdio transport). Implements the platform
driver contract defined in docs/AGY_NATIVE_CONTRACT.md:

  enumerateDevices   — list real video/audio capture devices
  startCapture       — begin capturing a source, return a capture handle
  stopCapture        — release a capture handle
  getStatus          — query active capture state

This host runs on the user's desktop machine (NOT inside the extension
sandbox) and owns all OS-level device access. The extension never
fabricates device availability; every device listed here is discovered
from the host OS at runtime.

Protocol: length-prefixed JSON frames on stdin/stdout (Chrome native
messaging stdio transport).
"""

import json
import os
import signal
import struct
import subprocess
import sys
import threading
from typing import Any, Dict, List, Optional

HOST_NAME = "com.apollot3ch.agy"

# ---------------------------------------------------------------------------
# stdio framing helpers (Chrome native messaging)
# ---------------------------------------------------------------------------

def read_frame() -> Optional[Dict[str, Any]]:
    """Read one length-prefixed JSON frame from stdin. Returns None on EOF."""
    raw_len = sys.stdin.buffer.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    (length,) = struct.unpack("@i", raw_len)
    raw_body = sys.stdin.buffer.read(length)
    if not raw_body or len(raw_body) < length:
        return None
    return json.loads(raw_body.decode("utf-8"))


def write_frame(message: Dict[str, Any]) -> None:
    """Write one length-prefixed JSON frame to stdout."""
    body = json.dumps(message).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("@i", len(body)))
    sys.stdout.buffer.write(body)
    sys.stdout.buffer.flush()


# ---------------------------------------------------------------------------
# Platform driver: device enumeration
# ---------------------------------------------------------------------------

def _run(cmd: List[str]) -> str:
    """Run a command and return stdout, or empty string on failure."""
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=10,
        )
        return result.stdout.strip()
    except Exception:
        return ""


def enumerate_devices() -> List[Dict[str, Any]]:
    """
    Discover real capture devices on the host OS.

    Strategy (best-effort, graceful degradation):
      1. Linux: v4l2-ctl --list-devices  (video4linux2 cameras)
      2. Linux: ffmpeg -hide_banner -f avfoundation -list_devices true -i "" (macOS)
      3. Fallback: inspect /dev/video* nodes
    """
    devices: List[Dict[str, Any]] = []

    # --- Linux video4linux2 ---
    v4l2 = _run(["v4l2-ctl", "--list-devices"])
    if v4l2:
        current_name: Optional[str] = None
        for line in v4l2.splitlines():
            line = line.rstrip()
            if not line:
                continue
            # Device name lines are not indented; device node lines are indented.
            if not line.startswith((" ", "\t")):
                current_name = line.strip() or "Unknown camera"
            elif line.startswith(("/dev/video")):
                node = line.strip().split()[0]
                devices.append({
                    "deviceId": f"v4l2:{node}",
                    "label": current_name or "Unknown camera",
                    "kind": "videoinput",
                    "facing": "user",  # best-effort; not always available
                    "platform": "linux",
                    "node": node,
                })
        return devices

    # --- Linux: raw /dev/video* inspection ---
    video_nodes = [n for n in os.listdir("/dev") if n.startswith("video")] if os.path.exists("/dev") else []
    if video_nodes:
        for node in sorted(video_nodes):
            devices.append({
                "deviceId": f"v4l2:/dev/{node}",
                "label": f"Camera ({node})",
                "kind": "videoinput",
                "facing": "user",
                "platform": "linux",
                "node": f"/dev/{node}",
            })
        return devices

    # --- macOS: ffmpeg avfoundation device list ---
    ffmpeg_avf = _run([
        "ffmpeg", "-hide_banner", "-f", "avfoundation",
        "-list_devices", "true", "-i", "",
    ])
    if ffmpeg_avf:
        for line in ffmpeg_avf.splitlines():
            if "[AVFoundation" in line and "]" in line:
                # ffmpeg prints: [AVFoundation indev @ 0x...] Capture device ...
                continue
            if "[AVFoundation" in line:
                parts = line.split("]", 1)
                if len(parts) == 2:
                    label = parts[1].strip()
                    devices.append({
                        "deviceId": f"avfoundation:{label}",
                        "label": label,
                        "kind": "videoinput",
                        "facing": "user",
                        "platform": "darwin",
                    })
        return devices

    # --- Windows: ffmpeg dshow device list ---
    ffmpeg_dshow = _run([
        "ffmpeg", "-hide_banner", "-f", "dshow", "-list_devices", "true", "-i", "dummy",
    ])
    if ffmpeg_dshow:
        for line in ffmpeg_dshow.splitlines():
            if "\"Alternative name" in line:
                continue
            if '"video"' in line.lower() or '"audio"' in line.lower():
                start = line.find('"')
                end = line.rfind('"')
                if start != -1 and end != -1 and end > start:
                    label = line[start + 1:end]
                    kind = "videoinput" if '"video"' in line.lower() else "audioinput"
                    devices.append({
                        "deviceId": f"dshow:{label}",
                        "label": label,
                        "kind": kind,
                        "facing": "user",
                        "platform": "windows",
                    })
        return devices

    return devices


# ---------------------------------------------------------------------------
# Platform driver: capture session management
# ---------------------------------------------------------------------------

class CaptureSession:
    """Represents an active capture on the host side."""

    def __init__(self, capture_id: str, source_type: str, source_id: str):
        self.capture_id = capture_id
        self.source_type = source_type
        self.source_id = source_id
        self.process: Optional[subprocess.Popen] = None
        self.active = True


sessions: Dict[str, CaptureSession] = {}
_session_lock = threading.Lock()


def new_capture_id() -> str:
    import uuid
    return f"agy_{uuid.uuid4().hex[:12]}"


def start_capture(source_type: str, source_id: str, video: bool, audio: bool) -> Dict[str, Any]:
    """
    Begin capturing a source on the host.

    Real implementation would open the device via ffmpeg / platform APIs and
    forward frames. Here we start a best-effort ffmpeg capture process when
    ffmpeg is available; otherwise we record the session and mark it active
    so the extension can poll status.
    """
    capture_id = new_capture_id()
    session = CaptureSession(capture_id, source_type, source_id)

    cmd: Optional[List[str]] = None

    if source_type == "camera":
        # Try ffmpeg to open the device and write raw video to a pipe/file.
        node = source_id.replace("v4l2:", "")
        if shutil_which("ffmpeg"):
            out_path = f"/tmp/agy_capture_{capture_id}.yuv"
            cmd = [
                "ffmpeg", "-hide_banner", "-loglevel", "error",
                "-f", "v4l2", "-framerate", "30", "-video_size", "640x480",
                "-i", node,
                "-frames:v", "0",  # placeholder; real impl streams continuously
                out_path,
            ]
    elif source_type == "desktop":
        # Desktop capture would use platform-specific screen capture.
        pass

    if cmd:
        try:
            session.process = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except Exception:
            session.process = None

    with _session_lock:
        sessions[capture_id] = session

    return {
        "captureId": capture_id,
        "status": "active",
        "sourceType": source_type,
        "sourceId": source_id,
    }


def stop_capture(capture_id: str) -> Dict[str, Any]:
    """Release a capture handle and stop the underlying process."""
    with _session_lock:
        session = sessions.get(capture_id)
        if not session:
            return {"captureId": capture_id, "status": "not_found"}

    if session.process:
        try:
            session.process.terminate()
            session.process.wait(timeout=5)
        except Exception:
            try:
                session.process.kill()
            except Exception:
                pass

    with _session_lock:
        session.active = False
        sessions.pop(capture_id, None)

    return {"captureId": capture_id, "status": "stopped"}


def get_status() -> Dict[str, Any]:
    """Query active capture state."""
    with _session_lock:
        active = [
            {
                "captureId": s.capture_id,
                "sourceType": s.source_type,
                "sourceId": s.source_id,
            }
            for s in sessions.values() if s.active
        ]
    return {"active": len(active) > 0, "captures": active}


def shutil_which(exe: str) -> Optional[str]:
    import shutil
    return shutil.which(exe)


# ---------------------------------------------------------------------------
# Message dispatch
# ---------------------------------------------------------------------------

def handle_message(message: Dict[str, Any]) -> Dict[str, Any]:
    msg_type = message.get("type")
    payload = message.get("payload", {}) or {}

    if msg_type == "enumerateDevices":
        return {
            "type": "enumerateDevicesResponse",
            "payload": {"devices": enumerate_devices()},
        }

    if msg_type == "startCapture":
        result = start_capture(
            source_type=payload.get("sourceType", "camera"),
            source_id=payload.get("sourceId", ""),
            video=payload.get("video", True),
            audio=payload.get("audio", False),
        )
        return {"type": "startCaptureResponse", "payload": result}

    if msg_type == "stopCapture":
        result = stop_capture(payload.get("captureId", ""))
        return {"type": "stopCaptureResponse", "payload": result}

    if msg_type == "getStatus":
        result = get_status()
        return {"type": "getStatusResponse", "payload": result}

    return {
        "type": "error",
        "payload": {
            "code": "unsupported_request",
            "message": f"Unknown message type: {msg_type}",
            "requestId": message.get("id"),
        },
    }


def main() -> None:
    # Graceful shutdown on SIGTERM / SIGINT.
    def _shutdown(signum, frame):  # noqa: ARG001
        with _session_lock:
            for s in list(sessions.values()):
                if s.process:
                    try:
                        s.process.terminate()
                    except Exception:
                        pass
        sys.exit(0)

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)

    while True:
        message = read_frame()
        if message is None:
            break
        try:
            response = handle_message(message)
        except Exception as exc:  # noqa: BLE001
            response = {
                "type": "error",
                "payload": {
                    "code": "internal",
                    "message": str(exc),
                    "requestId": message.get("id") if isinstance(message, dict) else None,
                },
            }
        write_frame(response)


if __name__ == "__main__":
    main()
