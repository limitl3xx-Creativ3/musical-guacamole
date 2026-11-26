import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  outDir: 'dist',
  manifestVersion: 3,
  manifest: {
    name: 'Cambridge Capture',
    version: '0.1.0',
    description:
      'Cambridge Capture — Camera, tab & native (AGY) capture dashboard with React UI and Zustand state management.',
    permissions: ['tabs', 'tabCapture', 'storage'],
    host_permissions: ['<all_urls>'],
    action: {
      default_title: 'Cambridge Capture',
    },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self';",
    },
  },
});
