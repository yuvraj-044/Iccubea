    let currentUserRole = null; // 'admin' or 'user'

    // Map Data
    let bgImage = null;
    let nodes = [];             // {id,x,y}
    let roads = [];             // {fromId,toId}
    let locations = [];         // {name,nodeId}

    // Interaction State
    let selectedNodeId = null;    // for connectRoad
    let targetLocationNodeId = null; // for addLocation mode
    let currentRoute = null;      // [nodeId,...]

    // DOM Elements
    const appContainer = document.getElementById('appContainer');
    const loginOverlay = document.getElementById('loginOverlay');
    const roleBadge = document.getElementById('roleBadge');
    const loginErrorEl = document.getElementById('loginError');
    const canvas = document.getElementById("mapCanvas");
    const ctx = canvas.getContext("2d");
    const mapWrapper = document.getElementById("mapWrapper");

    const mapInput = document.getElementById("mapInput");
    const modeSelect = document.getElementById("modeSelect");

    const logEl = document.getElementById("log");

    const locationSection = document.getElementById("locationSection");
    const selNodeIndicator = document.getElementById("selNodeIndicator");
    const locationNameInput = document.getElementById("locationNameInput");
    const addLocationBtn = document.getElementById("addLocationBtn");

    const startLocationSelect = document.getElementById("startLocationSelect");
    const endLocationSelect = document.getElementById("endLocationSelect");
    const routeBtn = document.getElementById("routeBtn");
    const clearRouteBtn = document.getElementById("clearRouteBtn");
    const clearDataBtn = document.getElementById("clearDataBtn");
    const mapEmptyState = document.getElementById("mapEmptyState");

    function updateDashboard() {
      const hasMap = Boolean(bgImage);
      mapEmptyState.style.display = hasMap ? 'none' : 'block';
    }

    function fitCanvasToPanel() {
      if (!bgImage) return;

      const panelW = mapWrapper.clientWidth;
      const panelH = mapWrapper.clientHeight;
      if (!panelW || !panelH || !canvas.width || !canvas.height) return;

      const imageRatio = canvas.width / canvas.height;
      const panelRatio = panelW / panelH;

      if (imageRatio > panelRatio) {
        canvas.style.width = `${panelW}px`;
        canvas.style.height = `${Math.round(panelW / imageRatio)}px`;
      } else {
        canvas.style.height = `${panelH}px`;
        canvas.style.width = `${Math.round(panelH * imageRatio)}px`;
      }
    }

    // ------------- AUTHENTICATION & STORAGE ------------- //

    function setLoginError(message = "") {
      loginErrorEl.textContent = message;
    }

    function showInputPage() {
      document.body.setAttribute('data-view', 'select');
    }

    function swapLocations() {
      const temp = startLocationSelect.value;
      startLocationSelect.value = endLocationSelect.value;
      endLocationSelect.value = temp;
    }

    function showMapPage() {
      document.body.setAttribute('data-view', 'map');
      requestAnimationFrame(() => {
        fitCanvasToPanel();
        drawScene();
      });
    }

    function startSession(role) {
      currentUserRole = role;
      document.body.setAttribute('data-role', role);
      document.body.setAttribute('data-view', role === 'user' ? 'select' : 'map');

      loginOverlay.style.opacity = '0';
      setTimeout(() => {
        loginOverlay.style.visibility = 'hidden';
        appContainer.style.display = 'flex';
      }, 400);

      roleBadge.className = `role-badge role-${role}`;
      roleBadge.textContent = role === 'admin' ? 'Administrator' : 'Student/Visitor';

      log(`Logged in as ${role.toUpperCase()}`);



      loadData();
    }

    function resetSessionToLogin() {
      loginOverlay.style.visibility = 'visible';
      loginOverlay.style.opacity = '1';
      appContainer.style.display = 'none';
      currentUserRole = null;

      document.body.removeAttribute('data-role');

      // Clear runtime state
      currentRoute = null;
      selectedNodeId = null;
      targetLocationNodeId = null;
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }


    function loginAsAdmin() {
      setLoginError("");
      startSession('admin');
    }

    // ── UPDATE SYNC STATUS INDICATOR ─────────────────────────────
    function updateSyncStatus(state, message) {
      const dot  = document.getElementById('syncDot');
      const text = document.getElementById('syncStatusText');
      if (!dot || !text) return;
      const colors = { connected: '#22c55e', saving: '#f59e0b', error: '#ef4444', idle: '#6b7280' };
      dot.style.background  = colors[state] || colors.idle;
      text.textContent = message;
    }

    // ── MANUAL SYNC: Push everything to Firebase NOW ─────────────
    function syncAllToFirebase() {
      if (!firebaseReady) {
        log('❌ Firebase not ready. Check your config.');
        updateSyncStatus('error', 'Firebase not connected');
        return;
      }

      updateSyncStatus('saving', 'Syncing...');
      log('🔄 Syncing all data to Firebase...');

      const mapData = { nodes, roads, locations };

      const dataPromise = db.ref('mapData').set(mapData)
        .then(() => log('✅ Nodes, roads & locations saved.'))
        .catch(err => { log('❌ Data save error: ' + err.message); throw err; });

      let imgPromise = Promise.resolve();
      if (bgImage) {
        try {
          const maxDim = 2000;
          let w = bgImage.naturalWidth, h = bgImage.naturalHeight;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.floor(w * ratio); h = Math.floor(h * ratio);
          }
          const tmp = document.createElement('canvas');
          tmp.width = w; tmp.height = h;
          tmp.getContext('2d').drawImage(bgImage, 0, 0, w, h);
          const dataUrl = tmp.toDataURL('image/jpeg', 0.65);
          imgPromise = db.ref('mapImage').set(dataUrl)
            .then(() => log('✅ Map image synced to Firebase.'))
            .catch(err => { log('⚠️ Image sync error: ' + err.message); });
        } catch(e) {
          log('⚠️ Image too large to sync.');
        }
      } else {
        log('ℹ️ No map image to sync.');
      }

      Promise.all([dataPromise, imgPromise])
        .then(() => {
          updateSyncStatus('connected', '✅ All data synced!');
          log('🎉 Firebase sync complete.');
        })
        .catch(() => updateSyncStatus('error', 'Sync failed — check logs'));
    }

    function loginAsUser() {
      setLoginError("");
      startSession('user');
    }

    function logout() {
      resetSessionToLogin();
    }

    // ── FIREBASE HELPERS ─────────────────────────────────────────

    // Save all map state to your new Firebase Realtime Database
    function saveData() {
      if (currentUserRole !== 'admin') return;

      if (!firebaseReady) {
        log("⚠️ Firebase not configured. Paste your config in the script block.");
        return;
      }

      const mapData = { nodes, roads, locations };

      db.ref('mapData').set(mapData)
        .then(() => log("✅ Map data saved to Firebase."))
        .catch(err => log("❌ Save error: " + err.message));

      // Save map image (compressed JPEG)
      if (bgImage) {
        try {
          const maxDim = 2000;
          let w = bgImage.naturalWidth, h = bgImage.naturalHeight;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.floor(w * ratio); h = Math.floor(h * ratio);
          }
          const tmp = document.createElement('canvas');
          tmp.width = w; tmp.height = h;
          tmp.getContext('2d').drawImage(bgImage, 0, 0, w, h);
          const dataUrl = tmp.toDataURL('image/jpeg', 0.6);

          db.ref('mapImage').set(dataUrl)
            .then(() => log("✅ Map image saved to Firebase."))
            .catch(err => log("⚠️ Image save error: " + err.message));
        } catch (e) {
          log("⚠️ Image too large to save.");
        }
      }
    }

    // Load all map state from your new Firebase Realtime Database
    function loadData() {
      if (!firebaseReady) {
        log("⚠️ Firebase not connected. Add your config to start saving data.");
        updateDashboard();
        refreshLocationSelects();
        return;
      }

      log("Loading data from Firebase...");

      const dataPromise = db.ref('mapData').once('value').then(snap => {
        const data = snap.val();
        nodes     = data?.nodes     || [];
        roads     = data?.roads     || [];
        locations = data?.locations || [];
        refreshLocationSelects();
        updateDashboard();
      });

      const imgPromise = db.ref('mapImage').once('value').then(snap => {
        const stored = snap.val();
        if (stored) {
          return new Promise(resolve => {
            const img = new Image();
            img.onload = () => {
              bgImage = img;
              canvas.width  = img.naturalWidth;
              canvas.height = img.naturalHeight;
              fitCanvasToPanel();
              updateDashboard();
              drawScene();
              log("✅ Map restored from Firebase.");
              resolve();
            };
            img.onerror = () => { log("❌ Error loading map image."); resolve(); };
            img.src = stored;
          });
        } else {
          bgImage = null;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          canvas.width = 0; canvas.height = 0;
          canvas.style.width = "0px"; canvas.style.height = "0px";
          updateDashboard();
          log("No map found. Upload one to get started.");
        }
      });

      Promise.all([dataPromise, imgPromise])
        .catch(err => log("❌ Load error: " + err.message));
    }

    // Clear all data from Firebase
    clearDataBtn.addEventListener('click', () => {
      if (!confirm("Clear ALL map data from Firebase? This cannot be undone.")) return;

      nodes = []; roads = []; locations = []; bgImage = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 0; canvas.height = 0;
      refreshLocationSelects();
      updateDashboard();

      if (firebaseReady) {
        db.ref().remove()
          .then(() => log("✅ All cloud data cleared."))
          .catch(err => log("❌ Clear error: " + err.message));
      } else {
        log("Local state cleared (Firebase not connected).");
      }
    });

    // ------------- UTILS ------------- //

    function log(msg) {
      if (!logEl) return;
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      logEl.innerHTML = `<span style="color:#64748B">[${time}]</span> ${msg}<br>` + logEl.innerHTML;
    }


    // ------------- ADMIN: MAP & EDIT ------------- //

    mapInput.addEventListener("change", e => {
      const file = e.target.files[0];
      if (!file) return;
      const img = new Image();
      img.onload = () => {
        bgImage = img;
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        fitCanvasToPanel();
        modeSelect.value = "addNode";
        updateHint();
        log("New map loaded.");
        updateDashboard();
        drawScene();
        saveData(); // Save the new image
      };
      img.src = URL.createObjectURL(file);
    });

    window.addEventListener("resize", fitCanvasToPanel);

    modeSelect.addEventListener("change", () => {
      selectedNodeId = null;
      targetLocationNodeId = null;
      selNodeIndicator.textContent = "None";
      locationSection.style.opacity = modeSelect.value === 'addLocation' ? '1' : '0.5';
      locationSection.style.pointerEvents = modeSelect.value === 'addLocation' ? 'all' : 'none';
      drawScene();
    });

    // Handle Canvas Clicks for Admin Tools
    canvas.addEventListener("click", e => {
      if (!bgImage || currentUserRole !== 'admin') return;

      const rect = canvas.getBoundingClientRect();
      // Calculate scale in case canvas is CSS-scaled (it's not currently, but safe)
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;

      const rawX = e.clientX - rect.left;
      const rawY = e.clientY - rect.top;

      const x = rawX * scaleX;
      const y = rawY * scaleY;

      const mode = modeSelect.value;
      if (mode === "addNode") {
        const id = nodes.length ? Math.max(...nodes.map(n => n.id)) + 1 : 1;
        nodes.push({ id, x, y });
        log(`Node ${id} created.`);
        updateDashboard();
        saveData();
        drawScene();
      }
      else if (mode === "connectRoad") {
        const node = findNearestNode(x, y, 20); // 20px hit radius
        if (!node) return;

        if (selectedNodeId === null) {
          selectedNodeId = node.id;
          log(`Selected node ${node.id} for connection.`);
        } else if (selectedNodeId === node.id) {
          selectedNodeId = null; // deselect
        } else {
          // Check if road exists
          const exists = roads.find(r => (r.fromId === selectedNodeId && r.toId === node.id) || (r.fromId === node.id && r.toId === selectedNodeId));
          if (!exists) {
            roads.push({ fromId: selectedNodeId, toId: node.id });
            roads.push({ fromId: node.id, toId: selectedNodeId }); // bidirectional BFS
            log(`Road connected.`);
            updateDashboard();
            saveData();
          }
          selectedNodeId = null;
        }
        drawScene();
      }
      else if (mode === "addLocation") {
        const node = findNearestNode(x, y, 20);
        if (node) {
          targetLocationNodeId = node.id;
          selNodeIndicator.textContent = `Node ${node.id}`;
          locationNameInput.focus();
          drawScene();
        }
      }
    });

    function findNearestNode(x, y, maxDist) {
      let best = null, bestD = maxDist;
      for (const n of nodes) {
        const d = Math.hypot(n.x - x, n.y - y);
        if (d <= bestD) { bestD = d; best = n; }
      }
      return best;
    }

    addLocationBtn.addEventListener("click", () => {
      if (!targetLocationNodeId) return alert("Select a node on map first.");
      const name = locationNameInput.value.trim();
      if (!name) return alert("Enter location name.");
      if (locations.find(l => l.name.toLowerCase() === name.toLowerCase())) return alert("Name exists.");

      locations.push({ name, nodeId: targetLocationNodeId });
      log(`Location '${name}' saved.`);

      locationNameInput.value = "";
      targetLocationNodeId = null;
      selNodeIndicator.textContent = "None";

      saveData();
      refreshLocationSelects();
      updateDashboard();
      drawScene();
    });

    // ------------- USER & ADMIN: ROUTING ------------- //

    function refreshLocationSelects() {
      const createHtml = locs => `<option value="">Select location...</option>` +
        locs.map(l => `<option value="${l.name}">${l.name}</option>`).join('');

      const locHtml = createHtml(locations);

      // Preserve current selections if possible
      const curStart = startLocationSelect.value;
      const curEnd = endLocationSelect.value;

      startLocationSelect.innerHTML = locHtml;
      endLocationSelect.innerHTML = locHtml;

      if (locations.find(l => l.name === curStart)) startLocationSelect.value = curStart;
      if (locations.find(l => l.name === curEnd)) endLocationSelect.value = curEnd;
    }

    function bfs(startId, endId) {
      const queue = [[startId]];
      const visited = new Set([startId]);

      while (queue.length) {
        const path = queue.shift();
        const last = path[path.length - 1];
        if (last === endId) return path;

        const neighbors = roads.filter(r => r.fromId === last).map(r => r.toId);

        for (const nb of neighbors) {
          if (!visited.has(nb)) {
            visited.add(nb);
            queue.push([...path, nb]);
          }
        }
      }
      return null;
    }

    routeBtn.addEventListener("click", () => {
      const startName = startLocationSelect.value;
      const endName = endLocationSelect.value;

      if (!startName || !endName) return alert("Select both locations.");
      if (startName === endName) return alert("Select different locations.");

      const startLoc = locations.find(l => l.name === startName);
      const endLoc = locations.find(l => l.name === endName);

      const path = bfs(startLoc.nodeId, endLoc.nodeId);
      if (!path) {
        log(`❌ No route found from ${startName} to ${endName}.`);
        currentRoute = null;
        alert("No configured road connects these points.");
      } else {
        currentRoute = path;
        log(`✅ Route generated: ${path.length - 1} segments.`);
        const pill = document.getElementById("routeSummaryPill");
        if (pill) {
          pill.textContent = `${startName} → ${endName} • ${path.length - 1} ${path.length - 1 === 1 ? 'segment' : 'segments'}`;
          pill.classList.add("visible");
        }
        if (currentUserRole === 'user') {
          showMapPage();
          return;
        }
      }
      drawScene();
    });

    clearRouteBtn.addEventListener("click", () => {
      currentRoute = null;
      startLocationSelect.value = "";
      endLocationSelect.value = "";
      drawScene();
    });

    // ------------- RENDER ENGINE ------------- //

    function drawScene() {
      if (!bgImage) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1.0;
      ctx.drawImage(bgImage, 0, 0);

      // Map overlay dimming for contrast
      ctx.fillStyle = "rgba(246, 239, 224, 0.2)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw Roads (Subtle if no route, otherwise keep normal)
      ctx.lineCap = "round";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(101, 79, 51, 0.34)";

      // Draw one direction only perfectly
      const drawnRoads = new Set();
      for (const r of roads) {
        const hash = [r.fromId, r.toId].sort().join('-');
        if (drawnRoads.has(hash)) continue;
        drawnRoads.add(hash);

        const a = nodes.find(n => n.id === r.fromId);
        const b = nodes.find(n => n.id === r.toId);
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Draw Nodes
      const showNodes = currentUserRole === 'admin';
      if (showNodes) {
        for (const n of nodes) {
          // Normal node
          ctx.fillStyle = "#f7efe2";
          ctx.strokeStyle = "#6d8b72";
          ctx.lineWidth = 2;

          // Highlight states
          if (n.id === selectedNodeId) {
            ctx.strokeStyle = "#3f6b4b";
            ctx.fillStyle = "rgba(63, 107, 75, 0.18)";
            ctx.lineWidth = 4;
          } else if (n.id === targetLocationNodeId) {
            ctx.strokeStyle = "#b9783f";
            ctx.fillStyle = "rgba(185, 120, 63, 0.18)";
            ctx.lineWidth = 4;
          }

          ctx.beginPath();
          ctx.arc(n.x, n.y, (n.id === selectedNodeId || n.id === targetLocationNodeId) ? 8 : 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Draw Route
      if (currentRoute && currentRoute.length > 1) {
        // Glow effect - bright yellow glow
        ctx.shadowBlur = 20;
        ctx.shadowColor = "rgba(255, 223, 0, 0.8)";

        ctx.lineWidth = 10;
        ctx.strokeStyle = "#FFD700"; // Bright gold/yellow

        ctx.beginPath();
        const startNode = nodes.find(n => n.id === currentRoute[0]);
        if (startNode) ctx.moveTo(startNode.x, startNode.y);

        for (let i = 1; i < currentRoute.length; i++) {
          const n = nodes.find(nd => nd.id === currentRoute[i]);
          if (n) ctx.lineTo(n.x, n.y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0; // Reset

        // Start/End Points
        const endNode = nodes.find(n => n.id === currentRoute[currentRoute.length - 1]);

        if (startNode) {
          ctx.fillStyle = "#FFD700"; // Bright yellow
          ctx.strokeStyle = "#000";
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(startNode.x, startNode.y, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        if (endNode) {
          ctx.fillStyle = "#FFA500"; // Orange for end
          ctx.strokeStyle = "#000";
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(endNode.x, endNode.y, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }

      // Draw Locations Labels
      ctx.font = "700 18px Manrope, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      locations.forEach(loc => {
        const n = nodes.find(nn => nn.id === loc.nodeId);
        if (!n) return;

        // Tag background
        const padding = 9;
        const metrics = ctx.measureText(loc.name);
        const w = metrics.width + padding * 2;
        const h = 30;
        const x = n.x - w / 2;
        const y = n.y - h - 13; // Above node

        // Shadow
        ctx.shadowBlur = 9;
        ctx.shadowColor = "rgba(73, 54, 35, 0.24)";

        // Box
        ctx.fillStyle = "rgba(255, 251, 244, 0.96)";
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 7);
        ctx.fill();

        // Pointer triangle
        ctx.beginPath();
        ctx.moveTo(n.x - 6, y + h);
        ctx.lineTo(n.x + 6, y + h);
        ctx.lineTo(n.x, y + h + 6);
        ctx.fill();

        // Text
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#2d241c";
        ctx.fillText(loc.name, n.x, y + h / 2);

        // Map pin icon on node
        ctx.fillStyle = "#ad6542";
        ctx.beginPath(); ctx.arc(n.x, n.y, 5, 0, Math.PI * 2); ctx.fill();
      });
    }
