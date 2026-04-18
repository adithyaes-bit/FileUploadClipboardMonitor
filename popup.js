// POPUP.JS

document.addEventListener("DOMContentLoaded", async () => {

  const fileSizeEl = document.getElementById("fileSize");
  const clipboardSizeEl = document.getElementById("clipboardSize");
  const saveBtn = document.getElementById("save");
  const statusEl = document.getElementById("status");
  const downloadBtn = document.getElementById("downloadLogs");
  const clearBtn = document.getElementById("clearLogs");

  // Load settings
  const data = await browser.storage.local.get(["fileSizeLimit", "clipboardLimit"]);

  fileSizeEl.value = data.fileSizeLimit || 5;
  clipboardSizeEl.value = data.clipboardLimit || 1000;

  // Save settings
  saveBtn.addEventListener("click", async () => {
    const fileSize = parseInt(fileSizeEl.value);
    const clipboardSize = parseInt(clipboardSizeEl.value);

    await browser.storage.local.set({
      fileSizeLimit: fileSize,
      clipboardLimit: clipboardSize
    });

    // ✅ SHOW MESSAGE
    statusEl.textContent = "Changes saved";

    setTimeout(() => {
      statusEl.textContent = "";
    }, 2000);
  });

  // Download logs
  downloadBtn.addEventListener("click", async () => {
    const logs = await browser.runtime.sendMessage({ type: "GET_LOGS" });

    const blob = new Blob([JSON.stringify(logs, null, 2)], {
      type: "application/json"
    });

    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "logs.json";
    a.click();

    URL.revokeObjectURL(url);
  });

  // Clear logs
  clearBtn.addEventListener("click", async () => {
    await browser.runtime.sendMessage({ type: "CLEAR_LOGS" });
    statusEl.textContent = "Logs cleared";

    setTimeout(() => {
      statusEl.textContent = "";
    }, 2000);
  });

});