import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  outDir: 'dist',
  manifestVersion: 3,
  manifest: {
    name: 'Cambridge Capture',
    version: '0.1.0',
    description:
      'Cambridge Initialization Milestone 1 — Camera and tab capture extension with React dashboard.',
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
