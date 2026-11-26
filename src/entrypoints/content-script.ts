/**
 * Cambridge Capture — Content script.
 *
 * Injected into pages matching the extension's host permissions. Kept
 * minimal: it only signals presence via console.log. Capture orchestration
 * happens in the popup context; this script is a hook for future in-tab
 * indicators. No side effects at module load, so it is safe to evaluate
 * during the build.
 */

import { defineContentScript } from 'wxt/utils/define-content-script';

export default defineContentScript({
  matches: ['<all_urls>'],
  main() {
    console.log('[Cambridge Capture] content script active');
  },
});
