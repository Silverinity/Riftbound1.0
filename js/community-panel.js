/* RIFTBOUND COMMUNITY INVITE CONFIG + STATIC PANEL */
(() => {
  const COMMUNITY_INVITE_URL = "https://discord.gg/s5A8Q9WZJW";
  const panel = document.getElementById("hub-community-panel");
  const link = document.getElementById("hub-community-link");
  if (!panel || !link || !COMMUNITY_INVITE_URL.trim()) {
    if (panel) panel.hidden = true;
    return;
  }
  try {
    const invite = new URL(COMMUNITY_INVITE_URL);
    if (invite.protocol !== "https:" || invite.hostname !== "discord.gg") {
      panel.hidden = true;
      return;
    }
    link.href = invite.href;
    panel.hidden = false;
  } catch {
    panel.hidden = true;
  }
})();
