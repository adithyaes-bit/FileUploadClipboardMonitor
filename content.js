// CONTENT.JS

let fileSizeLimit = 5 * 1024 * 1024;
let clipboardLimit = 1000;

// NEW: strict profanity + static pattern dictionary
const forbiddenExtensions = ["exe", "dll", "bat", "env"];
const strictBlockedWords = ["fuck", "shit", "hell"];
const staticBlockedPatterns = [
  /<script>/i,
  /eval\(/i,
  /onload/i,
  /<!DOCTYPE>/i,
  /<xml/i,
  /#!\/bin\/bash/i,
  /https:\/\//i
];

const profanityList = ["badword1", "badword2"];
const sensitivePatterns = [
  /\b\d{10}\b/, // phone
  /\b\d{16}\b/ // card
];

const screenshotAllowedDomains = ["chat.openai.com", "gemini.google.com", "www.xmlvalidation.com"];

// =========================
// LOGGING
// =========================
function logEvent(type, message, severity, details = {}) {
  browser.runtime.sendMessage({
    type: "LOG_EVENT",
    eventType: type,
    message,
    severity,
    url: window.location.href,
    details
  });
}

// =========================
// ERROR UI
// =========================
function showError(message) {
  const div = document.createElement("div");

  div.textContent = "Upload & Clipboard Restrictor: ERROR: " + message;

  div.style.position = "fixed";
  div.style.bottom = "20px";
  div.style.left = "50%";
  div.style.transform = "translateX(-50%)";
  div.style.background = "#b00020";
  div.style.color = "#fff";
  div.style.padding = "12px 20px";
  div.style.borderRadius = "6px";
  div.style.fontSize = "14px";
  div.style.zIndex = 999999;
  div.style.boxShadow = "0 2px 8px rgba(0,0,0,0.3)";

  document.body.appendChild(div);

  setTimeout(() => div.remove(), 4000);
}

// =========================
// SETTINGS
// =========================
async function loadSettings() {
  const data = await browser.storage.local.get(["fileSizeLimit", "clipboardLimit"]);
  if (data.fileSizeLimit) fileSizeLimit = data.fileSizeLimit * 1024 * 1024;
  if (data.clipboardLimit) clipboardLimit = data.clipboardLimit;
}
loadSettings();
browser.storage.onChanged.addListener(loadSettings);

// NEW: sanitize textbox after paste (FIXED for contenteditable)
function sanitizeAfterPaste(el) {
  if (!el) return;

  const rawText = el.value !== undefined ? el.value : el.innerText || "";
  const text = rawText.toLowerCase();

  const hasProfanity = strictBlockedWords.some(w => text.includes(w));
  const hasStaticPattern = staticBlockedPatterns.some(p => p.test(text));

  if (hasProfanity || hasStaticPattern) {

    // 🚨 REMOVE CONTENT COMPLETELY (as per requirement)
    if (el.value !== undefined) {
      el.value = "";
    } else {
      el.innerText = "";
    }

    logEvent(
      "Clipboard",
      "Content removed after paste (profanity/static pattern detected)",
      "SEVERE",
      { removedTextLength: rawText.length }
    );

    showError("Restricted content detected and removed");
  }
}

// =========================
// TEXTBOX CONTROL
// =========================
document.addEventListener("input", (e) => {
  const el = e.target;

  if (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable) {

    if (el.value && el.value.length > clipboardLimit) {
      el.value = el.value.substring(0, clipboardLimit);

      logEvent("Textbox", "Text truncated (limit exceeded)", "DOUBTFUL", {
        length: el.value.length
      });

      showError("Text length exceeded and was truncated");
    }

    // ✅ NEW: also sanitize typed input (prevents bypass)
    sanitizeAfterPaste(el);
  }
});

// =========================
// PASTE CONTROL
// =========================
document.addEventListener("paste", (event) => {
  const text = event.clipboardData.getData("text");
  const lowerText = text.toLowerCase();

  const target = event.target;

  // Size limit (KEEP existing behavior)
  if (text.length > clipboardLimit) {
    event.preventDefault();
    logEvent("Clipboard", "Paste blocked: too large", "DOUBTFUL");
    showError("Clipboard content exceeds allowed size");
    return;
  }

  // ✅ Block static malicious patterns immediately
  if (staticBlockedPatterns.some(p => p.test(text))) {
    event.preventDefault();
    logEvent("Clipboard", "Malicious pattern detected", "SEVERE");
    showError("Malicious content detected in input");
    return;
  }

  // ✅ Block strict profanity immediately
  if (strictBlockedWords.some(w => lowerText.includes(w))) {
    event.preventDefault();
    logEvent("Clipboard", "Profanity detected", "SEVERE");
    showError("Restricted language detected");
    return;
  }

  // Existing sensitive/profanity (KEEP)
  if (
    profanityList.some(w => lowerText.includes(w)) ||
    sensitivePatterns.some(p => p.test(text))
  ) {
    event.preventDefault();
    logEvent("Clipboard", "Sensitive/profanity content blocked", "SEVERE");
    showError("Sensitive or restricted content detected");
    return;
  }

  // ✅ Allow paste but sanitize AFTER it is inserted
  setTimeout(() => {
    if (
      target &&
      (target.tagName === "TEXTAREA" ||
        target.tagName === "INPUT" ||
        target.isContentEditable)
    ) {
      sanitizeAfterPaste(target);
    }
  }, 0);
});

// =========================
// FILE INPUT + DRAG DROP
// =========================
function handleFiles(files) {
  for (let file of files) {

    // Size check
    if (file.size > fileSizeLimit) {
      logEvent("File Upload", "File size exceeded", "SEVERE", { file: file.name });
      showError("File size exceeds allowed limit");
      return false;
    }

    const name = file.name.toLowerCase();

    // Extension check
    const ext = name.split(".").pop();
    if (forbiddenExtensions.includes(ext)) {
      logEvent("File Upload", "Forbidden extension", "SEVERE", { file: name });
      showError("Forbidden file type detected");
      return false;
    }

    // Multi-dot detection
    if ((name.match(/\./g) || []).length > 1) {
      logEvent("File Upload", "Multiple extensions", "SEVERE", { file: name });
      showError("File contains multiple extensions (possible spoofing)");
      return false;
    }
  }
  return true;
}

// File input
document.addEventListener("change", (e) => {
  if (e.target.type === "file") {
    if (!handleFiles(e.target.files)) {
      e.target.value = "";
    }
  }
});

// Drag & Drop
document.addEventListener("drop", (e) => {
  const files = e.dataTransfer.files;
  if (files.length) {
    if (!handleFiles(files)) {
      e.preventDefault();
    }
  }
});

// =========================
// SCREENSHOT MONITOR
// =========================
document.addEventListener("keydown", (e) => {
  if (
    (e.key === "PrintScreen" || (e.ctrlKey && e.key === "p")) &&
    screenshotAllowedDomains.some(d => location.hostname.includes(d))
  ) {
    logEvent("Screenshot", "Possible screenshot/print action detected", "DOUBTFUL");
  }
});