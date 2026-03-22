// ===== pdfviewer.js =====
// PDF.js ワーカー設定
const pdfjsLib = globalThis.pdfjsLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/build/pdf.worker.mjs";

const PDF_OPTIONS = {
  cMapUrl: "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/cmaps/",
  cMapPacked: true,
  standardFontDataUrl: "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/standard_fonts/",
};

// ===== State =====
let pdfDoc         = null;
let pageNum        = 1;
let pageRendering  = false;
let pageNumPending = null;
let scale          = 1.5;
const BASE_SCALE   = 1.5;
let rotation       = 0;

let allBooths      = [];
let filteredBooths = [];
let pinPlacementMode   = false;
let currentBoothIndex  = null;

// ===== DOM refs =====
const canvas    = document.getElementById("pdf-canvas");
const ctx       = canvas.getContext("2d");
const loadingEl = document.getElementById("loading");

// ===== PDF Loading =====
async function loadPdfFromUrl(url) {
  loadingEl.style.display = "block";
  loadingEl.innerHTML = '<div class="spinner"></div>PDFを読み込み中...';
  try {
    const task = pdfjsLib.getDocument({ url, ...PDF_OPTIONS });
    pdfDoc = await task.promise;
    document.getElementById("page-count").textContent = pdfDoc.numPages;
    loadingEl.style.display = "none";
    renderPage(pageNum);
  } catch (e) {
    loadingEl.innerHTML = `<div class="spinner"></div>読み込みエラー: ${e.message}`;
  }
}

async function initPdf() {
  try {
    const res  = await fetch("/pdf_viewer/check_pdf_exists");
    const json = await res.json();
    if (json.exists) {
      await loadPdfFromUrl("/pdf_viewer/get_pdf");
    } else {
      loadingEl.innerHTML = `
        <div style="text-align:center;padding:20px;">
          <p style="font-size:17px;margin-bottom:12px;">📄 PDFマップをアップロードしてください</p>
          <p style="color:#ccc;font-size:13px;">上部の「📄 PDFをアップロード」ボタンからPDFを選択してください。</p>
        </div>`;
    }
  } catch (e) {
    loadingEl.innerHTML = "初期化エラー。PDFをアップロードしてください。";
  }
}

initPdf();

// ===== Rendering =====
function renderPage(num) {
  pageRendering = true;
  pdfDoc.getPage(num).then(page => {
    const vp = page.getViewport({ scale, rotation });
    canvas.width  = vp.width;
    canvas.height = vp.height;
    page.render({ canvasContext: ctx, viewport: vp }).promise.then(() => {
      pageRendering = false;
      if (pageNumPending !== null) {
        renderPage(pageNumPending);
        pageNumPending = null;
      }
      if (document.getElementById("sidebar").style.display === "flex") {
        drawPins();
      }
    });
  });
  document.getElementById("page-num").textContent = num;
}

function queueRenderPage(num) {
  if (pageRendering) {
    pageNumPending = num;
  } else {
    renderPage(num);
  }
}

// ===== レイアウト高さ調整 =====
function fixLayout() {
  const header   = document.getElementById("header");
  const controls = document.getElementById("controls");
  const main     = document.getElementById("main-container");
  main.style.height = `${window.innerHeight - header.offsetHeight - controls.offsetHeight}px`;
}
window.addEventListener("load",   fixLayout);
window.addEventListener("resize", fixLayout);

// ===== Controls: PDF =====
document.getElementById("upload-pdf-btn").addEventListener("click", () => {
  document.getElementById("pdf-upload").click();
});

document.getElementById("pdf-upload").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.type !== "application/pdf") { alert("PDFファイルを選択してください。"); return; }

  loadingEl.style.display = "block";
  loadingEl.innerHTML = '<div class="spinner"></div>アップロード中...';

  const fd = new FormData();
  fd.append("pdfFile", file);

  try {
    const res  = await fetch("/pdf_viewer/upload_pdf", { method: "POST", body: fd });
    const json = await res.json();
    if (json.success) {
      await loadPdfFromUrl("/pdf_viewer/get_pdf");
      alert("PDFをアップロードしました。");
    } else {
      alert("エラー: " + json.error);
      loadingEl.style.display = "none";
    }
  } catch (err) {
    alert("アップロード失敗: " + err.message);
    loadingEl.style.display = "none";
  }
  e.target.value = "";
});

