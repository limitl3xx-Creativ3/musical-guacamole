import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  outDir: 'dist',
  targetBrowsers: ['firefox'],
  manifestVersion: 3,
  manifest: {
    name: 'Cambridge Capture',
    version: '0.1.0',
    description:
      'Cambridge Capture — Camera, tab & native capture dashboard for Firefox/Lemur.',
    permissions: ['tabs', 'storage'],
    optional_permissions: ['tabCapture'],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self';",
    },
    action: {
      default_title: 'Cambridge Capture',
    },
  },
});
