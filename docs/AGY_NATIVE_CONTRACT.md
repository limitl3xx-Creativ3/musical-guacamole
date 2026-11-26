# AGY Native Companion — Integration Contract

**Project:** ApolloT3ch.inc — ODD-VANTAGE / Cambridge Capture
**Scope:** Interface specification only. **No platform drivers are implemented** in Milestone 1.
**Status:** Draft — for review before native host development.

---

## 1. Purpose

Cambridge Capture is a Chrome Manifest V3 extension that captures browser tabs and camera streams inside the extension popup. The AGY native companion is a native messaging host that extends capture capability beyond the sandboxed extension (e.g. system-level camera access, desktop capture, privileged device enumeration). This contract defines the Chrome Native Messaging interface between the extension and the AGY host.

Communication channel: `chrome.runtime.nativeMessage.connect(hostName)` + `postMessage` / `onMessage`.

---

## 2. Native messaging host

| Field | Value |
|-------|-------|
| Host name | `com.apollot3ch.agy` |
| Manifest file | `com.apollot3ch.agy.json` (Chrome `allowed_origins` lists the extension ID) |
| Transport | StdIO (stdin/stdout JSON), length-prefixed per Chrome native messaging |
| Extension side API | `chrome.runtime.nativeMessage.connect('com.apollot3ch.agy')` |

---

## 3. Message schema

All messages are JSON objects with a discriminated `type` field and a `payload`.

### Envelope (both directions)

```json
{
  "type": "<message-type>",
  "payload": { ... },
  "id": "<client-generated correlation uuid>",
  "ts": 1732598400000
}
```

`id` correlates requests to responses. `ts` is epoch milliseconds.

---

## 4. Operations (extension → AGY host)

### 4.1 `enumerateDevices`

Request the native host's list of available video/audio capture devices.

Request:
```json
{ "type": "enumerateDevices", "payload": {}, "id": "..." }
```

Response:
```json
{ "type": "enumerateDevicesResponse", "payload": {
  "devices": [
    { "deviceId": "agy-cam-1", "label": "Built-in Camera", "kind": "videoinput", "facing": "user" },
    { "deviceId": "agy-mic-1", "label": "Built-in Mic", "kind": "audioinput" }
  ]
}, "id": "..." }
```

### 4.2 `startCapture`

Ask the native host to begin capturing a source and return a handle.

Request:
```json
{ "type": "startCapture", "payload": {
  "sourceType": "camera" | "tab" | "desktop",
  "sourceId": "<device-id | tab-id | desktop-id>",
  "video": true,
  "audio": false
}, "id": "..." }
```

Response:
```json
{ "type": "startCaptureResponse", "payload": {
  "captureId": "<handle>",
  "status": "active"
}, "id": "..." }
```

### 4.3 `stopCapture`

Release a capture handle.

Request:
```json
{ "type": "stopCapture", "payload": { "captureId": "<handle>" }, "id": "..." }
```

Response:
```json
{ "type": "stopCaptureResponse", "payload": { "captureId": "<handle>", "status": "stopped" }, "id": "..." }
```

### 4.4 `getStatus`

Query the native host's capture state.

Request:
```json
{ "type": "getStatus", "payload": {}, "id": "..." }
```

Response:
```json
{ "type": "getStatusResponse", "payload": {
  "active": true,
  "captures": [ { "captureId": "...", "sourceType": "camera", "sourceId": "..." } ]
}, "id": "..." }
```

---

## 5. Unsolicited events (AGY host → extension)

The host may push events without a corresponding request (same envelope, no `id` correlation requirement):

- `deviceAdded` / `deviceRemoved` — device availability changed
- `captureError` — a capture failed or was interrupted
- `captureStopped` — host ended a capture (e.g. user revoked OS permission)

Example:
```json
{ "type": "captureError", "payload": { "captureId": "...", "code": "permission_denied", "message": "..." } }
```

---

## 6. Error envelope

```json
{ "type": "error", "payload": {
  "code": "not_found | permission_denied | already_capturing | unsupported_source | internal",
  "message": "human-readable",
  "requestId": "<correlated request id or null>"
}, "id": "..." }
```

---

## 7. Lifecycle

1. Extension opens a port: `chrome.runtime.nativeMessage.connect('com.apollot3ch.agy')`.
2. Port `onDisconnect` fires if the host exits — extension must treat all captures as stopped.
3. Requests are sent via `port.postMessage({...})`; responses arrive on `port.onMessage`.
4. Each `captureId` is host-owned; the extension tracks it and calls `stopCapture` on teardown or consent revocation.

---

## 8. Security & consent

- The native host MUST NOT capture anything without an explicit `startCapture` request that follows user consent in the extension UI.
- `enumerateDevices` may be called freely to populate the UI (it does not open devices).
- The host validates `sourceId` against its real device list; unknown sources return `not_found`.
- All OS-level permission prompts (camera/mic/screen) are owned by the native host; the extension never fabricates device availability.

---

## 9. Extension-side integration point (future)

In the extension, add to `src/stores/capture.ts` (or a new native slice):

```ts
const port = chrome.runtime.nativeMessage.connect('com.apollot3ch.agy');
port.onMessage.addListener(handleAgyMessage);
port.postMessage({ type: 'enumerateDevices', payload: {}, id: '...' });
```

This wiring is intentionally NOT implemented in Milestone 1.

---

## 10. Open questions / review items

- Confirm host name `com.apollot3ch.agy` and Chrome extension ID for `allowed_origins`.
- Decide whether captured MediaStream can be transferred from native host to extension (native messaging carries JSON only; streams may need a separate mechanism or stay host-side).
- Define binary/video-frame transport if real-time frames are needed beyond control messages.
