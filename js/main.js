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

  // Central audio manager. All tracks are local WAV files in assets/audio.
  const musicTracks = {
    menu: new Audio("assets/audio/music/menu.wav"),
    battle: new Audio("assets/audio/music/battle.wav"),
    boss: new Audio("assets/audio/music/boss.wav"),
    campfire: new Audio("assets/audio/music/campfire.wav"),
    exploration: new Audio("https://opengameart.org/sites/default/files/Exploration_0.mp3"),
    harvest: new Audio("https://opengameart.org/sites/default/files/harvestseason_2.mp3"),
    medievalBattle: new Audio("https://opengameart.org/sites/default/files/battle_8.mp3"),
    minstrel: new Audio("https://opengameart.org/sites/default/files/Minstrel_Dance_0.mp3")
  };
  const musicPlaylists = {
    menu: ["menu","exploration","minstrel","harvest","campfire"],
    battle: ["battle","medievalBattle","exploration","harvest","minstrel"],
    boss: ["boss","medievalBattle","battle","exploration"],
    campfire: ["campfire","harvest","minstrel","exploration"]
  };
  Object.values(musicTracks).forEach(track => {
    track.loop = false;
    track.preload = track.src.startsWith("http") ? "none" : "auto";
  });
  const soundEffects = {
    click: new Audio("assets/audio/sfx/ui-click.wav"),
    build: new Audio("assets/audio/sfx/tower-build.wav"),
    defeat: new Audio("assets/audio/sfx/enemy-defeat.wav"),
    impact: new Audio("assets/audio/sfx/heavy-impact.wav"),
    wave: new Audio("assets/audio/sfx/wave-start.wav")
  };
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
    Object.values(musicTracks).forEach(track => { track.volume = volume; });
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
    activePlaylistName = name;
    activeMusicName = (musicPlaylists[name]||[name])[0];
    updateMusicVolume();
    Object.entries(musicTracks).forEach(([key, track]) => {
      if (key !== activeMusicName) { track.pause(); track.currentTime = 0; }
    });
    startActiveMusic();
  }

  function playMenuMusic() { setMusicTrack("menu"); }
  function stopMenuMusic() {
    Object.values(musicTracks).forEach(track => track.pause());
  }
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
  let playtimeSessionId = null;
  let playtimeTimer = null;
  let lastPlaytimeActivity = Date.now();
  let playtimeAnalytics = null;
  // Serialize profile writes so a slower, older request can never overwrite a newer save.
  let cloudSaveQueue = Promise.resolve();
  async function loadCloudSave() {
    try {
      const response = await fetch(API_BASE + "/api/save", { credentials: "include" });
      if (!response.ok) throw new Error("Player profile could not be loaded.");
      const data = await response.json();
      // Accept both the current API response and the nested save shape used by
      // older deployments. The tower collection is restored explicitly so it
      // cannot be lost if the progression wrapper is unavailable or stale.
      const progression = data.progression || data.save?.progression || null;
      if (progression && typeof window.loadRiftboundProgression === "function") {
        window.loadRiftboundProgression(progression);
      }
      if (progression?.towerCollection && typeof window.loadRiftboundTowerCollection === "function") {
        window.loadRiftboundTowerCollection(progression.towerCollection);
      }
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
    if (!discordAuthenticated) return Promise.resolve(false);
    return window.riftboundQueueCloudWrite(async () => {
      const progression = typeof window.getRiftboundProgressionExport === "function"
        ? window.getRiftboundProgressionExport()
        : null;
      // Export the collection directly as well as through the progression
      // wrapper. This makes unit ownership, equipped UIDs, wallet and pity
      // explicit in every cloud save.
      if (progression && typeof window.getRiftboundTowerCollectionExport === "function") {
        progression.towerCollection = window.getRiftboundTowerCollectionExport();
      }
      const payload = JSON.stringify({
        save: {
          version: 1,
          run: null,
          settings: window.riftboundSettings,
          progression
        }
      });
      const response = await fetch(API_BASE + "/api/save", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: payload,
        keepalive: true
      });
      if (!response.ok) throw new Error("Save request failed (" + response.status + ").");
      byId("auth-status").textContent = "CLOUD PROFILE SAVED";
      return true;
    }).catch(error => {
      console.error("Could not save Riftbound profile:", error);
      byId("auth-status").textContent = "CLOUD SAVE FAILED · TRY AGAIN LATER";
      return false;
    });
  };

  window.riftboundCloudSaveProfile = async () => window.riftboundCloudSave();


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
    const status = byId("auth-status");
    const login = byId("discord-login");
    const logout = byId("discord-logout");
    const userLabel = byId("auth-user");

    // Riftbound is public: Discord is optional and is only used for cloud profiles.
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
      const data = await response.json();
      if (response.ok && data.authenticated) {
        discordAuthenticated = true;
        startPlaytimeTracking();
        checkPlaytimeAdminAccess();
        status.textContent = "CLOUD SAVE CONNECTED · LOADING PROGRESS";
        userLabel.textContent = "SIGNED IN AS " + (data.user?.username || "DISCORD USER");
        userLabel.hidden = false;
        logout.hidden = false;
        login.hidden = true;
        const cloud = await loadCloudSave();
        if (cloud?.save?.settings) {
          window.riftboundSettings = { ...DEFAULT_SETTINGS, ...cloud.save.settings };
          persistSettings();
          displaySettings();
          if (typeof updateDeveloperModeUI === "function") updateDeveloperModeUI();
        }
        if (cloud && typeof window.riftboundCloudSaveProfile === "function") window.riftboundCloudSaveProfile();
      } else {
        discordAuthenticated = false;
      }
    } catch (error) {
      // A login or cloud-save outage must never prevent anyone from playing.
      discordAuthenticated = false;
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
    try {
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
    discordAuthenticated = false;
    byId("new-run").disabled = false;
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
  }

  function openHub() {
    if(document.fullscreenElement&&document.exitFullscreen){document.exitFullscreen().catch(error=>console.info("Could not exit fullscreen:",error));}
    if (typeof stopGameLoop === "function") stopGameLoop();
    playMenuMusic();
    hideScreens();
    hubScreen.hidden = false;
    showHubView("home");
    resultOverlay.hidden = true;
    settingsOverlay.hidden = true;
  }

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
  const fullscreenRequiredOverlay=byId("fullscreen-required-overlay");
  const returnToFullscreenButton=byId("return-to-fullscreen");
  returnToFullscreenButton?.addEventListener("click", async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch (error) {
      console.warn("Fullscreen is unavailable:", error);
    }
  });
  document.addEventListener("fullscreenchange", () => {
    const expeditionActive=!!gameScreen&&!gameScreen.hidden;
    const needsFullscreen=expeditionActive&&!document.fullscreenElement;
    if(fullscreenRequiredOverlay)fullscreenRequiredOverlay.hidden=!needsFullscreen;
    document.body.classList.toggle("fullscreen-required",needsFullscreen);
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
      const game=document.getElementById("game-screen");
      if(game&&!game.hidden)game.getBoundingClientRect();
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
    {area:1,name:"Verdant Woods",subtitle:"The Last Fortress",boss:"Ursakar, the Hollow Bear",routes:[
      {name:"The Outskirts",kind:"STAGE",reward:"Waves 1–5 · +2 gems · +25 gold"},
      {name:"The Briar Road",kind:"STAGE",reward:"Waves 6–10 · +3 gems · +30 gold"},
      {name:"The Ancient Grove",kind:"STAGE",reward:"Waves 11–15 · +3 gems · +35 gold"},
      {name:"The Fallen Keep",kind:"STAGE",reward:"Waves 16–20 · +4 gems · +40 gold"},
      {name:"The Guardian's Approach",kind:"STAGE",reward:"Waves 21–25 · +4 gems · +45 gold"},
      {name:"Ursakar, the Hollow Bear",kind:"BOSS",reward:"Wave 30 · +100 gems · +600 gold on first clear"}
    ]},
    {area:2,name:"Ashen Wastes",subtitle:"The Scorched Crossing",boss:"The Ashen Colossus",routes:[
      {name:"The Cinder March",kind:"STAGE",reward:"Waves 1–5 · +2 gems · +25 gold"},
      {name:"The Scavenger Road",kind:"STAGE",reward:"Waves 6–10 · +3 gems · +30 gold"},
      {name:"The Ashen Ruins",kind:"STAGE",reward:"Waves 11–15 · +3 gems · +35 gold"},
      {name:"The Molten Approach",kind:"STAGE",reward:"Waves 16–20 · +4 gems · +40 gold"},
      {name:"The Colossus Gate",kind:"STAGE",reward:"Waves 21–25 · +4 gems · +45 gold"},
      {name:"The Ashen Colossus",kind:"BOSS",reward:"Wave 30 · +100 gems · +600 gold on first clear"}
    ]},
    {area:3,name:"Frostbound Kingdom",subtitle:"The Frozen Citadel",boss:"The Riftbound Knight",routes:[
      {name:"The Frozen Pass",kind:"STAGE",reward:"Waves 1–5 · +2 gems · +25 gold"},
      {name:"The Wraithwood",kind:"STAGE",reward:"Waves 6–10 · +3 gems · +30 gold"},
      {name:"The Shattered Road",kind:"STAGE",reward:"Waves 11–15 · +3 gems · +35 gold"},
      {name:"The Frozen Citadel",kind:"STAGE",reward:"Waves 16–20 · +4 gems · +40 gold"},
      {name:"The Rift Gate",kind:"STAGE",reward:"Waves 21–25 · +4 gems · +45 gold"},
      {name:"The Riftbound Knight",kind:"BOSS",reward:"Wave 30 · +100 gems · +600 gold on first clear"}
    ]}
  ];
  let selectedMainArea = 1;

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

  function renderMainAreaList() {
    const list = byId("mode-area-list");
    const storyProgress=window.getRiftboundStoryProgress?.()||{clears:[0,0,0]};
    list.innerHTML = MAIN_STAGE_DATA.map(area => {
      const cleared=(storyProgress.clears||[])[area.area-1]||0;
      return `
      <button class="mode-area-card${selectedMainArea===area.area?" selected":""}" data-area="${area.area}" type="button" aria-pressed="${selectedMainArea===area.area}">
        <span class="mode-area-number">ACT 0${area.area} ${cleared?"· CLEARED ×"+cleared:"· FIRST CLEAR AVAILABLE"}</span>
        <strong>${area.name}</strong>
        <small>${area.subtitle}</small>
        <span class="mode-area-meta">30 WAVES · ACT BOSS: ${area.boss}</span>
        <span class="mode-area-reward">${cleared?"REPEAT CLEAR · 50 GEMS · 300 GOLD":"FIRST CLEAR · 100 GEMS · 600 GOLD"}</span>
      </button>`;
    }).join("");
    list.querySelectorAll("[data-area]").forEach(button => button.addEventListener("click", () => {
      selectedMainArea = Number(button.dataset.area);
      renderMainAreaList();
      renderMainAreaDetail();
    }));
  }

  function renderMainAreaDetail() {
    const area = MAIN_STAGE_DATA.find(item => item.area === selectedMainArea) || MAIN_STAGE_DATA[0];
    byId("mode-stage-detail").innerHTML = `
      <p class="hub-eyebrow">REGION 0${area.area} · 30 WAVES</p>
      <h2>${area.name}</h2>
      <p class="mode-detail-subtitle">${area.subtitle}</p>
      <div class="mode-detail-stat"><span>EXPEDITION LENGTH</span><strong>30 WAVES</strong></div>
      <div class="mode-detail-stat"><span>ACT BOSS</span><strong>${area.boss}</strong></div>
      <div class="mode-detail-stat"><span>FIRST CLEAR REWARD</span><strong>${((window.getRiftboundStoryProgress?.().clears||[])[area.area-1]||0)>0?"50 GEMS · 300 GOLD":"100 GEMS · 600 GOLD"}</strong></div>
      <div class="mode-route-list">
        <h3>ACT STAGES · BOSS AT WAVE 30</h3>
        ${area.routes.map(route => `
          <article class="mode-route-row ${route.kind==="BOSS"?"boss":""}">
            <span class="mode-route-kind">${route.kind==="BOSS"?"BOSS":"STAGE"}</span>
            <div><strong>${route.name}</strong><small>${route.reward}</small></div>
          </article>`).join("")}
      </div>
      <p class="mode-reward-note">Defeat the act boss at wave 30. First completion grants double the displayed reward; later clears grant the standard act reward.</p>
      <button id="mode-enter-stage" class="mode-enter-stage" type="button">BEGIN THIS REGION <span>→</span></button>`;
    byId("mode-enter-stage").addEventListener("click", () => startMainExpedition(selectedMainArea));
  }

  function openModeDetails(mode) {
    byId("mode-picker-panel").hidden = true;
    byId("mode-stage-panel").hidden = false;
    byId("mode-stage-kicker").textContent = mode.toUpperCase() + " · STAGE SELECT";
    byId("mode-stage-main-content").hidden = mode !== "main";
    byId("riftbound-raid-map").hidden = mode !== "raids";
    byId("mode-coming-soon-content").hidden = mode === "main" || mode === "raids";
    if (mode === "raids") {
      byId("mode-stage-eyebrow").textContent = "ENDGAME · THREE STAGES";
      byId("mode-stage-title").textContent = "THE SHATTERED RIFT";
      byId("mode-stage-intro").textContent = "Clear each stage to unlock the next. Earn rare materials and challenge Vael’Zhar.";
      window.renderRiftboundRaidMap?.();
    } else if (mode === "main") {
      byId("mode-stage-eyebrow").textContent = "THE FRONTIER";
      byId("mode-stage-title").textContent = "CHOOSE A REGION";
      byId("mode-stage-intro").textContent = "Choose an act. Defend through 30 waves, claim stage rewards, then face its boss.";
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

  function startMainExpedition(area = 1) {
    const activeRun=!!window.isRiftboundRunActive?.();
    if (activeRun && !window.confirm("Starting a new expedition will abandon your current expedition. Continue?")) return;
    try {
      if (typeof window.startRiftboundNewRun !== "function") {
        throw new Error("The game engine did not expose the new-run function.");
      }
      modeScreen.hidden = true;
      stopMenuMusic();
      setMusicTrack("battle");
      window.startRiftboundNewRun(area);
      hideScreens();
      gameScreen.hidden = false;
      if(document.documentElement.requestFullscreen&&!document.fullscreenElement){document.documentElement.requestFullscreen().catch(error=>console.info("Fullscreen request was not accepted:",error));}
      initBattlefield();
    } catch (error) {
      console.error("Could not start a Riftbound expedition:", error);
      gameScreen.hidden = true;
      hubScreen.hidden = false;
      modeScreen.hidden = true;
      showHubView("home");
      console.error("Riftbound could not start the expedition.");
    }
  }

  byId("new-run").addEventListener("click", openHub);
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
  byId("mode-stage-back").addEventListener("click", showModePicker);
  byId("hub-back").addEventListener("click", returnToMenu);
  document.querySelectorAll("[data-hub-view]").forEach(button => {
    button.addEventListener("click", () => showHubView(button.dataset.hubView));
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
  byId("new-run").disabled = false;
  checkDiscordSession();
})();
