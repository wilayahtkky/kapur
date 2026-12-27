const GAS_URL = "https://script.google.com/macros/s/AKfycbz-KZAg_LAp_pzARdqCW1Ev0_y4AJXrC51jKWiHtT3cYePV02xJejNF_kx_UZd1pLBINg/exec";

let boardData = {};
let activeSesi = "";
let isAdmin = false;
let adminPassword = "";
let sortableInstances = [];
let editTarget = { titik: "", index: -1 };

function setStatus(msg, isError = false) {
  const el = document.getElementById("status");
  el.textContent = msg;
  el.style.color = isError ? "#b91c1c" : "#1b5327";
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
}

async function loadData() {
  const container = document.getElementById("scheduleContainer");
  container.innerHTML = `<div class="loading-box"><div class="spinner"></div><p>Memuat jadwal...</p></div>`;
  setStatus("");

  try {
    const res = await fetch(GAS_URL);
    const json = await res.json();
    if (json.status !== "ok") throw new Error(json.message || "Gagal memuat data");

    boardData = json.data || {};
    const sesiKeys = Object.keys(boardData);
    if (!activeSesi || !boardData[activeSesi]) {
      activeSesi = sesiKeys[0] || "";
    }
    renderDropdownSesi();
    renderBoard();
  } catch (err) {
    container.innerHTML = `<div class="loading-box"><p>Gagal terhubung ke server: ${escapeHtml(err.message)}</p></div>`;
  }
}

function renderDropdownSesi() {
  const sel = document.getElementById("selectSesi");
  sel.innerHTML = Object.keys(boardData).map(sesi =>
    `<option value="${escapeHtml(sesi)}" ${sesi === activeSesi ? "selected" : ""}>${escapeHtml(sesi)}</option>`
  ).join("");
}

function gantiSesi() {
  if (isAdmin) syncActiveSessionFromDOM();
  activeSesi = document.getElementById("selectSesi").value;
  renderBoard();
}

function renderBoard() {
  const container = document.getElementById("scheduleContainer");
  const noteEl = document.getElementById("sessionNote");
  const selectTitikBaru = document.getElementById("selectTitikBaru");

  sortableInstances.forEach(s => s.destroy());
  sortableInstances = [];

  if (!activeSesi || !boardData[activeSesi]) {
    container.innerHTML = `<div class="loading-box"><p>Belum ada data jadwal.</p></div>`;
    noteEl.style.display = "none";
    return;
  }

  if (activeSesi.includes("06.00")) {
    noteEl.style.display = "block";
    noteEl.textContent = "Perhatian: Untuk Misa pukul 06.00, Grha Pemuda tidak dibuka, jadi petugas bisa membantu di titik lainnya.";
  } else {
    noteEl.style.display = "none";
  }

  const titikMap = boardData[activeSesi];
  selectTitikBaru.innerHTML = Object.keys(titikMap).map(titik =>
    `<option value="${escapeHtml(titik)}">${escapeHtml(titik)}</option>`
  ).join("");

  let rowsHtml = "";
  Object.keys(titikMap).forEach(titik => {
    const listNama = titikMap[titik] || [];
    const isClosed = titik.toLowerCase().includes("tutup");

    let chipsHtml = "";
    listNama.forEach((nama, idx) => {
      const adminBtns = isAdmin
        ? `<button type="button" class="btn-chip-icon" title="Edit nama" onclick="openEditModal('${escapeAttr(titik)}', ${idx})">✎</button>
           <button type="button" class="btn-chip-del" title="Hapus" onclick="hapusNama('${escapeAttr(titik)}', ${idx})">✕</button>`
        : "";

      chipsHtml += `
        <span class="petugas-chip ${isAdmin ? "draggable" : ""}" data-nama="${escapeHtml(nama)}">
          <span>${escapeHtml(nama)}</span>
          ${adminBtns}
        </span>
      `;
    });

    rowsHtml += `
      <div class="titik-row ${isClosed ? "closed" : ""}">
        <div class="titik-label">${escapeHtml(titik)}</div>
        <div class="names-list" data-titik="${escapeHtml(titik)}">${chipsHtml}</div>
      </div>
    `;
  });

  container.innerHTML = `
    <section class="sesi-section">
      <div class="sesi-header">
        <h2>${escapeHtml(activeSesi)}</h2>
      </div>
      <div class="rows-container">${rowsHtml}</div>
    </section>
  `;

  if (isAdmin) {
    container.querySelectorAll(".names-list").forEach(dz => {
      const sortable = new Sortable(dz, {
        group: "kapur-sesi",
        animation: 150,
        ghostClass: "ghost",
        filter: "button",
        onEnd: () => {
          syncActiveSessionFromDOM();
          renderBoard();
          setStatus("Perubahan belum disimpan. Klik tombol Simpan.");
        }
      });
      sortableInstances.push(sortable);
    });
  }
}