// ===== Controls: ページ・ズーム・回転 =====
document.getElementById("prev-page").addEventListener("click", () => {
  if (!pdfDoc || pageNum <= 1) return;
  pageNum--;
  queueRenderPage(pageNum);
});

document.getElementById("next-page").addEventListener("click", () => {
  if (!pdfDoc || pageNum >= pdfDoc.numPages) return;
  pageNum++;
  queueRenderPage(pageNum);
});

document.getElementById("zoom-select").addEventListener("change", (e) => {
  const v = e.target.value;
  const container = document.getElementById("pdf-container");
  if (v === "auto" || v === "page-fit") {
    scale = Math.min(container.clientWidth / canvas.width, container.clientHeight / canvas.height) * 0.95;
  } else if (v === "page-width") {
    scale = (container.clientWidth / canvas.width) * 0.95;
  } else {
    scale = parseFloat(v);
  }
  if (pdfDoc) queueRenderPage(pageNum);
});

document.getElementById("zoom-in").addEventListener("click", () => {
  scale *= 1.25;
  if (pdfDoc) queueRenderPage(pageNum);
});

document.getElementById("zoom-out").addEventListener("click", () => {
  scale /= 1.25;
  if (pdfDoc) queueRenderPage(pageNum);
});

document.getElementById("rotate").addEventListener("click", () => {
  rotation = (rotation + 90) % 360;
  if (pdfDoc) queueRenderPage(pageNum);
});

// ===== Controls: ブース取得 =====
document.getElementById("fetch-booths").addEventListener("click", async () => {
  const btn = document.getElementById("fetch-booths");
  btn.disabled = true;
  btn.textContent = "取得中...";

  try {
    const res  = await fetch("/pdf_viewer/fetch_booths?targetGm=2025a");
    const json = await res.json();
    if (json.success) {
      allBooths     = json.data;
      filteredBooths = [...allBooths];
      alert(`ブース情報を取得しました（${allBooths.length}件）`);
      const sidebar = document.getElementById("sidebar");
      if (sidebar.style.display === "flex") {
        applyFilters();
        updateBoothCount();
        drawPins();
      }
    } else {
      alert("エラー: " + json.error);
    }
  } catch (err) {
    alert("エラー: " + err.message);
  }

  btn.disabled = false;
  btn.textContent = "📥 ブース情報取得";
});

// ===== Controls: サイドバー =====
document.getElementById("toggle-sidebar").addEventListener("click", async () => {
  const sidebar = document.getElementById("sidebar");
  const btn     = document.getElementById("toggle-sidebar");

  if (sidebar.style.display === "flex") {
    sidebar.style.display = "none";
    btn.textContent = "📋 サイドバー表示";
    document.querySelectorAll(".map-pin").forEach(p => p.remove());
    return;
  }

  sidebar.style.display = "flex";
  btn.textContent = "✕ サイドバー閉じる";

  if (allBooths.length > 0) {
    applyFilters();
    updateBoothCount();
    drawPins();
    return;
  }

  document.getElementById("booth-list").innerHTML =
    '<div id="loading-booths"><div class="spinner"></div>ブース情報を読み込み中...</div>';

  try {
    const res  = await fetch("/pdf_viewer/load_booths?targetGm=2025a");
    const json = await res.json();
    if (json.success && json.data.length > 0) {
      allBooths      = json.data;
      filteredBooths = [...allBooths];
      applyFilters();
      updateBoothCount();
      drawPins();
    } else {
      document.getElementById("booth-list").innerHTML =
        '<div class="no-results">ブース情報がありません。<br>「📥 ブース情報取得」で取得してください。</div>';
    }
  } catch (err) {
    document.getElementById("booth-list").innerHTML =
      `<div class="no-results">エラー: ${err.message}</div>`;
  }
});

// ===== Booth List Display =====
function updateBoothCount() {
  const el = document.getElementById("booth-count");
  el.textContent = `${allBooths.length}件`;
  el.style.display = "inline-block";
}

