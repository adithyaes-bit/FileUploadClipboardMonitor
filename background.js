// BACKGROUND.JS

let logBuffer = [];
const MAX_LOGS = 500; // rotation limit
const LOG_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours

// =========================
// LOAD EXISTING LOGS
// =========================
async function loadLogs() {
  const data = await browser.storage.local.get("logBuffer");
  logBuffer = data.logBuffer || [];
}

// =========================
// LOG ROTATION
// =========================
function rotateLogs() {
  const now = Date.now();

  // Remove old logs
  logBuffer = logBuffer.filter(
    log => now - new Date(log.timestamp).getTime() < LOG_RETENTION_MS
  );

  // Limit size
  if (logBuffer.length > MAX_LOGS) {
    logBuffer = logBuffer.slice(logBuffer.length - MAX_LOGS);
  }
}

// =========================
// INIT
// =========================
browser.runtime.onInstalled.addListener(loadLogs);
browser.runtime.onStartup.addListener(loadLogs);

// =========================
// MESSAGE HANDLER
// =========================
browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  if (msg.type === "LOG_EVENT") {

    const entry = {
      timestamp: new Date().toISOString(),
      url: msg.url || "unknown",
      type: msg.eventType,
      message: msg.message,
      severity: msg.severity,
      details: msg.details || {}
    };

    logBuffer.push(entry);

    rotateLogs();

    browser.storage.local.set({ logBuffer });

    sendResponse({ status: "logged" });
    return true;
  }

  if (msg.type === "GET_LOGS") {
    sendResponse(logBuffer);
    return true;
  }

  if (msg.type === "CLEAR_LOGS") {
    logBuffer = [];
    browser.storage.local.set({ logBuffer });
    sendResponse({ status: "cleared" });
    return true;
  }

});