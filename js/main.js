/* RIFTBOUND - MENU, SETTINGS AND NAVIGATION
   Keep settings on window so both classic scripts share one object safely.
*/
(() => {
  "use strict";

  const DEFAULT_SETTINGS = {
    masterVolume: 100,
    musicVolume: 70,
    sfxVolume: 80,
    screenShake: true,
    damageNumbers: true,
    towerRanges: false,
    lowEffects: false,
    disableTraitEffects: false,
    colorblindMode: false,
    skipSummonAnimation: false,
    developerMode: false
  };

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("riftbound-settings") || "null");
      return saved && typeof saved === "object"
        ? { ...DEFAULT_SETTINGS, ...saved }
        : { ...DEFAULT_SETTINGS };
    } catch (error) {
      console.warn("Could not load Riftbound settings:", error);
      return { ...DEFAULT_SETTINGS };
    }
  }

  window.riftboundSettings = loadSettings();

  // Audio files are fetched only when playback is requested, not during page startup.
  const createDeferredAudio = source => {
    const audio = new window.Audio();
    audio.preload = "none";
    audio.src = source;
    return audio;
  };
  const musicTracks = {
    menu: createDeferredAudio("assets/audio/music/menu.wav"),
    battle: createDeferredAudio("assets/audio/music/battle.wav"),
    boss: createDeferredAudio("assets/audio/music/boss.wav"),
    campfire: createDeferredAudio("assets/audio/music/campfire.wav"),
    raid1: createDeferredAudio("assets/audio/music/raid-shardfall.wav"),
    raid2: createDeferredAudio("assets/audio/music/raid-emberfall.wav"),
    raid3: createDeferredAudio("assets/audio/music/raid-drowned-throne.wav"),
    exploration: createDeferredAudio("https://opengameart.org/sites/default/files/Exploration_0.mp3"),
    harvest: createDeferredAudio("https://opengameart.org/sites/default/files/harvestseason_2.mp3"),
    medievalBattle: createDeferredAudio("https://opengameart.org/sites/default/files/battle_8.mp3"),
    minstrel: createDeferredAudio("https://opengameart.org/sites/default/files/Minstrel_Dance_0.mp3")
  };
  const musicPlaylists = {
    menu: ["menu","exploration","minstrel","harvest","campfire"],
    battle: ["battle","medievalBattle","exploration","harvest","minstrel"],
    boss: ["boss","medievalBattle","battle","exploration"],
    campfire: ["campfire","harvest","minstrel","exploration"],
    raid1: ["raid1"],
    raid2: ["raid2"],
    raid3: ["raid3"]
  };
  Object.values(musicTracks).forEach(track => {
    track.loop = false;
    track.preload = "none";
  });
  const soundEffects = {
    click: createDeferredAudio("assets/audio/sfx/ui-click.wav"),
    build: createDeferredAudio("assets/audio/sfx/tower-build.wav"),
    defeat: createDeferredAudio("assets/audio/sfx/enemy-defeat.wav"),
    impact: createDeferredAudio("assets/audio/sfx/heavy-impact.wav"),
    wave: createDeferredAudio("assets/audio/sfx/wave-start.wav")
  };
  Object.values(soundEffects).forEach(sound => { sound.preload = "none"; });
  let draftMusicDuck = 1;
  let activePlaylistName = "menu";
  let activeMusicName = "menu";
  let audioUnlocked = false;
  const advanceMusicPlaylist=(name)=>{
    if(!audioUnlocked)return;
    const playlist=musicPlaylists[activePlaylistName]||[activePlaylistName];
    const index=playlist.indexOf(name);
    if(index<0)return;
    activeMusicName=playlist[(index+1)%playlist.length];
    startActiveMusic();
  };
  Object.entries(musicTracks).forEach(([name,track])=>{
    track.addEventListener("ended",()=>advanceMusicPlaylist(name));
    track.addEventListener("error",()=>advanceMusicPlaylist(name));
  });

  function updateMusicVolume() {
    const settings = window.riftboundSettings || DEFAULT_SETTINGS;
    const volume = Math.max(0, Math.min(1,
      (Number(settings.masterVolume) / 100) * (Number(settings.musicVolume) / 100)
    ));
    Object.values(musicTracks).forEach(track => { track.volume = volume * draftMusicDuck; });
    Object.values(soundEffects).forEach(sound => {
      sound.volume = Math.max(0, Math.min(1,
        (Number(settings.masterVolume) / 100) * (Number(settings.sfxVolume) / 100)
      ));
    });
    if (volume <= 0) Object.values(musicTracks).forEach(track => track.pause());
    else startActiveMusic();
  }

  function startActiveMusic() {
    const selected = musicTracks[activeMusicName];
    if (!selected || selected.volume <= 0 || !audioUnlocked || !selected.paused) return;
    selected.play().catch(error => {
      // Browsers may suspend media after tab changes or device interruptions.
      console.info("Riftbound music will resume when the browser allows playback:", error);
    });
  }

  function setMusicTrack(name) {
    if (!musicTracks[name]) return;
    // Hub navigation can request menu music repeatedly. Do not restart the
    // current playlist every time the player changes screens.
    if (activePlaylistName === name) {
      updateMusicVolume();
      startActiveMusic();
      return;
    }
    activePlaylistName = name;
    activeMusicName = (musicPlaylists[name]||[name])[0];
    Object.entries(musicTracks).forEach(([key, track]) => {
      if (key !== activeMusicName) {
        track.pause();
        try { track.currentTime = 0; } catch (_) {}
        track.preload = "none";
      }
    });
    const selected = musicTracks[activeMusicName];
    if (selected) selected.preload = "auto";
    updateMusicVolume();
    startActiveMusic();
  }

  function playMenuMusic() { setMusicTrack("menu"); }
  function stopMenuMusic() {
    Object.values(musicTracks).forEach(track => track.pause());
  }
  window.riftboundSetDraftMusicDuck = amount => {
    draftMusicDuck = Math.max(0, Math.min(1, Number(amount) || 0));
    updateMusicVolume();
  };
  window.riftboundSetMusicTrack = setMusicTrack;
  window.riftboundPlaySfx = function(name) {
    const sound = soundEffects[name];
    if (!sound) return;
    const settings = window.riftboundSettings || DEFAULT_SETTINGS;
    sound.volume = Math.max(0, Math.min(1,
      (Number(settings.masterVolume) / 100) * (Number(settings.sfxVolume) / 100)
    ));
    if (sound.volume <= 0) return;
    sound.currentTime = 0;
    sound.play().catch(() => {});
  };

  // Try autoplay on load. Browsers that block it will start music on the
  // first normal interaction, then keep it running without further clicks.
  function unlockAudio() {
    audioUnlocked = true;
    startActiveMusic();
  }
  startActiveMusic();
  document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
  document.addEventListener("keydown", unlockAudio, { once: true, capture: true });

  // Recover playback after a tab switch, device wake, or browser suspension.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) startActiveMusic();
  });
  window.addEventListener("focus", startActiveMusic);
  window.addEventListener("pageshow", startActiveMusic);
  document.addEventListener("click", event => {
    if (event.target.closest("button")) window.riftboundPlaySfx("click");
  });

  const byId = id => document.getElementById(id);
  const mainMenu = byId("main-menu");
  const hubScreen = byId("hub-screen");
  const modeScreen = byId("mode-screen");
  const gameScreen = byId("game-screen");
  const campsiteScreen = byId("campsite-screen");
  const resultOverlay = byId("result-overlay");
  const settingsOverlay = byId("settings-overlay");
  const API_BASE = (window.RIFTBOUND_API_BASE || "http://localhost:3000").replace(/\/$/, "");
  let discordAuthenticated = false;
  let cloudProfileReady = false;
  let discordUserId = null;
  let authGeneration = 0;
  let playerStartedBeforeAuth = false;
  let cloudSaveRevision = null;
  let playtimeSessionId = null;
  let playtimeTimer = null;
  let lastPlaytimeActivity = Date.now();
  let playtimeAnalytics = null;
  // Serialize profile writes so a slower, older request can never overwrite a newer save.
  let cloudSaveQueue = Promise.resolve();
  window.riftboundIsDiscordAuthenticated = () => discordAuthenticated;
  window.riftboundGetDiscordUserId = () => discordUserId;
  function switchProfileScope(scope, options = {}) {
    const scopedOptions = { ...options, fresh: scope === "guest" || !!options.fresh };
    window.setRiftboundProgressionScope?.(scope, scopedOptions);
    window.setRiftboundTowerCollectionScope?.(scope, scopedOptions);
    // Keep a per-Discord local fallback for legacy servers that do not yet return commanderProfile.
    // The cloud payload, when present, always replaces this fallback.
    window.setRiftboundCommanderProfileScope?.(scope, { fresh: scope === "guest" });
    if (scope === "guest") {
      // Remove legacy guest snapshots left by older builds. Current guest data
      // exists only in memory and is recreated on every page load.
      ["riftbound-class-progression-v1", "riftbound-tower-collection-v1", "riftbound-selected-commander", "riftbound-commander-skill-trees"].forEach(key => {
        try { localStorage.removeItem(key); } catch (error) { console.warn("Could not clear legacy guest data:", error); }
      });
    }
  }
  async function loadCloudSave(expectedUserId, expectedGeneration) {
    const isCurrentAccount = () => discordAuthenticated
      && discordUserId === expectedUserId
      && authGeneration === expectedGeneration;
    try {
      const response = await fetch(API_BASE + "/api/save", { credentials: "include" });
      if (!isCurrentAccount()) return null;
      if (!response.ok) throw new Error("Player profile could not be loaded.");
      const data = await response.json();
      // A response from an account that has since logged out or switched accounts
      // must never be allowed to mutate the active profile.
      if (!isCurrentAccount()) return null;
      // Newer deployments return a revision. Older live deployments are
      // supported in legacy mode until the Render service is updated.
      cloudSaveRevision = Number.isSafeInteger(data.revision) && data.revision >= 0
        ? data.revision
        : -1;
      // Accept both the current API response and the nested save shape used by
      // older deployments. The tower collection is restored explicitly so it
      // cannot be lost if the progression wrapper is unavailable or stale.
      let progression = data.progression || data.save?.progression || null;
      // A genuinely new Discord account has no row yet. Seed it from the fresh,
      // zeroed in-memory profile, but never do this for a damaged existing save.
      if (data.hasSave === false && !progression) {
        progression = window.getRiftboundProgressionExport?.() || null;
      }
      // Existing account saves must contain the complete permanent collection.
      // Refuse to overwrite an incomplete save with defaults.
      if (!progression || typeof progression !== "object" || !progression.towerCollection || typeof progression.towerCollection !== "object") {
        throw new Error("The cloud profile is incomplete. Local data was not used as a replacement.");
      }
      if (typeof window.loadRiftboundProgression !== "function" || !window.loadRiftboundProgression(progression)) {
        throw new Error("The cloud profile could not be restored.");
      }
      if (progression?.towerCollection && typeof window.loadRiftboundTowerCollection === "function") {
        window.loadRiftboundTowerCollection(progression.towerCollection);
      }
      window.riftboundTutorialImport?.(progression?.tutorial);
      if (data.hasSave === true || data.progression || data.save?.progression) window.riftboundTutorialMarkExistingPlayer?.();
      return data;
    } catch (error) {
      console.warn("Could not load Riftbound player profile:", error);
      return null;
    }
  }

  // Cloud saves contain permanent profile progression and settings only.
  // Queue every server-side profile write, including code redemption, in one order.
  window.riftboundQueueCloudWrite = task => {
    if (typeof task !== "function") return Promise.reject(new TypeError("Cloud write task must be a function."));
    const request = cloudSaveQueue.catch(() => {}).then(task);
    cloudSaveQueue = request.catch(() => {});
    return request;
  };

  window.riftboundCloudSave = () => {
    if (!discordAuthenticated || !cloudProfileReady || !discordUserId) return Promise.resolve(false);
    const saveGeneration = authGeneration;
    const saveUserId = discordUserId;
    return window.riftboundQueueCloudWrite(async () => {
      if (!discordAuthenticated || !cloudProfileReady || authGeneration !== saveGeneration || discordUserId !== saveUserId) return false;
      const progression = typeof window.getRiftboundProgressionExport === "function"
        ? window.getRiftboundProgressionExport()
        : null;
      // Export the collection directly as well as through the progression
      // wrapper. This makes unit ownership, equipped UIDs, wallet and pity
      // explicit in every cloud save.
      if (progression && typeof window.getRiftboundTowerCollectionExport === "function") {
        progression.towerCollection = window.getRiftboundTowerCollectionExport();
      }
      if (progression && typeof window.riftboundTutorialExport === "function") {
        progression.tutorial = window.riftboundTutorialExport();
      }
      const saveRequest = {
        save: {
          version: 1,
          run: null,
          settings: window.riftboundSettings,
          progression
        }
      };
      if (cloudSaveRevision >= 0) saveRequest.expectedRevision = cloudSaveRevision;
      const payload = JSON.stringify(saveRequest);
      if (!discordAuthenticated || !cloudProfileReady || authGeneration !== saveGeneration || discordUserId !== saveUserId) return false;
      const response = await fetch(API_BASE + "/api/save", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: payload,
        keepalive: true
      });
      const saveResult = await response.json().catch(() => ({}));
      if (response.status === 409) {
        cloudProfileReady = false;
        const conflict = new Error("The cloud profile changed on another session. Reload to sync the latest save.");
        conflict.status = 409;
        throw conflict;
      }
      if (!response.ok) throw new Error("Save request failed (" + response.status + ").");
      if (Number.isSafeInteger(saveResult.revision)) cloudSaveRevision = saveResult.revision;
      else if (cloudSaveRevision >= 0) throw new Error("The cloud service did not confirm the save revision.");
      if (!discordAuthenticated || authGeneration !== saveGeneration || discordUserId !== saveUserId) return false;
      byId("auth-status").textContent = "CLOUD PROFILE SAVED";
      return true;
    }).catch(error => {
      console.error("Could not save Riftbound profile:", error);
      byId("auth-status").textContent = error.status === 409
        ? "CLOUD SAVE CONFLICT · RELOAD TO SYNC"
        : "CLOUD SAVE FAILED · TRY AGAIN LATER";
      return false;
    });
  };

  window.riftboundCloudSaveProfile = async () => window.riftboundCloudSave();
  window.riftboundAcceptCloudSaveRevision = revision => {
    if (cloudSaveRevision === -1 && revision == null && discordAuthenticated && cloudProfileReady) return true;
    if (!Number.isSafeInteger(revision) || revision < 1 || !discordAuthenticated || !cloudProfileReady) return false;
    cloudSaveRevision = revision;
    return true;
  };


  function sendPlaytimePulse(action, sessionId) {
    return fetch(API_BASE + "/api/playtime/pulse", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ action, ...(sessionId ? { sessionId } : {}) })
    });
  }

  async function updatePlaytimeTracking() {
    if (!discordAuthenticated || document.hidden || Date.now() - lastPlaytimeActivity > 120000) {
      playtimeSessionId = null;
      return;
    }
    try {
      if (!playtimeSessionId) {
        const response = await sendPlaytimePulse("start");
        if (response.ok) {
          const data = await response.json();
          playtimeSessionId = data.sessionId || null;
        }
        return;
      }
      const response = await sendPlaytimePulse("heartbeat", playtimeSessionId);
      if (response.status === 409) playtimeSessionId = null;
    } catch (error) {
      console.warn("Playtime heartbeat unavailable:", error);
    }
  }

  function startPlaytimeTracking() {
    if (playtimeTimer) clearInterval(playtimeTimer);
    lastPlaytimeActivity = Date.now();
    updatePlaytimeTracking();
    playtimeTimer = setInterval(updatePlaytimeTracking, 30000);
  }

  function formatPlaytime(seconds) {
    const value = Math.max(0, Number(seconds) || 0);
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    return hours ? hours + "h " + minutes + "m" : minutes + "m";
  }

  function escapePlaytimeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function renderPlaytimeUsers() {
    const body = byId("playtime-users-body");
    if (!body || !playtimeAnalytics) return;
    const query = (byId("playtime-search")?.value || "").trim().toLowerCase();
    const users = playtimeAnalytics.users.filter(user =>
      String(user.username || "").toLowerCase().includes(query) ||
      String(user.discord_user_id || "").includes(query)
    );
    body.innerHTML = users.length ? users.map(user => `
      <tr>
        <td><strong>${escapePlaytimeText(user.username)}</strong><small>${escapePlaytimeText(user.discord_user_id)}</small></td>
        <td>${formatPlaytime(user.total_seconds)}</td>
        <td>${Number(user.session_count) || 0}</td>
        <td>${formatPlaytime(user.average_session_seconds)}</td>
        <td>${user.last_seen_at ? new Date(user.last_seen_at).toLocaleString() : "—"}</td>
        <td>${formatPlaytime(user.daily_seconds)}</td>
        <td>${formatPlaytime(user.weekly_seconds)}</td>
      </tr>`).join("") : '<tr><td colspan="7">No matching players.</td></tr>';
  }

  async function loadPlaytimeDashboard() {
    const status = byId("playtime-dashboard-status");
    status.textContent = "LOADING ANALYTICS...";
    try {
      const response = await fetch(API_BASE + "/api/admin/playtime", {
        credentials: "include",
        headers: { "Accept": "application/json" }
      });
      if (!response.ok) throw new Error(response.status === 403 ? "ADMIN ACCESS DENIED" : "ANALYTICS SERVICE UNAVAILABLE");
      playtimeAnalytics = await response.json();
      const summary = playtimeAnalytics.summary || {};
      byId("playtime-total-users").textContent = Number(summary.tracked_users) || 0;
      byId("playtime-total-time").textContent = formatPlaytime(summary.total_seconds);
      byId("playtime-total-sessions").textContent = Number(summary.total_sessions) || 0;
      renderPlaytimeUsers();
      byId("playtime-sessions-body").innerHTML = playtimeAnalytics.sessions.length
        ? playtimeAnalytics.sessions.map(session => `
          <tr>
            <td><strong>${escapePlaytimeText(session.username)}</strong><small>${escapePlaytimeText(session.discord_user_id)}</small></td>
            <td>${session.started_at ? new Date(session.started_at).toLocaleString() : "—"}</td>
            <td>${formatPlaytime(session.total_seconds)}</td>
            <td>${session.ended_at || Date.now() - new Date(session.last_heartbeat_at).getTime() > 90000 ? "ENDED" : "ACTIVE"}</td>
          </tr>`).join("")
        : '<tr><td colspan="4">No sessions recorded yet.</td></tr>';
      status.textContent = "ANALYTICS UPDATED · " + new Date().toLocaleTimeString();
    } catch (error) {
      status.textContent = error.message || "ANALYTICS SERVICE UNAVAILABLE";
    }
  }

  async function checkPlaytimeAdminAccess() {
    try {
      const response = await fetch(API_BASE + "/api/admin/playtime", {
        credentials: "include",
        headers: { "Accept": "application/json" }
      });
      if (response.ok) byId("playtime-admin-nav").hidden = false;
    } catch (error) {
      console.info("Private playtime dashboard is unavailable:", error);
    }
  }

  ["pointerdown", "keydown", "mousemove", "touchstart", "wheel", "scroll"].forEach(eventName => {
    document.addEventListener(eventName, () => {
      lastPlaytimeActivity = Date.now();
    }, { passive: true });
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      lastPlaytimeActivity = Date.now();
      updatePlaytimeTracking();
    }
  });
  byId("playtime-search").addEventListener("input", renderPlaytimeUsers);

  async function checkDiscordSession() {
    const sessionCheckGeneration = ++authGeneration;
    let activeCheckGeneration = sessionCheckGeneration;
    const status = byId("auth-status");
    const login = byId("discord-login");
    const logout = byId("discord-logout");
    const userLabel = byId("auth-user");

    // Riftbound is public: initialize a guest session immediately. Discord is optional
    // and may finish restoring a cloud profile in the background.
    switchProfileScope("guest", { fresh: true });
    byId("new-run").disabled = false;
    login.hidden = false;
    logout.hidden = true;
    userLabel.hidden = true;
    status.textContent = "PUBLIC ACCESS · SIGN IN TO SAVE & LOAD PROGRESS";

    try {
      const response = await fetch(API_BASE + "/api/session", {
        method: "GET",
        credentials: "include",
        headers: { "Accept": "application/json" }
      });
      if (authGeneration !== sessionCheckGeneration) return;
      const data = await response.json();
      if (authGeneration !== sessionCheckGeneration) return;
      // Never replace a guest profile after the player has already started using it.
      if (playerStartedBeforeAuth) {
        status.textContent = "PUBLIC ACCESS · PLAYING WITH GUEST PROGRESS";
        return;
      }
      if (response.ok && data.authenticated) {
        byId("new-run").disabled = true;
        discordAuthenticated = true;
        cloudProfileReady = false;
        discordUserId = String(data.user?.id || "");
        cloudSaveRevision = null;
        authGeneration++;
        activeCheckGeneration = authGeneration;
        if (!discordUserId) throw new Error("Discord session did not include an account ID.");
        const accountScope = "discord-" + discordUserId;
        switchProfileScope(accountScope, { fresh: true });
        startPlaytimeTracking();
        checkPlaytimeAdminAccess();
        status.textContent = "CLOUD SAVE CONNECTED · LOADING PROGRESS";
        userLabel.textContent = "SIGNED IN AS " + (data.user?.username || "DISCORD USER");
        userLabel.hidden = false;
        logout.hidden = false;
        login.hidden = true;
        const cloud = await loadCloudSave(discordUserId, activeCheckGeneration);
        if (authGeneration !== activeCheckGeneration || !discordAuthenticated || !discordUserId) return;
        if (!cloud) {
          status.textContent = "DISCORD CONNECTED · CLOUD SAVE UNAVAILABLE";
        } else {
          // Apply account settings only after the account's progression has loaded.
          if (cloud?.save?.settings) {
            window.riftboundSettings = { ...DEFAULT_SETTINGS, ...cloud.save.settings };
            persistSettings();
            displaySettings();
            if (typeof updateDeveloperModeUI === "function") updateDeveloperModeUI();
          }
          // The authenticated cloud profile is authoritative. Never merge guest
          // rerolls, unit traits, currency or ownership into a Discord account.
          cloudProfileReady = true;
          const initialSaveSucceeded = await window.riftboundCloudSaveProfile?.();
          if (authGeneration !== activeCheckGeneration || !discordAuthenticated || discordUserId !== String(data.user?.id || "")) return;
          if (!initialSaveSucceeded) {
            status.textContent = "CLOUD SAVE FAILED · RELOAD TO RETRY OR LOG OUT";
            return;
          }
          byId("new-run").disabled = false;
        }
      } else {
        discordAuthenticated = false;
        cloudProfileReady = false;
        discordUserId = null;
        cloudSaveRevision = null;
        authGeneration++;
        switchProfileScope("guest", { fresh: true });
        byId("new-run").disabled = false;
      }
    } catch (error) {
      if (playerStartedBeforeAuth) {
        status.textContent = "PUBLIC ACCESS · CLOUD SAVES TEMPORARILY UNAVAILABLE";
        return;
      }
      if (authGeneration !== activeCheckGeneration) return;
      // A login or cloud-save outage must never prevent anyone from playing.
      discordAuthenticated = false;
      cloudProfileReady = false;
      discordUserId = null;
      cloudSaveRevision = null;
      authGeneration++;
      switchProfileScope("guest", { fresh: true });
      byId("new-run").disabled = false;
      status.textContent = "PUBLIC ACCESS · CLOUD SAVES TEMPORARILY UNAVAILABLE";
      console.warn("Optional Discord session check failed:", error);
    } finally {
      if (window.location.search) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }

  byId("discord-login").addEventListener("click", () => {
    byId("auth-status").textContent = "CONNECTING TO DISCORD...";
    window.location.href = API_BASE + "/auth/discord";
  });

  byId("discord-logout").addEventListener("click", async () => {
    // Invalidate pending profile/session responses immediately, before any await.
    authGeneration++;
    discordAuthenticated = false;
    cloudProfileReady = false;
    discordUserId = null;
    cloudSaveRevision = null;
    switchProfileScope("guest", { fresh: true });
    byId("new-run").disabled = false;
    try {
      await cloudSaveQueue.catch(() => {});
      if (playtimeSessionId) await sendPlaytimePulse("end", playtimeSessionId).catch(() => {});
      if (playtimeTimer) clearInterval(playtimeTimer);
      playtimeSessionId = null;
      await fetch(API_BASE + "/auth/logout", {
        method: "POST",
        credentials: "include"
      });
    } catch (error) {
      console.warn("Could not contact the auth server during logout:", error);
    }
    byId("auth-status").textContent = "PUBLIC ACCESS · SIGN IN TO SAVE & LOAD PROGRESS";
    byId("auth-user").hidden = true;
    byId("discord-logout").hidden = true;
    byId("discord-login").hidden = false;
  });

  function displaySettings() {
    const s = window.riftboundSettings;
    byId("master-volume").value = s.masterVolume;
    byId("music-volume").value = s.musicVolume;
    byId("sfx-volume").value = s.sfxVolume;
    byId("screen-shake").checked = s.screenShake;
    byId("damage-numbers").checked = s.damageNumbers;
    byId("tower-ranges").checked = s.towerRanges;
    byId("low-effects").checked = !!s.lowEffects;
    byId("disable-trait-effects").checked = !!s.disableTraitEffects;
    byId("colorblind-mode").checked = !!s.colorblindMode;
    byId("skip-summon-animation").checked = !!s.skipSummonAnimation;
    byId("developer-mode").checked = !!s.developerMode;
    updateVolumeLabels();
  }

  function updateVolumeLabels() {
    ["master", "music", "sfx"].forEach(key => {
      byId(key + "-value").textContent = byId(key + "-volume").value + "%";
    });
  }

  function readSettings() {
    return {
      masterVolume: Number(byId("master-volume").value),
      musicVolume: Number(byId("music-volume").value),
      sfxVolume: Number(byId("sfx-volume").value),
      screenShake: byId("screen-shake").checked,
      damageNumbers: byId("damage-numbers").checked,
      towerRanges: byId("tower-ranges").checked,
      lowEffects: byId("low-effects").checked,
      disableTraitEffects: byId("disable-trait-effects").checked,
      colorblindMode: byId("colorblind-mode").checked,
      skipSummonAnimation: byId("skip-summon-animation").checked,
      developerMode: byId("developer-mode").checked
    };
  }

  function persistSettings() {
    try {
      localStorage.setItem("riftbound-settings", JSON.stringify(window.riftboundSettings));
    } catch (error) {
      console.warn("Could not save Riftbound settings:", error);
    }
  }

  function closeSettings() {
    settingsOverlay.hidden = true;
  }

  function hideScreens() {
    mainMenu.style.display = "none";
    if (hubScreen) hubScreen.hidden = true;
    if (modeScreen) modeScreen.hidden = true;
    gameScreen.hidden = true;
    if (campsiteScreen) campsiteScreen.hidden = true;
    byId("card-overlay").hidden = true;
    byId("act-reward-overlay").hidden = true;
    byId("progress-overlay").hidden = true;
    resultOverlay.hidden = true;
    settingsOverlay.hidden = true;
    document.dispatchEvent(new CustomEvent("riftbound:lobby-opened", {
      detail: { resultTitle: byId("result-title")?.textContent || "" }
    }));
  }

  function returnToMenu() {
    if (typeof stopGameLoop === "function") stopGameLoop();
    playMenuMusic();
    hideScreens();
    mainMenu.style.display = "flex";
    if (hubScreen) hubScreen.hidden = true;
    if (modeScreen) modeScreen.hidden = true;
    resultOverlay.hidden = true;
    settingsOverlay.hidden = true;
    byId("card-overlay").hidden = true;
    byId("act-reward-overlay").hidden = true;
  }

  function showHubView(view) {
    hubScreen?.classList.toggle("hub-view-contained", ["home","traits","summoning"].includes(view));
    if(view==="commanders")window.renderRiftboundCommanders?.();
    if(view==="traits")window.renderRiftboundTowerTraitHall?.();
    if(view==="inventory")window.renderRiftboundTowerInventory?.();
    if(view==="summoning")window.renderRiftboundTowerSummoning?.();
    if(view==="playtime")loadPlaytimeDashboard();
    document.querySelectorAll(".hub-view").forEach(section => {
      section.hidden = section.id !== "hub-" + view + "-view";
    });
    document.querySelectorAll("[data-hub-view]").forEach(button => {
      button.classList.toggle("active", button.dataset.hubView === view);
    });
    document.dispatchEvent(new CustomEvent("riftbound:hub-view", { detail: { view } }));
  }

  function openHub() {
    document.documentElement.classList.remove("expedition-active");
    document.body.classList.remove("expedition-active");
    if (typeof stopGameLoop === "function") stopGameLoop();
    playMenuMusic();
    hideScreens();
    hubScreen.hidden = false;
    showHubView("home");
    resultOverlay.hidden = true;
    settingsOverlay.hidden = true;
  }

  window.riftboundTutorialShowHubView = view => showHubView(view);
  function openSettings(){displaySettings();settingsOverlay.hidden=false;}
  byId("settings").addEventListener("click",openSettings);
  byId("close-settings").addEventListener("click", closeSettings);
  byId("trait-code-redeem").addEventListener("click", async () => {
    const input=byId("trait-code-input"),status=byId("trait-code-status"),button=byId("trait-code-redeem");
    button.disabled=true;status.textContent="CHECKING CODE...";
    try{
      const result=await window.riftboundRedeemTraitCode?.(input.value);
      status.textContent=result?.message||"CODE SYSTEM UNAVAILABLE";
      status.classList.toggle("code-success",!!result?.ok);
      if(result?.ok)input.value="";
    }finally{button.disabled=false;}
  });
  byId("save-settings").addEventListener("click", () => {
    window.riftboundSettings = readSettings();
    updateMusicVolume();
    persistSettings();
    if (typeof updateDeveloperModeUI === "function") updateDeveloperModeUI();
    closeSettings();
  });
  byId("reset-settings").addEventListener("click", () => {
    window.riftboundSettings = { ...DEFAULT_SETTINGS };
    updateMusicVolume();
    displaySettings();
    persistSettings();
    if (typeof updateDeveloperModeUI === "function") updateDeveloperModeUI();
  });
  settingsOverlay.addEventListener("click", event => {
    if (event.target === settingsOverlay) closeSettings();
  });
  ["master-volume", "music-volume", "sfx-volume"].forEach(id => {
    byId(id).addEventListener("input", () => {
      updateVolumeLabels();
      updateMusicVolume();
    });
  });
  byId("fullscreen-button").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch (error) {
      console.warn("Fullscreen is unavailable:", error);
    }
  });

  const MAIN_STAGE_DATA = [
    {area:1,name:"Verdant Woods",subtitle:"THE LAST FORTRESS",map:"assets/maps/verdant-reach/694113DC-F5EF-4E35-9A67-CF7714E3AE8F.png?v=story1-map-1",acts:[
      {name:"The Outskirts",boss:"Ursakar, the Hollow Bear",bossId:"hollow-bear"},
      {name:"The Briar Road",boss:"Fenrir, the Rift Alpha",bossId:"rift-alpha"},
      {name:"The Ancient Grove",boss:"The Ancient Treant",bossId:"treant"}
    ]},
    {area:2,name:"Ashen Wastes",subtitle:"THE SCORCHED CROSSING",map:"assets/maps/ashen-wastes/Mapa pixel art de fortaleza volcánica.png",acts:[
      {name:"The Cinder March",boss:"The Ashen Colossus",bossId:"ash-colossus"},
      {name:"The Scavenger Road",boss:"The Goblin Warlord",bossId:"goblin-warlord"},
      {name:"The Molten Approach",boss:"The Cinder Revenant",bossId:"cinder-revenant-boss"}
    ]},
    {area:3,name:"Frostbound Kingdom",subtitle:"THE FROZEN CITADEL",map:"assets/maps/frostbound-expanse/BE8371FF-F43A-4084-8936-4D476EB41552.png?v=frostbound-map-BE8371FF",acts:[
      {name:"The Frozen Pass",boss:"The Frost Wyrm",bossId:"frost-wyrm"},
      {name:"The Wraithwood",boss:"The Glacier Wraith",bossId:"glacier-wraith-boss"},
      {name:"The Shattered Road",boss:"The Riftbound Knight",bossId:"riftbound-knight"}
    ]},
    {area:4,name:"The Hollow Crown",subtitle:"THE FRACTURED REALM",map:"assets/maps/hollow-crown/0059A546-C38F-40A5-9553-638C7B07B9E0.png?v=hollow-crown-map-0059A546",acts:[
      {name:"The Split March",boss:"Fenrir, the Rift Alpha",bossId:"rift-alpha"},
      {name:"The Converging Paths",boss:"The Ashen Colossus",bossId:"ash-colossus"},
      {name:"The Hollow Throne",boss:"The Riftbound Knight",bossId:"riftbound-knight"}
    ]}
  ];
  let selectedMainArea = 1;
  let selectedMainAct = 1;

  function openModeSelector() {
    modeScreen.hidden = false;
    showModePicker();
    byId("mode-back").focus();
  }

  function showModePicker() {
    byId("mode-picker-panel").hidden = false;
    byId("mode-stage-panel").hidden = true;
    modeScreen.querySelectorAll("[data-mode]").forEach(card => card.setAttribute("aria-pressed","false"));
  }

  function storyProgress(){return window.getRiftboundStoryProgress?.()||{acts:Array.from({length:4},()=>[0,0,0])};}
  function storyActUnlocked(progress,area,act){return act===1||((progress.acts?.[area-1]?.[act-2]||0)>0);}
  function nextAvailableStoryAct(progress,area){
    const row=progress.acts?.[area-1]||[0,0,0];
    const next=row.findIndex(count=>!count);
    return next<0?3:next+1;
  }
  function renderMainAreaList() {
    const list = byId("mode-area-list");
    const progress=storyProgress();
    list.innerHTML = MAIN_STAGE_DATA.map(area => {
      const cleared=(progress.acts?.[area.area-1]||[0,0,0]).filter(count=>count>0).length;
      return `
      <button class="mode-area-card story-map-card${selectedMainArea===area.area?" selected":""}" data-area="${area.area}" type="button" aria-pressed="${selectedMainArea===area.area}">
        <span class="story-map-thumb"><img src="${area.map}" alt="" loading="lazy"></span>
        <span class="story-map-copy">
          <span class="mode-area-number">STORY 0${area.area} · ${cleared}/3 ACTS CLEARED</span>
          <strong>${area.name}</strong>
          <small>${area.subtitle}</small>
          <span class="mode-area-meta">3 ACTS · 45 WAVES · 3 BOSSES</span>
        </span>
      </button>`;
    }).join("");
    list.querySelectorAll("[data-area]").forEach(button => button.addEventListener("click", () => {
      selectedMainArea = Number(button.dataset.area);
      selectedMainAct = nextAvailableStoryAct(progress,selectedMainArea);
      renderMainAreaList();
      renderMainAreaDetail();
    }));
  }

  function renderMainAreaDetail() {
    const progress=storyProgress();
    const area = MAIN_STAGE_DATA.find(item => item.area === selectedMainArea) || MAIN_STAGE_DATA[0];
    const clears=progress.acts?.[area.area-1]||[0,0,0];
    const act=Math.max(1,Math.min(3,selectedMainAct));
    const selected=area.acts[act-1];
    const unlocked=storyActUnlocked(progress,area.area,act);
    const clearCount=clears[act-1]||0;
    byId("mode-stage-detail").innerHTML = `
      <p class="hub-eyebrow">STORY 0${area.area} · THREE-ACT CAMPAIGN</p>
      <h2>${area.name}</h2>
      <p class="mode-detail-subtitle">${area.subtitle}</p>
      <div class="story-act-grid">
        ${area.acts.map((item,index)=>{
          const actNumber=index+1,done=clears[index]||0,isUnlocked=storyActUnlocked(progress,area.area,actNumber),isSelected=act===actNumber;
          return `<button class="story-act-card ${isSelected?"selected":""} ${isUnlocked?"":"locked"} ${done?"cleared":""}" type="button" data-story-act="${actNumber}" aria-pressed="${isSelected}">
            <span class="story-act-kicker">ACT 0${actNumber} · ${done?"CLEARED ×"+done:isUnlocked?"AVAILABLE":"LOCKED"}</span>
            <strong>${item.name}</strong>
            <span class="story-act-boss">BOSS · ${item.boss}</span>
            <span class="story-act-reward">FIRST CLEAR · 100 GEMS · 600 GOLD</span>
            <small>REPLAY · 50 GEMS · 300 GOLD</small>
          </button>`;
        }).join("")}
      </div>
      <div class="story-act-detail">
        <div class="mode-detail-stat"><span>SELECTED ACT</span><strong>ACT 0${act} · 15 WAVES</strong></div>
        <div class="mode-detail-stat"><span>ACT GUARDIAN</span><strong>${selected.boss}</strong></div>
        <div class="mode-detail-stat"><span>COMPLETION REWARD</span><strong>${clearCount?"50 GEMS · 300 GOLD":"100 GEMS · 600 GOLD"}</strong></div>
        <p class="mode-reward-note">${unlocked?(clearCount?"This act is cleared. Replay it for the standard reward.":"Clear all 15 waves and defeat the act guardian to earn the first-clear reward."):"Defeat Act 0"+(act-1)+" in this story to unlock this act."}</p>
        <button id="mode-enter-stage" class="mode-enter-stage" type="button" ${unlocked?"":"disabled"}>${unlocked?(clearCount?"REPLAY ACT 0"+act:"BEGIN ACT 0"+act):"ACT LOCKED"} <span>→</span></button>
      </div>`;
    byId("mode-stage-detail").querySelectorAll("[data-story-act]").forEach(button=>button.addEventListener("click",()=>{
      selectedMainAct=Number(button.dataset.storyAct);
      renderMainAreaDetail();
    }));
    byId("mode-enter-stage").addEventListener("click", () => {
      if(unlocked)startMainExpedition(area.area,act);
    });
  }

  function openModeDetails(mode) {
    byId("mode-picker-panel").hidden = true;
    byId("mode-stage-panel").hidden = false;
    byId("mode-stage-kicker").textContent = mode === "main" ? "STORY CAMPAIGN · ACT SELECT" : mode.toUpperCase() + " · ACT SELECT";
    byId("mode-stage-main-content").hidden = mode !== "main";
    byId("riftbound-raid-map").hidden = mode !== "raids";
    byId("mode-coming-soon-content").hidden = mode === "main" || mode === "raids" || mode === "rifts";
    byId("rift-draft-panel").hidden = mode !== "rifts";
    if (mode === "rifts") {
      byId("mode-stage-eyebrow").textContent = "ROGUELIKE SURVIVAL";
      byId("mode-stage-title").textContent = "RIFTS";
      byId("mode-stage-intro").textContent = "Build a roster from your collection, adapt to mutations, and survive the endless Rift.";
      const commander = byId("rift-draft-commander");
      if (commander) commander.value = window.riftboundCommanderId || "warden";
      const best = window.getRiftboundRiftDraftBestWaves?.() || {};
      const canStart = window.canStartRiftDraft?.() === true;
      byId("rift-draft-start").disabled = !canStart;
      byId("rift-draft-entry-note").textContent = canStart ? "Bosses arrive every five waves. Defeat them for a stat-card draft and a free tower-draft reroll." : "You need an owned combat tower costing 100 gold or less. Return to the Command Sanctum and use Summoning first.";
      if (byId("rift-draft-best-wave")) byId("rift-draft-best-wave").textContent = "BEST WAVE · " + (Number(best[commander?.value || "warden"]) || 0);
    } else if (mode === "raids") {
      byId("mode-stage-eyebrow").textContent = "ENDGAME RAID";
      byId("mode-stage-title").textContent = "CHOOSE A RAID";
      byId("mode-stage-intro").textContent = "Select The Drowned Throne and choose one of its three raid acts.";
      window.renderRiftboundRaidMap?.();
    } else if (mode === "main") {
      byId("mode-stage-eyebrow").textContent = "THE FRONTIER";
      byId("mode-stage-title").textContent = "CHOOSE A REGION";
      byId("mode-stage-intro").textContent = "Choose a story and clear its three 15-wave acts in order. Every act ends with a guardian and its own rewards.";
      renderMainAreaList();
      renderMainAreaDetail();
    } else {
      const title = mode === "raids" ? "RAIDS" : "RIFTS";
      byId("mode-coming-title").textContent = title;
      byId("mode-stage-eyebrow").textContent = "MODE DETAILS";
      byId("mode-stage-title").textContent = title + " · COMING SOON";
      byId("mode-stage-intro").textContent = "This mode is planned, but does not have playable stages yet.";
      byId("mode-coming-description").textContent = mode === "raids"
        ? "Raid stages and their reward pools will appear here when the mode is implemented."
        : "Rift stages and their reward pools will appear here when the mode is implemented.";
    }
  }

  function closeModeSelector() {
    modeScreen.hidden = true;
    byId("hub-play").focus();
  }

  window.openRiftboundRaidSelector = function(){
    openModeSelector();
    openModeDetails("raids");
  };

  window.startRiftboundTutorialBattle = function(){
    try {
      if (typeof window.startRiftboundNewRun !== "function") throw new Error("Game engine unavailable.");
      modeScreen.hidden = true; stopMenuMusic(); setMusicTrack("battle");
      const started=window.startRiftboundNewRun(1,1,{allowEmptyTeam:true});
      if(started===false)throw new Error("Tutorial battle could not be initialized.");
      hideScreens(); gameScreen.hidden = false;
      document.documentElement.classList.add("expedition-active"); document.body.classList.add("expedition-active");
      initBattlefield();
    } catch(error) { console.error("Could not start tutorial battle:",error); openHub(); }
  };
  window.riftboundTutorialReturnToHub = function(){
    document.documentElement.classList.remove("expedition-active"); document.body.classList.remove("expedition-active");
    openHub();
  };
  window.riftboundAbandonTutorialBattle = function(){ if(window.isRiftboundRunActive?.())window.abandonRiftboundRun?.(); };

  function startMainExpedition(area = 1, act = 1) {
    const activeRun=!!window.isRiftboundRunActive?.();
    if (activeRun && !window.confirm("Starting a new expedition will abandon your current expedition. Continue?")) return;
    try {
      if (typeof window.startRiftboundNewRun !== "function") {
        throw new Error("The game engine did not expose the new-run function.");
      }
      const progress=storyProgress();
      if(!storyActUnlocked(progress,area,act))return;
      modeScreen.hidden = true;
      stopMenuMusic();
      setMusicTrack("battle");
      window.startRiftboundNewRun(area,act);
      hideScreens();
      gameScreen.hidden = false;
      document.documentElement.classList.add("expedition-active");
      document.body.classList.add("expedition-active");
      initBattlefield();
    } catch (error) {
      document.documentElement.classList.remove("expedition-active");
      document.body.classList.remove("expedition-active");
      console.error("Could not start a Riftbound expedition:", error);
      gameScreen.hidden = true;
      hubScreen.hidden = false;
      modeScreen.hidden = true;
      showHubView("home");
      console.error("Riftbound could not start the expedition.");
    }
  }

  document.addEventListener("riftbound:replay-current-run",event=>{
    const detail=event.detail||{};
    if(Number(detail.raidStage)>0){
      try{
        if(window.startRiftboundRaidRun?.(Number(detail.raidStage))!==true)return;
        modeScreen.hidden=true;stopMenuMusic();setMusicTrack("battle");hideScreens();gameScreen.hidden=false;
        document.documentElement.classList.add("expedition-active");document.body.classList.add("expedition-active");initBattlefield();
      }catch(error){console.error("Could not replay the raid:",error);openHub();}
      return;
    }
    startMainExpedition(Number(detail.area)||1,Number(detail.act)||1);
  });

  window.returnRiftboundToStoryMenu=function(){
    document.documentElement.classList.remove("expedition-active");
    document.body.classList.remove("expedition-active");
    mainMenu.style.display="none";
    gameScreen.hidden=true;
    hubScreen.hidden=false;
    modeScreen.hidden=false;
    byId("act-reward-overlay").hidden=true;
    byId("result-overlay").hidden=true;
    byId("card-overlay").hidden=true;
    selectedMainAct=nextAvailableStoryAct(storyProgress(),selectedMainArea);
    playMenuMusic();
    openModeDetails("main");
  };

  byId("new-run").addEventListener("click", () => {
    playerStartedBeforeAuth = true;
    // Battlefield assets are loaded selectively after the player chooses a stage.
    const equipped=(window.getRiftboundTowerTeamInstances?.()||[]).some(unit=>unit&&unit.towerId);
    // Players with no equipped units must be able to enter the guided tutorial,
    // even if an older save marked the tutorial as completed or skipped.
    if (!equipped || window.riftboundTutorialShouldStart?.()) { window.riftboundStartTutorial?.(); return; }
    openHub();
  });
  byId("mode-back").addEventListener("click", closeModeSelector);
  byId("mode-screen").addEventListener("click", event => {
    if (event.target === modeScreen) closeModeSelector();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modeScreen.hidden) closeModeSelector();
  });
  modeScreen.querySelectorAll("[data-mode]").forEach(card => {
    card.addEventListener("click", () => openModeDetails(card.dataset.mode));
  });
  byId("rift-draft-commander").addEventListener("change", event => {
    const best = window.getRiftboundRiftDraftBestWaves?.() || {};
    byId("rift-draft-best-wave").textContent = "BEST WAVE · " + (Number(best[event.target.value]) || 0);
  });
  byId("rift-draft-start").addEventListener("click", () => {
    if (window.isRiftboundRunActive?.() && !window.confirm("Starting Rifts will abandon your current expedition. Continue?")) return;
    try {
      const started = window.startRiftboundRiftDraftRun?.(byId("rift-draft-commander").value);
      if (started !== true) { window.alert("Rifts could not start. Make sure you own at least one tower."); return; }
      modeScreen.hidden = true; stopMenuMusic(); setMusicTrack("battle"); hideScreens();
      gameScreen.hidden = false;
      document.documentElement.classList.add("expedition-active"); document.body.classList.add("expedition-active");
      initBattlefield();
    } catch (error) {
      console.error("Could not start Rifts:", error);
      window.alert("Rifts could not start. Check the console for details.");
    }
  });
  byId("mode-stage-back").addEventListener("click", showModePicker);
  byId("hub-back").addEventListener("click", returnToMenu);
  document.addEventListener("click", event => {
    const button = event.target.closest?.("[data-hub-view]");
    if (!button || !hubScreen || hubScreen.hidden) return;
    showHubView(button.dataset.hubView);
  });
  byId("hub-play").addEventListener("click", openModeSelector);
  byId("tower-options")?.addEventListener("click", event => {
    const button=event.target.closest(".tower-button");
    if(button&&!button.disabled)selectTower(button.dataset.tower,button.dataset.unitUid);
  });
  document.addEventListener("keydown",event=>{
    if(!gameScreen||gameScreen.hidden||event.ctrlKey||event.metaKey||event.altKey)return;
    const target=event.target;
    if(target&&(target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(target.tagName)))return;
    if(!/^[1-6]$/.test(event.key))return;
    const slot=byId("tower-options")?.querySelectorAll(".tower-button")[Number(event.key)-1];
    if(slot&&!slot.disabled){event.preventDefault();selectTower(slot.dataset.tower,slot.dataset.unitUid);}
  });
  byId("leave-battle").addEventListener("click", () => {
    if (window.confirm("Return to the lobby? Your current expedition will be abandoned and cannot be resumed.")) {
      window.abandonRiftboundRun?.();
      openHub();
      window.renderRiftboundCommanders?.();
    }
  });
  byId("result-replay").addEventListener("click",()=>window.riftboundReplayCurrentRun?.());
  byId("act-reward-replay").addEventListener("click",()=>window.riftboundReplayCurrentRun?.());
  byId("result-continue").addEventListener("click", () => openHub());
  byId("act-reward-continue").addEventListener("click",()=>window.continueRiftboundAfterActReward?.());
  byId("result-stats-toggle").addEventListener("click", () => {
    const panel = byId("result-stats");
    panel.hidden = !panel.hidden;
    byId("result-stats-toggle").textContent = panel.hidden ? "VIEW RUN STATISTICS" : "HIDE RUN STATISTICS";
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !settingsOverlay.hidden) closeSettings();
  });

  displaySettings();
  // Guest play is available immediately; optional Discord restoration continues in the background.
  byId("new-run").disabled = false;
  checkDiscordSession();
})();
