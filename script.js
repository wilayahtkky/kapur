const GAS_URL = "https://script.google.com/macros/s/AKfycbz-KZAg_LAp_pzARdqCW1Ev0_y4AJXrC51jKWiHtT3cYePV02xJejNF_kx_UZd1pLBINg/exec";

let boardData = {};
let activeSesi = ""; // "" artinya Semua Jam Misa
let isAdmin = false;
let adminPassword = "";
let sortableInstances = [];
let editTarget = { sesi: "", titik: "", index: -1 };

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
    if (activeSesi && !boardData[activeSesi]) {
      activeSesi = "";
    }
    renderDropdownSesi();
    renderBoard();
  } catch (err) {
    container.innerHTML = `<div class="loading-box"><p>Gagal terhubung ke server: ${escapeHtml(err.message)}</p></div>`;
  }
}

function renderDropdownSesi() {
  const sel = document.getElementById("selectSesi");
  const options = Object.keys(boardData).map(sesi =>
    `<option value="${escapeHtml(sesi)}" ${sesi === activeSesi ? "selected" : ""}>${escapeHtml(sesi)}</option>`
  ).join("");
  sel.innerHTML = `<option value="" ${activeSesi === "" ? "selected" : ""}>Semua Jam Misa</option>` + options;
}

function gantiSesi() {
  if (isAdmin) syncAllVisibleFromDOM();
  activeSesi = document.getElementById("selectSesi").value;
  renderBoard();
}

