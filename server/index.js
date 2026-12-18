import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import pg from "pg";
const { Pool } = pg;

const app = express();
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === "production";

const {
  DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET,
  DISCORD_REDIRECT_URI,
  FRONTEND_ORIGIN,
  SESSION_SECRET,
  DATABASE_URL,
  PLAYTIME_ADMIN_DISCORD_ID
} = process.env;

const required = {
  DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET,
  DISCORD_REDIRECT_URI,
  FRONTEND_ORIGIN,
  SESSION_SECRET,
  DATABASE_URL
};

const missing = Object.entries(required)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

if (SESSION_SECRET.length < 32) {
  console.error("SESSION_SECRET must be at least 32 characters long.");
  process.exit(1);
}

const SESSION_COOKIE = "riftbound_session";
const STATE_COOKIE = "riftbound_oauth_state";
const SESSION_MAX_AGE_MS = 60 * 60 * 1000;
const encryptionKey = crypto.createHash("sha256").update(SESSION_SECRET).digest();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin: FRONTEND_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE"]
}));
app.use(express.json({ limit: "128kb" }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false
});
app.use("/auth", authLimiter);

function cookieOptions(maxAge, sameSite = "none") {
  return {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: IS_PRODUCTION ? sameSite : "lax",
    path: "/",
    maxAge
  };
}

function encryptSession(payload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

function decryptSession(value) {
  try {
    const data = Buffer.from(value, "base64url");
    if (data.length < 29) return null;

    const iv = data.subarray(0, 12);
    const tag = data.subarray(12, 28);
    const encrypted = data.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey, iv);
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]).toString("utf8");

    return JSON.parse(decrypted);
  } catch {
    return null;
  }
}

function setSessionCookie(res, payload, maxAge) {
  res.cookie(SESSION_COOKIE, encryptSession(payload), cookieOptions(maxAge));
}

function clearAuthCookies(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions(0));
  res.clearCookie(STATE_COOKIE, cookieOptions(0, "lax"));
}

function frontendRedirect(res, status) {
  const frontendPath = IS_PRODUCTION ? "/Riftbound1.0/" : "/";
  return res.redirect(`${FRONTEND_ORIGIN}${frontendPath}?discord=${encodeURIComponent(status)}`);
}