function syncActiveSessionFromDOM() {
  if (!activeSesi) return;
  const updated = {};
  document.querySelectorAll(".names-list").forEach(dz => {
    const titik = dz.dataset.titik;
    const names = [];
    dz.querySelectorAll(".petugas-chip").forEach(chip => {
      names.push(chip.dataset.nama);
    });
    updated[titik] = names;
  });
  boardData[activeSesi] = updated;
}

function tambahNama() {
  const input = document.getElementById("inputNamaBaru");
  const titik = document.getElementById("selectTitikBaru").value;
  const nama = input.value.trim();
  if (!nama || !titik || !activeSesi) return;

  syncActiveSessionFromDOM();
  boardData[activeSesi][titik].push(nama);
  input.value = "";
  renderBoard();
  setStatus("Nama ditambahkan. Jangan lupa klik Simpan.");
}

function hapusNama(titik, index) {
  syncActiveSessionFromDOM();
  const target = boardData[activeSesi][titik][index];
  if (!confirm(`Hapus "${target}" dari ${titik}?`)) return;
  boardData[activeSesi][titik].splice(index, 1);
  renderBoard();
  setStatus("Nama dihapus. Jangan lupa klik Simpan.");
}

function openEditModal(titik, index) {
  syncActiveSessionFromDOM();
  editTarget = { titik, index };
  document.getElementById("editContext").textContent = `${activeSesi} • ${titik}`;
  document.getElementById("inputEditNama").value = boardData[activeSesi][titik][index] || "";
  document.getElementById("modalEdit").classList.remove("hidden");
  const inp = document.getElementById("inputEditNama");
  inp.focus();
  inp.select();
}

function closeEditModal() {
  document.getElementById("modalEdit").classList.add("hidden");
}

function submitEditNama(e) {
  e.preventDefault();
  const newName = document.getElementById("inputEditNama").value.trim();
  if (!newName) return;
  boardData[activeSesi][editTarget.titik][editTarget.index] = newName;
  closeEditModal();
  renderBoard();
  setStatus("Nama diubah. Jangan lupa klik Simpan.");
}

async function simpanData() {
  syncActiveSessionFromDOM();
  const btn = document.getElementById("btnSave");
  btn.disabled = true;
  btn.textContent = "Menyimpan...";

  try {
    const res = await fetch(GAS_URL, {
      method: "POST",
      body: JSON.stringify({
        password: adminPassword,
        data: boardData
      })
    });
    const json = await res.json();
    if (json.status === "ok") {
      setStatus("");
      showToast("✅ " + json.message);
    } else {
      setStatus(json.message, true);
      showToast("❌ " + json.message);
    }
  } catch (err) {
    setStatus("Gagal menyimpan: " + err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Simpan";
  }
}

function openLoginModal() {
  document.getElementById("loginError").classList.add("hidden");
  document.getElementById("inputPassword").value = "";
  document.getElementById("modalLogin").classList.remove("hidden");
  document.getElementById("inputPassword").focus();
}

function closeLoginModal() {
  document.getElementById("modalLogin").classList.add("hidden");
}

function submitLogin(e) {
  e.preventDefault();
  const pwd = document.getElementById("inputPassword").value;
  if (pwd !== "gantiganti") {
    const err = document.getElementById("loginError");
    err.textContent = "Password salah!";
    err.classList.remove("hidden");
    return;
  }
  isAdmin = true;
  adminPassword = pwd;
  closeLoginModal();
  document.getElementById("adminBanner").classList.remove("hidden");
  document.getElementById("btnOpenAdminModal").classList.add("hidden");
  document.getElementById("addBar").style.display = "flex";
  renderBoard();
  showToast("Mode Admin aktif.");
}

function logoutAdmin() {
  isAdmin = false;
  adminPassword = "";
  document.getElementById("adminBanner").classList.add("hidden");
  document.getElementById("btnOpenAdminModal").classList.remove("hidden");
  document.getElementById("addBar").style.display = "none";
  setStatus("");
  loadData();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(str) {
  return String(str).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

loadData();