function renderBoard() {
  const container = document.getElementById("scheduleContainer");
  const noteEl = document.getElementById("sessionNote");
  const selectTitikBaru = document.getElementById("selectTitikBaru");

  sortableInstances.forEach(s => s.destroy());
  sortableInstances = [];

  const allKeys = Object.keys(boardData);
  if (allKeys.length === 0) {
    container.innerHTML = `<div class="loading-box"><p>Belum ada data jadwal.</p></div>`;
    noteEl.style.display = "none";
    return;
  }

  // Tentukan sesi mana saja yang ditampilkan
  const sesiToShow = activeSesi ? [activeSesi] : allKeys;

  // Tampilkan catatan jika sesi 06.00 ikut tampil
  const has06 = sesiToShow.some(s => s.includes("06.00"));
  if (has06) {
    noteEl.style.display = "block";
    noteEl.textContent = "Perhatian: Untuk Misa pukul 06.00, Grha Pemuda tidak dibuka, jadi petugas bisa membantu di titik lainnya.";
  } else {
    noteEl.style.display = "none";
  }

  // Isi dropdown titik untuk tambah nama (ambil dari sesi yang dipilih / sesi pertama)
  const refSesi = activeSesi || allKeys[0];
  selectTitikBaru.innerHTML = Object.keys(boardData[refSesi]).map(titik =>
    `<option value="${escapeHtml(titik)}">${escapeHtml(titik)}</option>`
  ).join("");

  let html = "";
  sesiToShow.forEach(sesi => {
    const titikMap = boardData[sesi];
    let rowsHtml = "";

    Object.keys(titikMap).forEach(titik => {
      const listNama = titikMap[titik] || [];
      const isClosed = titik.toLowerCase().includes("tutup");

      let chipsHtml = "";
      listNama.forEach((nama, idx) => {
        const adminBtns = isAdmin
          ? `<button type="button" class="btn-chip-icon" title="Edit nama" onclick="openEditModal('${escapeAttr(sesi)}', '${escapeAttr(titik)}', ${idx})">✎</button>
             <button type="button" class="btn-chip-del" title="Hapus" onclick="hapusNama('${escapeAttr(sesi)}', '${escapeAttr(titik)}', ${idx})">✕</button>`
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
          <div class="names-list" data-sesi="${escapeHtml(sesi)}" data-titik="${escapeHtml(titik)}">${chipsHtml}</div>
        </div>
      `;
    });

    html += `
      <section class="sesi-section" data-sesi="${escapeHtml(sesi)}">
        <div class="sesi-header">
          <h2>${escapeHtml(sesi)}</h2>
        </div>
        <div class="rows-container">${rowsHtml}</div>
      </section>
    `;
  });

  container.innerHTML = html;

  // Aktifkan drag & drop per sesi agar tidak salah pindah antar jam Misa
  if (isAdmin) {
    sesiToShow.forEach((sesi, sesiIdx) => {
      const section = container.querySelector(`.sesi-section[data-sesi="${CSS.escape(sesi)}"]`);
      if (!section) return;
      section.querySelectorAll(".names-list").forEach(dz => {
        const sortable = new Sortable(dz, {
          group: `kapur-sesi-${sesiIdx}`,
          animation: 150,
          ghostClass: "ghost",
          filter: "button",
          onEnd: () => {
            syncAllVisibleFromDOM();
            renderBoard();
            setStatus("Perubahan belum disimpan. Klik tombol Simpan.");
          }
        });
        sortableInstances.push(sortable);
      });
    });
  }
}

function syncAllVisibleFromDOM() {
  document.querySelectorAll(".sesi-section").forEach(section => {
    const sesi = section.dataset.sesi;
    if (!sesi || !boardData[sesi]) return;
    const updated = {};
    section.querySelectorAll(".names-list").forEach(dz => {
      const titik = dz.dataset.titik;
      const names = [];
      dz.querySelectorAll(".petugas-chip").forEach(chip => {
        names.push(chip.dataset.nama);
      });
      updated[titik] = names;
    });
    boardData[sesi] = updated;
  });
}

function tambahNama() {
  const input = document.getElementById("inputNamaBaru");
  const titik = document.getElementById("selectTitikBaru").value;
  const nama = input.value.trim();
  const targetSesi = activeSesi || Object.keys(boardData)[0];
  if (!nama || !titik || !targetSesi) return;

  if (!activeSesi) {
    alert("Pilih salah satu Jam Misa terlebih dahulu di dropdown atas untuk menambah nama.");
    return;
  }

  syncAllVisibleFromDOM();
  boardData[targetSesi][titik].push(nama);
  input.value = "";
  renderBoard();
  setStatus("Nama ditambahkan. Jangan lupa klik Simpan.");
}

function hapusNama(sesi, titik, index) {
  syncAllVisibleFromDOM();
  const target = boardData[sesi][titik][index];
  if (!confirm(`Hapus "${target}" dari ${titik} (${sesi})?`)) return;
  boardData[sesi][titik].splice(index, 1);
  renderBoard();
  setStatus("Nama dihapus. Jangan lupa klik Simpan.");
}

function openEditModal(sesi, titik, index) {
  syncAllVisibleFromDOM();
  editTarget = { sesi, titik, index };
  document.getElementById("editContext").textContent = `${sesi} • ${titik}`;
  document.getElementById("inputEditNama").value = boardData[sesi][titik][index] || "";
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
  boardData[editTarget.sesi][editTarget.titik][editTarget.index] = newName;
  closeEditModal();
  renderBoard();
  setStatus("Nama diubah. Jangan lupa klik Simpan.");
}

async function simpanData() {
  syncAllVisibleFromDOM();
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

async function exportJadwalAsImage() {
  const allKeys = Object.keys(boardData);
  if (allKeys.length === 0) {
    showToast("Tidak ada data jadwal untuk di-export.");
    return;
  }

  if (typeof html2canvas === "undefined") {
    showToast("Pustaka export gambar belum termuat. Periksa koneksi internet.");
    return;
  }

  // Pastikan perubahan drag & drop/edit terbaru ikut masuk
  syncAllVisibleFromDOM();

  const btn = document.getElementById("btnExportImage");
  const wrapper = document.getElementById("exportRenderWrapper");
  btn.disabled = true;
  const originalText = btn.textContent;
  btn.textContent = "Membuat...";

  try {
    // Export sesuai filter yang sedang tampil (jika "Semua Jam Misa", maka semua sesi memanjang ke bawah)
    const sesiToExport = activeSesi ? [activeSesi] : allKeys;

    let tablesHtml = "";
    sesiToExport.forEach(sesi => {
      const titikMap = boardData[sesi] || {};
      let rowsHtml = "";

      Object.keys(titikMap).forEach(titik => {
        const listNama = titikMap[titik] || [];
        const namaText = listNama.length > 0 ? listNama.join(", ") : "-";
        rowsHtml += `
          <tr>
            <td class="exp-titik">${escapeHtml(titik)}</td>
            <td class="exp-nama">${escapeHtml(namaText)}</td>
          </tr>
        `;
      });

      tablesHtml += `
        <table class="export-session-table">
          <thead>
            <tr><th colspan="2">${escapeHtml(sesi)}</th></tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      `;
    });

    wrapper.innerHTML = `
      <div class="export-header">
        <h1>Jadwal Tugas Pembagian Kapur</h1>
        <p>Sabtu, 2 Januari &amp; Minggu, 3 Januari 2027</p>
      </div>
      ${tablesHtml}
    `;

    wrapper.style.visibility = "visible";
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 60)));

    const fullWidth = wrapper.offsetWidth;
    const fullHeight = wrapper.offsetHeight;

    const canvas = await html2canvas(wrapper, {
      backgroundColor: "#ffffff",
      scale: 2,
      useCORS: true,
      logging: false,
      x: 0,
      y: 0,
      width: fullWidth,
      height: fullHeight,
      windowWidth: fullWidth + 40,
      windowHeight: fullHeight + 40,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc) => {
        const clonedWrapper = clonedDoc.getElementById("exportRenderWrapper");
        clonedDoc.body.innerHTML = "";
        clonedDoc.body.style.margin = "0";
        clonedDoc.body.style.padding = "0";
        clonedDoc.body.style.background = "#ffffff";
        clonedDoc.body.style.width = fullWidth + "px";
        clonedDoc.body.style.height = fullHeight + "px";

        clonedWrapper.style.position = "static";
        clonedWrapper.style.visibility = "visible";
        clonedWrapper.style.zIndex = "1";
        clonedWrapper.style.margin = "0";
        clonedDoc.body.appendChild(clonedWrapper);
      }
    });

    wrapper.style.visibility = "hidden";

    const filename = activeSesi
      ? `Jadwal_Kapur_${activeSesi.replace(/[^a-zA-Z0-9]+/g, "_")}.png`
      : "Jadwal_Kapur_Epifani_2027.png";

    canvas.toBlob((blob) => {
      if (!blob) {
        showToast("Gagal mengonversi gambar.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = filename;
      link.href = url;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);

      wrapper.innerHTML = "";
      showToast("Gambar jadwal berhasil diunduh.");
    }, "image/png");
  } catch (err) {
    wrapper.style.visibility = "hidden";
    showToast("Gagal membuat gambar: " + (err.message || err));
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}
async function shareKeWhatsApp() {
  const allKeys = Object.keys(boardData);
  if (allKeys.length === 0) {
    showToast("Tidak ada data jadwal untuk dibagikan.");
    return;
  }

  // Pastikan perubahan terbaru dari drag & drop / edit sudah tersimpan di boardData
  syncAllVisibleFromDOM();

  const sesiToShare = activeSesi ? [activeSesi] : allKeys;

  // Kelompokkan berdasarkan Hari/Tanggal (bagian sebelum "•")
  const groupedByDate = new Map();
  sesiToShare.forEach(sesi => {
    const parts = sesi.split("•").map(s => s.trim());
    let tanggal = parts[0] || sesi;
    const jam = parts[1] || "";

    // Ubah singkatan "Jan" menjadi "Januari" agar sesuai format
    tanggal = tanggal.replace(/\bJan\b/g, "Januari");

    if (!groupedByDate.has(tanggal)) {
      groupedByDate.set(tanggal, []);
    }

    // Gabungkan semua nama dari seluruh titik di sesi tersebut
    const titikMap = boardData[sesi] || {};
    const allNames = [];
    Object.keys(titikMap).forEach(titik => {
      const list = titikMap[titik] || [];
      list.forEach(nama => {
        const clean = String(nama).trim();
        if (clean) allNames.push(clean);
      });
    });

    groupedByDate.get(tanggal).push({ jam, names: allNames });
  });

  // Susun teks WhatsApp
  const lines = ["Jadwal tugas Pembagian Kapur Epifani", ""];

  groupedByDate.forEach((sessions, tanggal) => {
    lines.push(tanggal);
    sessions.forEach(s => {
      if (s.jam) {
        lines.push(`Misa jam ${s.jam}`);
      }
      s.names.forEach((nama, idx) => {
        lines.push(`${idx + 1}.  ${nama}`);
      });
      lines.push("");
    });
    lines.push("");
  });

  const text = lines.join("\n").trim();

  // Salin ke clipboard sebagai cadangan
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    }
  } catch (_) {
    // Abaikan jika browser memblokir clipboard otomatis
  }

  // Buka WhatsApp dengan teks siap kirim
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, "_blank", "noopener,noreferrer");
  showToast("Teks disalin & membuka WhatsApp...");
}