async function discordRequest(path, accessToken) {
  const response = await fetch(`https://discord.com/api/v10${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(10000)
  });

  if (!response.ok) {
    const error = new Error(`Discord API returned ${response.status}`);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

function getCookie(req, name) {
  const header = req.headers.cookie || "";
  const entry = header.split(";").map(part => part.trim())
    .find(part => part.startsWith(`${name}=`));
  if (!entry) return null;

  try {
    return decodeURIComponent(entry.slice(name.length + 1));
  } catch {
    return null;
  }
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "riftbound-auth", build: "cloud-save-validation-2026-12-17" });
});

app.get("/auth/discord", (_req, res) => {
  const state = crypto.randomBytes(24).toString("hex");
  res.cookie(STATE_COOKIE, state, cookieOptions(10 * 60 * 1000, "lax"));

  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    response_type: "code",
    redirect_uri: DISCORD_REDIRECT_URI,
    scope: "identify",
    state
  });

  res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
});

app.get("/auth/discord/callback", async (req, res) => {
  const { code, state, error } = req.query;
  const savedState = getCookie(req, STATE_COOKIE);
  res.clearCookie(STATE_COOKIE, cookieOptions(0, "lax"));

  if (error) return frontendRedirect(res, "cancelled");

  if (
    typeof code !== "string" ||
    typeof state !== "string" ||
    typeof savedState !== "string" ||
    state.length !== savedState.length ||
    !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(savedState))
  ) {
    clearAuthCookies(res);
    return frontendRedirect(res, "login-error");
  }

  try {
    const tokenResponse = await fetch("https://discord.com/api/v10/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: DISCORD_REDIRECT_URI
      }),
      signal: AbortSignal.timeout(10000)
    });

    if (!tokenResponse.ok) {
      throw new Error("Discord token exchange failed.");
    }

    const tokenData = await tokenResponse.json();
    if (!tokenData.access_token || !Number.isFinite(tokenData.expires_in)) {
      throw new Error("Discord returned an invalid token response.");
    }

    const user = await discordRequest("/users/@me", tokenData.access_token);
    const remainingTokenMs = Math.max(0, tokenData.expires_in * 1000);
    const cookieMaxAge = Math.min(SESSION_MAX_AGE_MS, remainingTokenMs);

    if (cookieMaxAge <= 0) {
      throw new Error("Discord access token is already expired.");
    }

    setSessionCookie(res, {
      accessToken: tokenData.access_token,
      userId: user.id,
      username: user.global_name || user.username,
      expiresAt: Date.now() + remainingTokenMs
    }, cookieMaxAge);

    return frontendRedirect(res, "success");
  } catch (error) {
    console.error("Discord login failed:", error.message);
    clearAuthCookies(res);
    return frontendRedirect(res, "login-error");
  }
});

app.get("/api/session", async (req, res) => {
  const rawSession = getCookie(req, SESSION_COOKIE);
  const session = rawSession ? decryptSession(rawSession) : null;

  if (!session?.accessToken || !session?.userId || Date.now() >= session.expiresAt) {
    clearAuthCookies(res);
    return res.status(401).json({ authenticated: false, reason: "not-authenticated" });
  }

  try {
    const user = await discordRequest("/users/@me", session.accessToken);
    return res.json({
      authenticated: true,
      user: {
        id: user.id,
        username: user.global_name || user.username
      }
    });
  } catch (error) {
    clearAuthCookies(res);
    const status = error.status === 401 || error.status === 404 ? 401 : 503;
    return res.status(status).json({
      authenticated: false,
      reason: status === 401 ? "discord-session-expired" : "verification-unavailable"
    });
  }
});

app.post("/auth/logout", (_req, res) => {
  clearAuthCookies(res);
  res.json({ ok: true });
});


const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: IS_PRODUCTION ? { rejectUnauthorized: false } : undefined,
  max: 5,
  connectionTimeoutMillis: 10000
});

async function verifiedSaveUser(req) {
  const raw = getCookie(req, SESSION_COOKIE);
  const session = raw ? decryptSession(raw) : null;
  if (!session?.accessToken || !session?.userId || Date.now() >= session.expiresAt) {
    return { ok: false, status: 401, error: "not-authenticated" };
  }
  try {
    return { ok: true, userId: session.userId };
  } catch (error) {
    const status = error.status === 401 || error.status === 404 ? 401 : 503;
    return { ok: false, status, error: status === 401 ? "discord-session-expired" : "verification-unavailable" };
  }
}

function cleanSave(body) {
  if (!body || typeof body !== "object" || !body.save || typeof body.save !== "object") return null;
  const save = body.save;
  if (save.version !== 1 || JSON.stringify(save).length > 100000) return null;

  // A profile write is a complete replacement, not a partial patch. Reject
  // missing or incorrectly shaped permanent sections before touching the DB.
  const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const inputProgression = save.progression;
  if (!isRecord(inputProgression)
    || !isRecord(inputProgression.classes)
    || !isRecord(inputProgression.traits)
    || !isRecord(inputProgression.traits.owned)
    || !isRecord(inputProgression.towerCollection)
    || !Array.isArray(inputProgression.towerCollection.owned)
    || !Array.isArray(inputProgression.towerCollection.team)) {
    return null;
  }

  // Unfinished expeditions are intentionally never stored or restored.
  const cleanRun = null;
  const settingKeys = ["masterVolume", "musicVolume", "sfxVolume", "screenShake", "damageNumbers", "towerRanges", "developerMode"];
  const settings = {};
  if (save.settings && typeof save.settings === "object") {
    for (const key of settingKeys) if (Object.hasOwn(save.settings, key)) settings[key] = save.settings[key];
  }
  const classIds = ["warden", "arcanist", "huntmaster", "treasurer", "pyromancer", "necromancer"];
  const traitIds = ["bulwarks-oath", "hawks-eye", "coin-scent", "stonebound", "frost-sigil", "ember-heart", "soul-conduit", "siege-savant", "rift-tactician", "golden-forge", "ashen-covenant", "worldbreaker", "crown-of-embers", "eclipse-engine", "soul-of-the-kingdom"];
  const input = save.progression && typeof save.progression === "object" ? save.progression : {};
  const sourceTraits = input.traits && typeof input.traits === "object" ? input.traits : {};
  const owned = {};
  if (sourceTraits.owned && typeof sourceTraits.owned === "object") {
    for (const [id, count] of Object.entries(sourceTraits.owned)) if (traitIds.includes(id) && Number.isFinite(Number(count)) && Number(count) > 0) owned[id] = 1;
  }
  const progression = {
    equippedTrait: traitIds.includes(input.equippedTrait) ? input.equippedTrait : null,
    traits: {
      rolls: Number.isFinite(sourceTraits.rolls) ? Math.max(0, Math.min(1000000, Math.floor(sourceTraits.rolls))) : 0,
      pityLegendary: Number.isFinite(sourceTraits.pityLegendary) ? Math.max(0, Math.min(49, Math.floor(sourceTraits.pityLegendary))) : 0,
      pityMythic: Number.isFinite(sourceTraits.pityMythic) ? Math.max(0, Math.min(1499, Math.floor(sourceTraits.pityMythic))) : 0,
      totalRolls: Number.isFinite(sourceTraits.totalRolls) ? Math.max(0, Math.min(100000000, Math.floor(sourceTraits.totalRolls))) : 0,
      towerTraitSystemVersion: 2,
      owned,
      redeemedCodes: Array.isArray(sourceTraits.redeemedCodes) ? sourceTraits.redeemedCodes.filter(code => typeof code === "string").map(code => code.toUpperCase()).slice(0, 100) : []
    },
    classes: {}
  };
  const commanderInput = input.commanderProfile && typeof input.commanderProfile === "object" ? input.commanderProfile : null;
  if (commanderInput) {
    const commanderIds = classIds;
    const sourceCommanderProgress = commanderInput.progression && typeof commanderInput.progression === "object" ? commanderInput.progression : {};
    const commanderSkills = {};
    for (const id of commanderIds) {
      const source = sourceCommanderProgress.commanders?.[id] || {};
      commanderSkills[id] = {};
      for (const key of ["fortressHp", "cooldown", "damage", "range"]) {
        if (Number.isFinite(Number(source[key]))) commanderSkills[id][key] = Math.max(0, Math.min(5, Math.floor(Number(source[key]))));
      }
    }
    progression.commanderProfile = {
      selectedId: commanderIds.includes(commanderInput.selectedId) ? commanderInput.selectedId : "warden",
      progression: {
        points: Number.isFinite(Number(sourceCommanderProgress.points)) ? Math.max(0, Math.min(10000, Math.floor(Number(sourceCommanderProgress.points)))) : 0,
        commanders: commanderSkills
      }
    };
  }
  for (const id of classIds) {
    const source = input.classes?.[id] || {};
    const nodes = {};
    if (source.nodes && typeof source.nodes === "object") {
      for (const [key, value] of Object.entries(source.nodes)) if (/^[a-z-]{2,40}$/.test(key) && Number.isFinite(value)) nodes[key] = Math.max(0, Math.min(5, Math.floor(value)));
    }
    const choices = {};
    if (source.choices && typeof source.choices === "object") {
      for (const level of ["5", "10", "15", "20"]) if (typeof source.choices[level] === "string" && source.choices[level].length <= 80) choices[level] = source.choices[level];
    }
    progression.classes[id] = {
      xp: Number.isFinite(source.xp) ? Math.max(0, Math.min(10000000, source.xp)) : 0,
      level: Number.isFinite(source.level) ? Math.max(1, Math.min(100, Math.floor(source.level))) : 1,
      skillPoints: Number.isFinite(source.skillPoints) ? Math.max(0, Math.min(10000, Math.floor(source.skillPoints))) : 0,
      spentPoints: Number.isFinite(source.spentPoints) ? Math.max(0, Math.min(10000, Math.floor(source.spentPoints))) : 0,
      totalXp: Number.isFinite(source.totalXp) ? Math.max(0, Math.min(10000000, source.totalXp)) : 0,
      nodes, choices
    };
  }
  const tutorialInput = input.tutorial && typeof input.tutorial === "object" ? input.tutorial : null;
  if (tutorialInput) {
    progression.tutorial = {
      step: typeof tutorialInput.step === "string" && /^[a-z-]{1,40}$/.test(tutorialInput.step) ? tutorialInput.step : "welcome",
      completed: !!tutorialInput.completed,
      skipped: !!tutorialInput.skipped,
      freeSummonGranted: !!tutorialInput.freeSummonGranted
    };
  }
  const sourceCollection = input.towerCollection && typeof input.towerCollection === "object" ? input.towerCollection : null;
  let towerCollection;
  if (sourceCollection) {
    const validRarities = ["COMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC"];
    const validTowerIds = ["archer", "arcane", "cannon", "bank", "skyscraper", "goblin-camp", "vael-zhar", "shadow-assassin", "crossbowman", "pyromancer", "ballista-engineer", "rift-walker", "runesmith", "war-drummer"];
    const ownedUnits = Array.isArray(sourceCollection.owned) ? sourceCollection.owned.slice(0, 1000).flatMap(unit => {
      const towerId = typeof unit === "string" ? unit : unit?.towerId || unit?.id;
      if (!validTowerIds.includes(towerId)) return [];
      const uid = typeof unit === "object" && typeof unit.uid === "string" ? unit.uid.slice(0, 40) : "";
      const traitId = typeof unit === "object" && typeof unit.traitId === "string" && /^[a-z-]{2,40}$/.test(unit.traitId) ? unit.traitId : null;
      return [{ uid, towerId, traitId, evolved: !!(unit && typeof unit === "object" && unit.evolved) }];
    }) : [];
    towerCollection = {
      owned: ownedUnits,
      team: Array.isArray(sourceCollection.team) ? sourceCollection.team.filter(x => typeof x === "string").slice(0, 6) : [],
      storyClears: Array.from({ length: 4 }, (_, i) => Math.max(0, Math.min(1000000, Math.floor(Number(sourceCollection.storyClears?.[i]) || 0)))),
      storyActClears: Array.from({ length: 4 }, (_, i) => Array.from({ length: 3 }, (_, j) => Math.max(0, Math.min(1000000, Math.floor(Number(sourceCollection.storyActClears?.[i]?.[j] ?? (j === 0 ? sourceCollection.storyClears?.[i] : 0)) || 0))))),
      gems: Number.isFinite(Number(sourceCollection.gems)) ? Math.max(0, Math.min(1000000000, Math.floor(Number(sourceCollection.gems)))) : 0,
      walletGold: Number.isFinite(Number(sourceCollection.walletGold)) ? Math.max(0, Math.min(1000000000, Math.floor(Number(sourceCollection.walletGold)))) : 0,
      voidShards: Number.isFinite(Number(sourceCollection.voidShards)) ? Math.max(0, Math.min(100000000, Math.floor(Number(sourceCollection.voidShards)))) : 0,
      riftCores: Number.isFinite(Number(sourceCollection.riftCores)) ? Math.max(0, Math.min(100000000, Math.floor(Number(sourceCollection.riftCores)))) : 0,
      raidUnlockedStage: Number.isFinite(Number(sourceCollection.raidUnlockedStage)) ? Math.max(1, Math.min(3, Math.floor(Number(sourceCollection.raidUnlockedStage)))) : 1,
      vaelPity: Number.isFinite(Number(sourceCollection.vaelPity)) ? Math.max(0, Math.min(30, Math.floor(Number(sourceCollection.vaelPity)))) : 0,
      raidClears: Array.isArray(sourceCollection.raidClears) ? [0,1,2].map(i => Math.max(0, Math.min(1000000, Math.floor(Number(sourceCollection.raidClears[i]) || 0)))) : [0,0,0],
      nextUnitId: Number.isFinite(Number(sourceCollection.nextUnitId)) ? Math.max(1, Math.min(10000000, Math.floor(Number(sourceCollection.nextUnitId)))) : 1,
      pityLegendary: Number.isFinite(Number(sourceCollection.pityLegendary)) ? Math.max(0, Math.min(49, Math.floor(Number(sourceCollection.pityLegendary)))) : 0,
      pityMythic: Number.isFinite(Number(sourceCollection.pityMythic)) ? Math.max(0, Math.min(399, Math.floor(Number(sourceCollection.pityMythic)))) : 0,
      totalSummons: Number.isFinite(Number(sourceCollection.totalSummons)) ? Math.max(0, Math.min(100000000, Math.floor(Number(sourceCollection.totalSummons)))) : 0,
      tutorialSummonClaimed: !!sourceCollection.tutorialSummonClaimed,
      tutorialSummonUnitUid: typeof sourceCollection.tutorialSummonUnitUid === "string" ? sourceCollection.tutorialSummonUnitUid.slice(0, 40) : null,
      skipTraitConfirmIds: Array.isArray(sourceCollection.skipTraitConfirmIds) ? [...new Set(sourceCollection.skipTraitConfirmIds.filter(id => /^[a-z-]{2,40}$/.test(id)))].slice(0, 20) : [],
      autoSell: {
        enabled: !!sourceCollection.autoSell?.enabled,
        rarities: Array.isArray(sourceCollection.autoSell?.rarities) ? [...new Set(sourceCollection.autoSell.rarities.filter(r => validRarities.includes(r)))].slice(0, 5) : []
      }
    };
  }
  if (towerCollection) progression.towerCollection = towerCollection;
  return { version: 1, run: cleanRun, settings, progression };
}

app.get("/api/save", async (req, res) => {
  const auth = await verifiedSaveUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  try {
    const result = await pool.query("SELECT save_data, updated_at, revision FROM player_saves WHERE discord_user_id = $1", [auth.userId]);
    if (!result.rowCount) return res.json({ hasSave: false, revision: 0, save: { version: 1, run: null, settings: {}, progression: null } });
    const stored = result.rows[0].save_data || {};
    const save = { version: 1, run: null, settings: stored.settings || {}, progression: stored.progression || null };
    return res.json({ hasSave: true, revision: Number(result.rows[0].revision) || 1, save, progression: save.progression, updatedAt: result.rows[0].updated_at });
  } catch (error) {
    console.error("Could not load player profile:", error.message);
    return res.status(503).json({ error: "save-service-unavailable" });
  }
});
app.put("/api/save", async (req, res) => {
  const auth = await verifiedSaveUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  const save = cleanSave(req.body);
  const expectedRevision = req.body?.expectedRevision;
  if (!save || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return res.status(400).json({ error: "invalid-save-data" });
  }
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    // Serialize writes per Discord account, including first-save races.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [auth.userId]);
    const current = await client.query(
      "SELECT revision FROM player_saves WHERE discord_user_id = $1 FOR UPDATE",
      [auth.userId]
    );
    if (current.rowCount) {
      const currentRevision = Number(current.rows[0].revision) || 1;
      if (expectedRevision !== currentRevision) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "save-conflict", revision: currentRevision });
      }
      const result = await client.query(
        "UPDATE player_saves SET save_data = $2::jsonb, updated_at = NOW(), revision = revision + 1 WHERE discord_user_id = $1 RETURNING updated_at, revision",
        [auth.userId, JSON.stringify(save)]
      );
      await client.query("COMMIT");
      return res.json({ ok: true, updatedAt: result.rows[0].updated_at, revision: Number(result.rows[0].revision) });
    }
    if (expectedRevision !== 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "save-conflict", revision: 0 });
    }
    const result = await client.query(
      "INSERT INTO player_saves (discord_user_id, save_data, updated_at, revision) VALUES ($1, $2::jsonb, NOW(), 1) RETURNING updated_at, revision",
      [auth.userId, JSON.stringify(save)]
    );
    await client.query("COMMIT");
    return res.json({ ok: true, updatedAt: result.rows[0].updated_at, revision: Number(result.rows[0].revision) });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    console.error("Could not store player save:", error.message);
    return res.status(503).json({ error: "save-service-unavailable" });
  } finally {
    if (client) client.release();
  }
});

app.post("/api/traits/redeem", async (req, res) => {
  const auth = await verifiedSaveUser(req);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
  const code = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
  const rewards = { "RIFTBOUND-ROLLTEST": { type: "rolls", amount: 100 }, "TESTING": { type: "rolls", amount: 25 }, "TAGS": { type: "rolls", amount: 150 }, "RICH": { type: "gems", amount: 10000 } };
  if (!Object.hasOwn(rewards, code)) return res.status(400).json({ ok: false, error: "invalid-code" });
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    await client.query("INSERT INTO player_saves (discord_user_id, save_data, revision) VALUES ($1, $2::jsonb, 1) ON CONFLICT (discord_user_id) DO NOTHING", [auth.userId, JSON.stringify({
      version: 1, run: null, settings: {},
      progression: {
        equippedTrait: null,
        traits: { rolls: 0, pityLegendary: 0, pityMythic: 0, totalRolls: 0, towerTraitSystemVersion: 2, owned: {}, redeemedCodes: [] },
        classes: {},
        commanderProfile: { selectedId: "warden", progression: { points: 0, commanders: {} } },
        towerCollection: {
          owned: [{ uid: "unit-1", towerId: "archer" }, { uid: "unit-2", towerId: "arcane" }, { uid: "unit-3", towerId: "cannon" }],
          team: ["unit-1", "unit-2", "unit-3"],
          storyClears: [0, 0, 0, 0], storyActClears: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
          gems: 0, walletGold: 0, voidShards: 0, riftCores: 0, raidUnlockedStage: 1, vaelPity: 0,
          raidClears: [0, 0, 0], nextUnitId: 4, pityLegendary: 0, pityMythic: 0, totalSummons: 0,
          skipTraitConfirmIds: [], autoSell: { enabled: false, rarities: [] }
        }
      }
    })]);
    const saveResult = await client.query("SELECT save_data FROM player_saves WHERE discord_user_id = $1 FOR UPDATE", [auth.userId]);
    const existingSave = saveResult.rows[0].save_data || {};
    const previousCodes = existingSave.progression?.traits?.redeemedCodes;
    if (Array.isArray(previousCodes) && previousCodes.includes(code)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "code-already-redeemed" });
    }
    const inserted = await client.query("INSERT INTO redeemed_trait_codes (discord_user_id, code) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING code", [auth.userId, code]);
    if (!inserted.rowCount) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "code-already-redeemed" });
    }
    const stored = existingSave;
    const progression = stored.progression && typeof stored.progression === "object" ? stored.progression : {};
    const reward = rewards[code];
    let response;
    if (reward.type === "rolls") {
      const traits = progression.traits && typeof progression.traits === "object" ? progression.traits : {};
      traits.rolls = Math.max(0, Math.floor(Number(traits.rolls) || 0)) + reward.amount;
      progression.traits = traits;
      response = { rollsGranted: reward.amount, message: "CODE ACCEPTED · +" + reward.amount + " TRAIT ROLLS" };
    } else if (reward.type === "gems") {
      const collection = progression.towerCollection && typeof progression.towerCollection === "object" ? progression.towerCollection : {};
      collection.gems = Math.max(0, Math.floor(Number(collection.gems ?? 150)) || 0) + reward.amount;
      progression.towerCollection = collection;
      response = { gemsGranted: reward.amount, message: "CODE ACCEPTED · +" + reward.amount.toLocaleString("en-US") + " GEMS" };
    }
    const traits = progression.traits && typeof progression.traits === "object" ? progression.traits : {};
    traits.redeemedCodes = [...new Set([...(Array.isArray(traits.redeemedCodes) ? traits.redeemedCodes : []), code])];
    progression.traits = traits;
    stored.progression = progression;
    const updatedSave = await client.query(
      "UPDATE player_saves SET save_data = $2::jsonb, updated_at = NOW(), revision = revision + 1 WHERE discord_user_id = $1 RETURNING revision",
      [auth.userId, JSON.stringify(stored)]
    );
    await client.query("COMMIT");
    return res.json({ ok: true, revision: Number(updatedSave.rows[0].revision), ...response });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    console.error("Could not redeem trait code:", error.message);
    return res.status(503).json({ ok: false, error: "code-service-unavailable" });
  } finally {
    if (client) client.release();
  }
});

app.delete("/api/save", async (req, res) => {
  const auth = await verifiedSaveUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  try {
    await pool.query("DELETE FROM player_saves WHERE discord_user_id = $1", [auth.userId]);
    return res.json({ ok: true });
  } catch (error) {
    console.error("Could not delete player save:", error.message);
    return res.status(503).json({ error: "save-service-unavailable" });
  }
});


function getPlaytimeSession(req) {
  const raw = getCookie(req, SESSION_COOKIE);
  const session = raw ? decryptSession(raw) : null;
  if (!session?.accessToken || !session?.userId || Date.now() >= session.expiresAt) return null;
  return session;
}

function isPlaytimeAdmin(req) {
  const session = getPlaytimeSession(req);
  return !!(session && PLAYTIME_ADMIN_DISCORD_ID &&
    session.userId === PLAYTIME_ADMIN_DISCORD_ID);
}

app.post("/api/playtime/pulse", async (req, res) => {
  const session = getPlaytimeSession(req);
  if (!session) return res.status(401).json({ error: "not-authenticated" });
  const action = req.body?.action;
  if (!["start", "heartbeat", "end"].includes(action)) {
    return res.status(400).json({ error: "invalid-playtime-action" });
  }

  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const userId = session.userId;
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);
    const username = String(session.username || "Discord player").slice(0, 80);

    if (action === "start") {
      const current = await client.query(
        "SELECT id, last_heartbeat_at FROM playtime_sessions WHERE discord_user_id = $1 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1 FOR UPDATE",
        [userId]
      );
      if (current.rowCount) {
        const lastBeat = new Date(current.rows[0].last_heartbeat_at).getTime();
        if (Date.now() - lastBeat <= 90000) {
          await client.query(
            "UPDATE player_playtime_stats SET username = $2, last_seen_at = NOW() WHERE discord_user_id = $1",
            [userId, username]
          );
          await client.query("COMMIT");
          return res.json({ ok: true, sessionId: current.rows[0].id, reused: true });
        }
        const extra = Math.min(45, Math.max(0, Math.floor((Date.now() - lastBeat) / 1000)));
        await client.query(
          "UPDATE playtime_sessions SET total_seconds = total_seconds + $2, ended_at = NOW() WHERE id = $1",
          [current.rows[0].id, extra]
        );
        await client.query(
          "UPDATE player_playtime_stats SET total_seconds = total_seconds + $2 WHERE discord_user_id = $1",
          [userId, extra]
        );
      }

      const sessionId = crypto.randomUUID();
      await client.query(
        "INSERT INTO player_playtime_stats (discord_user_id, username, total_seconds, session_count, last_seen_at) VALUES ($1, $2, 0, 1, NOW()) ON CONFLICT (discord_user_id) DO UPDATE SET username = EXCLUDED.username, session_count = player_playtime_stats.session_count + 1, last_seen_at = NOW()",
        [userId, username]
      );
      await client.query(
        "INSERT INTO playtime_sessions (id, discord_user_id, username, started_at, last_heartbeat_at, total_seconds) VALUES ($1, $2, $3, NOW(), NOW(), 0)",
        [sessionId, userId, username]
      );
      await client.query("COMMIT");
      return res.json({ ok: true, sessionId, reused: false });
    }

    const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId : "";
    if (!sessionId || sessionId.length > 80) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "invalid-session" });
    }
    const current = await client.query(
      "SELECT id, last_heartbeat_at FROM playtime_sessions WHERE id = $1 AND discord_user_id = $2 AND ended_at IS NULL FOR UPDATE",
      [sessionId, userId]
    );
    if (!current.rowCount) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "playtime-session-expired" });
    }
    const lastBeat = new Date(current.rows[0].last_heartbeat_at).getTime();
    const gapSeconds = Math.max(0, Math.floor((Date.now() - lastBeat) / 1000));
    if (action === "heartbeat" && gapSeconds > 90) {
      const extra = Math.min(45, gapSeconds);
      await client.query(
        "UPDATE playtime_sessions SET total_seconds = total_seconds + $2, ended_at = NOW() WHERE id = $1",
        [sessionId, extra]
      );
      await client.query(
        "UPDATE player_playtime_stats SET total_seconds = total_seconds + $2 WHERE discord_user_id = $1",
        [userId, extra]
      );
      await client.query("COMMIT");
      return res.status(409).json({ error: "playtime-session-expired" });
    }

    const credited = Math.min(45, gapSeconds);
    await client.query(
      "UPDATE playtime_sessions SET total_seconds = total_seconds + $2, last_heartbeat_at = NOW(), ended_at = CASE WHEN $3 THEN NOW() ELSE ended_at END WHERE id = $1",
      [sessionId, credited, action === "end"]
    );
    await client.query(
      "UPDATE player_playtime_stats SET username = $2, total_seconds = total_seconds + $3, last_seen_at = NOW() WHERE discord_user_id = $1",
      [userId, username, credited]
    );
    await client.query("COMMIT");
    return res.json({ ok: true, creditedSeconds: credited });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    console.error("Could not update playtime:", error.message);
    return res.status(503).json({ error: "playtime-service-unavailable" });
  } finally {
    if (client) client.release();
  }
});

app.get("/api/admin/playtime", async (req, res) => {
  if (!PLAYTIME_ADMIN_DISCORD_ID) {
    return res.status(503).json({ error: "playtime-admin-not-configured" });
  }
  if (!isPlaytimeAdmin(req)) return res.status(403).json({ error: "forbidden" });
  try {
    const [summary, users, sessions] = await Promise.all([
      pool.query(
        "SELECT COUNT(*)::int AS tracked_users, COALESCE(SUM(total_seconds), 0)::bigint AS total_seconds, COALESCE(SUM(session_count), 0)::int AS total_sessions FROM player_playtime_stats"
      ),
      pool.query(
        "SELECT s.discord_user_id, s.username, s.total_seconds::bigint, s.session_count, s.last_seen_at, COALESCE(ROUND(s.total_seconds::numeric / NULLIF(s.session_count, 0)), 0)::bigint AS average_session_seconds, COALESCE((SELECT SUM(p.total_seconds) FROM playtime_sessions p WHERE p.discord_user_id = s.discord_user_id AND p.started_at >= NOW() - INTERVAL '24 hours'), 0)::bigint AS daily_seconds, COALESCE((SELECT SUM(p.total_seconds) FROM playtime_sessions p WHERE p.discord_user_id = s.discord_user_id AND p.started_at >= NOW() - INTERVAL '7 days'), 0)::bigint AS weekly_seconds FROM player_playtime_stats s ORDER BY s.total_seconds DESC, s.last_seen_at DESC"
      ),
      pool.query(
        "SELECT discord_user_id, username, started_at, last_heartbeat_at, ended_at, total_seconds::bigint FROM playtime_sessions ORDER BY started_at DESC LIMIT 100"
      )
    ]);
    return res.json({
      summary: summary.rows[0],
      users: users.rows,
      sessions: sessions.rows
    });
  } catch (error) {
    console.error("Could not load playtime analytics:", error.message);
    return res.status(503).json({ error: "playtime-service-unavailable" });
  }
});

app.use((error, _req, res, _next) => {
  console.error("Unhandled server error:", error.message);
  res.status(500).json({ error: "internal-server-error" });
});

async function startServer() {
  try {
    await pool.query("CREATE TABLE IF NOT EXISTS player_saves (discord_user_id TEXT PRIMARY KEY, save_data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), revision BIGINT NOT NULL DEFAULT 1)");
    await pool.query("ALTER TABLE player_saves ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 1");
    await pool.query("CREATE TABLE IF NOT EXISTS redeemed_trait_codes (discord_user_id TEXT NOT NULL, code TEXT NOT NULL, redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (discord_user_id, code))");
    await pool.query("CREATE TABLE IF NOT EXISTS player_playtime_stats (discord_user_id TEXT PRIMARY KEY, username TEXT NOT NULL, total_seconds BIGINT NOT NULL DEFAULT 0, session_count INTEGER NOT NULL DEFAULT 0, last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
    await pool.query("CREATE TABLE IF NOT EXISTS playtime_sessions (id TEXT PRIMARY KEY, discord_user_id TEXT NOT NULL REFERENCES player_playtime_stats(discord_user_id) ON DELETE CASCADE, username TEXT NOT NULL, started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ended_at TIMESTAMPTZ, total_seconds BIGINT NOT NULL DEFAULT 0)");
    await pool.query("CREATE INDEX IF NOT EXISTS playtime_sessions_user_started_idx ON playtime_sessions (discord_user_id, started_at DESC)");
    app.listen(PORT, () => {
      console.log(`Riftbound auth server listening on port ${PORT}`);
      console.log("Player save database is ready.");
    });
  } catch (error) {
    console.error("Could not connect to the player save database:", error.message);
    process.exit(1);
  }
}
startServer();