function displayBooths(booths) {
  const list = document.getElementById("booth-list");

  if (booths.length === 0) {
    list.innerHTML = '<div class="no-results">該当するブースが見つかりません</div>';
    return;
  }

  list.innerHTML = booths.map((booth, i) => {
    const hasPin = booth.pinX != null && booth.pinY != null;
    const pinStatus = hasPin ? "📍" : "📌";
    const pinClass  = hasPin ? "has-pin" : "";
    const badge     = hasPin ? '<span class="pin-badge">ピン配置済み</span>' : "";
    const deleteBtn = hasPin
      ? `<button class="booth-delete-btn" data-idx="${i}" title="ピンを削除">❌</button>`
      : "";
    return `
      <div class="booth-item ${pinClass}" data-idx="${i}">
        <div class="booth-info">
          <div class="booth-number">${escHtml(booth.boothNumber || "")} ${badge}</div>
          <div class="booth-name">${escHtml(booth.circleName || "")}</div>
          <div class="booth-url">${escHtml(booth.url || "")}</div>
        </div>
        <div class="booth-actions">
          <button class="booth-pin-btn ${pinClass}" data-idx="${i}" title="${hasPin ? "ピン位置を変更" : "ピンを配置"}">
            ${pinStatus} 座標
          </button>
          ${deleteBtn}
          <button class="booth-link-btn" data-url="${escHtml(booth.url || "")}">🔗 開く</button>
        </div>
      </div>`;
  }).join("");

  // イベント委譲
  list.querySelectorAll(".booth-item").forEach(item => {
    item.addEventListener("click", (e) => {
      if (e.target.closest(".booth-actions")) return;
      const booth = filteredBooths[parseInt(item.dataset.idx)];
      if (booth.pinX != null && booth.pinY != null) highlightPin(booth);
    });
  });

  list.querySelectorAll(".booth-pin-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      startPinPlacement(parseInt(btn.dataset.idx));
    });
  });

  list.querySelectorAll(".booth-delete-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      deletePin(parseInt(btn.dataset.idx));
    });
  });

  list.querySelectorAll(".booth-link-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      window.open(btn.dataset.url, "_blank");
    });
  });
}

function escHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ===== Filter =====
function getBoothArea(boothNumber) {
  if (!boothNumber) return null;
  if (boothNumber.startsWith("エリア")) return "エリア";
  if (boothNumber.startsWith("特設"))   return "特設";
  const m = boothNumber.match(/[－\-]\s*([A-Z]+)\d+/);
  return m ? m[1] : null;
}

function getBoothDay(boothNumber) {
  if (!boothNumber) return null;
  if (boothNumber.startsWith("両"))   return "both";
  if (boothNumber.startsWith("土"))   return "saturday";
  if (boothNumber.startsWith("日"))   return "sunday";
  if (boothNumber.startsWith("エリア") || boothNumber.startsWith("特設")) return "both";
  return null;
}

function applyFilters() {
  const term        = document.getElementById("search-box").value.toLowerCase();
  const pinnedOnly  = document.getElementById("filter-pinned").checked;
  const selectedArea = document.getElementById("area-select").value;
  const selectedDay  = document.getElementById("day-select").value;

  filteredBooths = allBooths.filter(b => {
    if (pinnedOnly && (b.pinX == null || b.pinY == null)) return false;
    if (selectedArea !== "all" && getBoothArea(b.boothNumber) !== selectedArea) return false;
    if (selectedDay  !== "all" && getBoothDay(b.boothNumber)  !== selectedDay)  return false;
    if (term && !((b.boothNumber || "").toLowerCase().includes(term) ||
                  (b.circleName  || "").toLowerCase().includes(term))) return false;
    return true;
  });

  displayBooths(filteredBooths);
}

document.getElementById("search-box").addEventListener("input",   applyFilters);
document.getElementById("filter-pinned").addEventListener("change", applyFilters);
document.getElementById("area-select").addEventListener("change",  applyFilters);
document.getElementById("day-select").addEventListener("change",   applyFilters);

