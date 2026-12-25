    // ╔══════════════════════════════════════════════════════════════╗
    // ║         🔥 PASTE YOUR NEW FIREBASE CONFIG HERE 🔥           ║
    // ║                                                              ║
    // ║  Steps:                                                      ║
    // ║  1. Go to https://console.firebase.google.com/              ║
    // ║  2. Create a new project (or open your new one)             ║
    // ║  3. Project Settings → Your apps → Add Web App             ║
    // ║  4. Copy the firebaseConfig object and paste it below       ║
    // ║  5. In Firebase Console → Build → Realtime Database →       ║
    // ║     Create database (Start in test mode for now)            ║
    // ╚══════════════════════════════════════════════════════════════╝
    const firebaseConfig = {
      apiKey:            "AIzaSyAwARqvI7w9iOpyWexCUZm49qN8zmE0Bnk",
      authDomain:        "iccubea-1a9c1.firebaseapp.com",
      databaseURL:       "https://iccubea-1a9c1-default-rtdb.asia-southeast1.firebasedatabase.app",
      projectId:         "iccubea-1a9c1",
      storageBucket:     "iccubea-1a9c1.firebasestorage.app",
      messagingSenderId: "266940525411",
      appId:             "1:266940525411:web:32cb637a430a3152308156",
      measurementId:     "G-716VL6YF3F"
    };

    // ── Initialize Firebase ──────────────────────────────────────
    let db = null;
    let firebaseReady = false;

    try {
      firebase.initializeApp(firebaseConfig);
      db = firebase.database();
      firebaseReady = true;
      console.log("✅ Firebase connected.");
      // Update status indicator once DOM is ready
      window.addEventListener('DOMContentLoaded', () => updateSyncStatus('connected', 'Firebase connected ✅'));
      setTimeout(() => updateSyncStatus('connected', 'Firebase connected ✅'), 500);
    } catch (e) {
      console.warn("⚠️ Firebase not configured yet.", e);
      setTimeout(() => updateSyncStatus('error', 'Firebase error — check config'), 500);
    }

    // System State
