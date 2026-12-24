import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fitforge.app',
  appName: 'FitForge',
  webDir: 'dist',
  android: {
    // Keep these off for release builds; debug builds still enable WebView devtools.
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      // index.html uses viewport-fit=cover and the CSS already pads with env(safe-area-inset-*).
      initialViewportFitValueHint: 'cover',
    },
    SplashScreen: {
      launchAutoHide: false, // hidden from main.tsx after first paint
      backgroundColor: '#0f0f14',
      showSpinner: false,
    },
  },
};

export default config;