// ===== Pin Placement =====
function startPinPlacement(boothIndex) {
  pinPlacementMode  = true;
  currentBoothIndex = boothIndex;

  let overlay = document.getElementById("pin-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "pin-overlay";
    overlay.innerHTML = `
      <div class="pin-instruction">
        📍 地図上でピンを配置する位置をクリックしてください
        <small>ESC キーでキャンセル</small>
      </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", handleOverlayClick);
  }
  overlay.style.display = "block";

  document.getElementById("pdf-container").classList.add("pin-placement-mode");

  document.querySelectorAll(".booth-item").forEach(el => el.classList.remove("active"));
  const target = document.querySelector(`.booth-item[data-idx="${boothIndex}"]`);
  if (target) target.classList.add("active");
}

function endPinPlacement() {
  pinPlacementMode  = false;
  currentBoothIndex = null;
  const overlay = document.getElementById("pin-overlay");
  if (overlay) overlay.style.display = "none";
  document.getElementById("pdf-container").classList.remove("pin-placement-mode");
  document.querySelectorAll(".booth-item").forEach(el => el.classList.remove("active"));
}

function handleOverlayClick(e) {
  if (!pinPlacementMode) return;
  if (e.target.classList.contains("pin-instruction")) return;

  const sidebar  = document.getElementById("sidebar");
  const header   = document.getElementById("header");
  const controls = document.getElementById("controls");
  if (sidebar.contains(e.target) || header.contains(e.target) || controls.contains(e.target)) return;

  const container = document.getElementById("pdf-container");
  const rect = container.getBoundingClientRect();
  const x = e.clientX - rect.left  + container.scrollLeft;
  const y = e.clientY - rect.top   + container.scrollTop;
  placePin(x, y);
}

function placePin(x, y) {
  if (!pinPlacementMode || currentBoothIndex === null) return;

  const booth = filteredBooths[currentBoothIndex];
  const actual = allBooths.find(b => b.boothNumber === booth.boothNumber);
  if (!actual) return;

  // 現在スケールで記録（pinScale を一緒に保存して再描画時に補正）
  actual.pinX     = x;
  actual.pinY     = y;
  actual.pinPage  = pageNum;
  actual.pinScale = scale;

  savePins();
  drawPins();
  applyFilters();
  endPinPlacement();
}

function deletePin(boothIndex) {
  const booth  = filteredBooths[boothIndex];
  const actual = allBooths.find(b => b.boothNumber === booth.boothNumber);
  if (!confirm(`${booth.boothNumber} のピンを削除しますか？`)) return;

  actual.pinX = actual.pinY = actual.pinPage = actual.pinScale = null;
  savePins();
  drawPins();
  applyFilters();
}

// ===== Pin Drawing =====
function drawPins() {
  document.querySelectorAll(".map-pin").forEach(p => p.remove());
  const container = document.getElementById("pdf-container");

  allBooths.forEach(booth => {
    if (booth.pinX == null || booth.pinY == null || booth.pinPage !== pageNum) return;

    const pinScale = booth.pinScale || BASE_SCALE;
    const sx = booth.pinX * (scale / pinScale);
    const sy = booth.pinY * (scale / pinScale);

    const el = document.createElement("div");
    el.className = "map-pin";
    el.textContent = "📍";
    el.style.left  = `${sx}px`;
    el.style.top   = `${sy}px`;
    el.title = `${booth.boothNumber} - ${booth.circleName}`;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      alert(`${booth.boothNumber}\n${booth.circleName}\n${booth.url}`);
    });
    container.appendChild(el);
  });
}

function highlightPin(booth) {
  if (booth.pinPage != null && booth.pinPage !== pageNum) {
    pageNum = booth.pinPage;
    queueRenderPage(pageNum);
    setTimeout(() => doHighlight(booth), 600);
  } else {
    doHighlight(booth);
  }
}

function doHighlight(booth) {
  const pinScale = booth.pinScale || BASE_SCALE;
  const sx = booth.pinX * (scale / pinScale);
  const sy = booth.pinY * (scale / pinScale);

  document.querySelectorAll(".map-pin").forEach(p => p.classList.remove("highlighted"));

  document.querySelectorAll(".map-pin").forEach(p => {
    const px = parseFloat(p.style.left);
    const py = parseFloat(p.style.top);
    if (Math.abs(px - sx) < 2 && Math.abs(py - sy) < 2) {
      p.classList.add("highlighted");
      const container = document.getElementById("pdf-container");
      const cr = container.getBoundingClientRect();
      container.scrollTo({
        left: container.scrollLeft + px - cr.width / 2,
        top:  container.scrollTop  + py - cr.height / 2,
        behavior: "smooth"
      });
      setTimeout(() => p.classList.remove("highlighted"), 3000);
    }
  });
}

// ===== Save Pins to Server =====
async function savePins() {
  try {
    const res = await fetch("/pdf_viewer/save_pins?targetGm=2025a", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(allBooths)
    });
    const json = await res.json();
    if (!json.success) console.error("ピン保存エラー:", json.error);
  } catch (e) {
    console.error("ピン保存エラー:", e);
  }
}

// ===== Keyboard =====
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && pinPlacementMode) { endPinPlacement(); return; }
  if (e.key === "ArrowLeft")  document.getElementById("prev-page").click();
  if (e.key === "ArrowRight") document.getElementById("next-page").click();
  if (e.key === "+" || e.key === "=") document.getElementById("zoom-in").click();
  if (e.key === "-") document.getElementById("zoom-out").click();
});
