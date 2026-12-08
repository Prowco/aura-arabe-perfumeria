/**
 * Aura Árabe Perfumería — Lógica del Panel de Administración de Ofertas
 */
(function () {
  "use strict";

  const CFG = window.AURA_CONFIG;
  const SESSION_KEY = "aura_arabe_admin_session_v1";

  let catalog = [];
  let catalogById = new Map();
  let offersMap = {};
  let selectedProduct = null;

  const els = {
    loginView: document.getElementById("login-view"),
    dashboardView: document.getElementById("dashboard-view"),
    loginForm: document.getElementById("login-form"),
    loginUser: document.getElementById("login-user"),
    loginPass: document.getElementById("login-pass"),
    loginError: document.getElementById("login-error"),
    logoutBtn: document.getElementById("logout-btn"),
    statProducts: document.getElementById("adm-total-products"),
    statOffers: document.getElementById("adm-total-offers"),
    statSync: document.getElementById("adm-last-sync"),
    statChanges: document.getElementById("adm-price-changes"),
    search: document.getElementById("adm-search"),
    searchResults: document.getElementById("adm-search-results"),
    offerEditor: document.getElementById("offer-editor"),
    editImg: document.getElementById("edit-img"),
    editName: document.getElementById("edit-name"),
    editRegular: document.getElementById("edit-regular"),
    editPct: document.getElementById("edit-pct"),
    editPrice: document.getElementById("edit-price"),
    editLabel: document.getElementById("edit-label"),
    saveOfferBtn: document.getElementById("save-offer-btn"),
    cancelEditBtn: document.getElementById("cancel-edit-btn"),
    activeOffersList: document.getElementById("active-offers-list"),
    publishGithubBtn: document.getElementById("publish-github-btn"),
    downloadJsonBtn: document.getElementById("download-json-btn"),
    clearPreviewBtn: document.getElementById("clear-preview-btn"),
    publishStatus: document.getElementById("publish-status"),
    ghRepo: document.getElementById("gh-repo"),
    ghBranch: document.getElementById("gh-branch"),
    ghToken: document.getElementById("gh-token"),
    saveGhBtn: document.getElementById("save-gh-btn"),
    newPassInput: document.getElementById("new-pass-input"),
    genHashBtn: document.getElementById("gen-hash-btn"),
    hashOutput: document.getElementById("hash-output"),
  };

  function formatCRC(n) {
    return "₡" + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function normalizeText(str) {
    return (str || "").toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  async function sha256Hex(text) {
    const buf = new TextEncoder().encode(text);
    const hashBuf = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function setPublishStatus(msg, isError = false) {
    els.publishStatus.textContent = msg;
    els.publishStatus.className = "status-banner " + (isError ? "err" : "ok");
  }

  function saveLocalOffers() {
    const payload = buildOffersPayload();
    localStorage.setItem(CFG.localOffersKey, JSON.stringify(payload));
  }

  function buildOffersPayload() {
    return {
      actualizado: new Date().toISOString(),
      ofertas: offersMap,
    };
  }

  function renderActiveOffers() {
    const entries = Object.entries(offersMap);
    els.statOffers.textContent = String(entries.length);
    els.activeOffersList.innerHTML = "";

    if (entries.length === 0) {
      els.activeOffersList.innerHTML =
        '<p style="color: var(--muted); font-size: 0.86rem; text-align: center; padding: 24px 10px;">Aún no tenés ofertas activas. Buscá un perfume a la izquierda para agregar tu primera oferta.</p>';
      return;
    }

    entries.forEach(([idStr, offer]) => {
      const prod = catalogById.get(Number(idStr));
      if (!prod) return;
      const pct = Math.round(((prod.precio - offer.precioOferta) / prod.precio) * 100);

      const row = document.createElement("div");
      row.className = "offer-item-row";
      row.innerHTML = `
        <img src="${prod.imagen}" alt="" onerror="this.src='images/brand/logo.webp'" />
        <div class="result-info">
          <strong>${prod.nombre}</strong>
          <small>
            Regular: <span style="text-decoration:line-through">${formatCRC(prod.precio)}</span>
            → <span style="color:var(--gold-light);font-weight:700">${formatCRC(offer.precioOferta)}</span>
            (${pct}% OFF) • ${offer.etiqueta || "Oferta"}
          </small>
        </div>
        <div class="offer-item-actions">
          <button type="button" class="btn-sm" data-edit="${prod.id}">Editar</button>
          <button type="button" class="btn-sm danger" data-del="${prod.id}">Quitar</button>
        </div>
      `;

      row.querySelector(`[data-edit="${prod.id}"]`).addEventListener("click", () => selectProductForOffer(prod));
      row.querySelector(`[data-del="${prod.id}"]`).addEventListener("click", () => {
        delete offersMap[String(prod.id)];
        saveLocalOffers();
        renderActiveOffers();
        setPublishStatus(`Oferta eliminada de "${prod.nombre}". Guardado en vista previa local.`);
      });

      els.activeOffersList.appendChild(row);
    });
  }

  function renderSearchResults(query) {
    const q = normalizeText(query).trim();
    const tokens = q ? q.split(/\s+/) : [];
    const matches = catalog
      .filter((p) => {
        if (!tokens.length) return true;
        return tokens.every((t) => p._s.includes(t));
      })
      .slice(0, 30);

    els.searchResults.innerHTML = "";
    matches.forEach((p) => {
      const hasOffer = Boolean(offersMap[String(p.id)]);
      const row = document.createElement("div");
      row.className = "search-result-row" + (selectedProduct && selectedProduct.id === p.id ? " selected" : "");
      row.innerHTML = `
        <img src="${p.imagen}" alt="" loading="lazy" onerror="this.src='images/brand/logo.webp'" />
        <div class="result-info">
          <strong>${p.nombre}</strong>
          <small>${p.marca} • Regular: ${formatCRC(p.precio)} ${hasOffer ? "• 🔥 En Oferta" : ""}</small>
        </div>
      `;
      row.addEventListener("click", () => selectProductForOffer(p));
      els.searchResults.appendChild(row);
    });
  }

  function selectProductForOffer(prod) {
    selectedProduct = prod;
    els.offerEditor.hidden = false;
    els.editImg.src = prod.imagen;
    els.editName.textContent = prod.nombre;
    els.editRegular.textContent = `Precio regular actual: ${formatCRC(prod.precio)}`;

    const existing = offersMap[String(prod.id)];
    if (existing) {
      els.editPrice.value = existing.precioOferta;
      els.editPct.value = existing.porcentaje || Math.round(((prod.precio - existing.precioOferta) / prod.precio) * 100);
      els.editLabel.value = existing.etiqueta || "Oferta Aura Árabe";
    } else {
      const defaultPct = 15;
      els.editPct.value = defaultPct;
      els.editPrice.value = Math.round((prod.precio * (1 - defaultPct / 100)) / 500) * 500;
      els.editLabel.value = "Oferta Aura Árabe";
    }
    els.offerEditor.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function bindDashboardEvents() {
    els.search.addEventListener("input", () => renderSearchResults(els.search.value));

    document.querySelectorAll(".pct-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (!selectedProduct) return;
        const pct = Number(chip.dataset.pct);
        els.editPct.value = pct;
        els.editPrice.value = Math.round((selectedProduct.precio * (1 - pct / 100)) / 500) * 500;
      });
    });

    els.editPct.addEventListener("input", () => {
      if (!selectedProduct) return;
      const pct = Number(els.editPct.value);
      if (pct > 0 && pct < 95) {
        els.editPrice.value = Math.round((selectedProduct.precio * (1 - pct / 100)) / 500) * 500;
      }
    });

    els.editPrice.addEventListener("input", () => {
      if (!selectedProduct) return;
      const val = Number(els.editPrice.value);
      if (val > 0 && val < selectedProduct.precio) {
        els.editPct.value = Math.round(((selectedProduct.precio - val) / selectedProduct.precio) * 100);
      }
    });

    els.saveOfferBtn.addEventListener("click", () => {
      if (!selectedProduct) return;
      const offerPrice = Math.round(Number(els.editPrice.value));
      if (!offerPrice || offerPrice <= 0 || offerPrice >= selectedProduct.precio) {
        setPublishStatus("El precio de oferta debe ser menor al precio regular.", true);
        return;
      }
      const pct = Math.max(1, Math.round(((selectedProduct.precio - offerPrice) / selectedProduct.precio) * 100));
      offersMap[String(selectedProduct.id)] = {
        precioOferta: offerPrice,
        porcentaje: pct,
        etiqueta: (els.editLabel.value || "Oferta Aura Árabe").trim(),
        activa: true,
      };
      saveLocalOffers();
      renderActiveOffers();
      renderSearchResults(els.search.value);
      setPublishStatus(`Oferta guardada para "${selectedProduct.nombre}" (${formatCRC(offerPrice)}). Podés verla en "Ver Tienda" o publicarla en vivo.`);
    });

    els.cancelEditBtn.addEventListener("click", () => {
      selectedProduct = null;
      els.offerEditor.hidden = true;
    });

    els.downloadJsonBtn.addEventListener("click", () => {
      const jsonStr = JSON.stringify(buildOffersPayload(), null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ofertas.json";
      a.click();
      URL.revokeObjectURL(url);
      setPublishStatus('Archivo "ofertas.json" descargado. Reemplazá public/ofertas.json y subí a Netlify.');
    });

    els.clearPreviewBtn.addEventListener("click", async () => {
      localStorage.removeItem(CFG.localOffersKey);
      await loadOffersData();
      renderActiveOffers();
      setPublishStatus("Ofertas recargadas desde el servidor (ofertas.json).");
    });

    // Configuración GitHub
    const savedGh = loadGithubConfig();
    if (savedGh) {
      els.ghRepo.value = savedGh.repo || "";
      els.ghBranch.value = savedGh.branch || "main";
      els.ghToken.value = savedGh.token || "";
    }

    els.saveGhBtn.addEventListener("click", () => {
      const conf = {
        repo: els.ghRepo.value.trim(),
        branch: els.ghBranch.value.trim() || "main",
        token: els.ghToken.value.trim(),
      };
      localStorage.setItem(CFG.localGithubConfigKey, JSON.stringify(conf));
      setPublishStatus("Configuración de GitHub guardada en este navegador.");
    });

    els.publishGithubBtn.addEventListener("click", publishToGitHub);

    els.genHashBtn.addEventListener("click", async () => {
      const p = els.newPassInput.value;
      if (!p) return;
      const h = await sha256Hex(p);
      els.hashOutput.textContent = `Copiá este hash en public/js/config.js (adminPasswordSha256): ${h}`;
    });

    els.logoutBtn.addEventListener("click", () => {
      sessionStorage.removeItem(SESSION_KEY);
      location.reload();
    });
  }

  function loadGithubConfig() {
    try {
      return JSON.parse(localStorage.getItem(CFG.localGithubConfigKey) || "null");
    } catch {
      return null;
    }
  }

  async function publishToGitHub() {
    const conf = loadGithubConfig();
    if (!conf || !conf.repo || !conf.token) {
      setPublishStatus('Primero abrí "Configurar publicación en 1 clic con GitHub" y guardá tu repo y token.', true);
      return;
    }

    setPublishStatus("Publicando ofertas en GitHub...");
    const apiUrl = `https://api.github.com/repos/${conf.repo}/contents/public/ofertas.json`;
    const headers = {
      Authorization: `Bearer ${conf.token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    };

    try {
      let sha = undefined;
      const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(conf.branch)}`, { headers });
      if (getRes.ok) {
        const existing = await getRes.json();
        sha = existing.sha;
      }

      const contentStr = JSON.stringify(buildOffersPayload(), null, 2);
      const b64 = btoa(unescape(encodeURIComponent(contentStr)));

      const putRes = await fetch(apiUrl, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          message: "ofertas: actualizar ofertas desde panel admin",
          content: b64,
          branch: conf.branch,
          ...(sha ? { sha } : {}),
        }),
      });

      if (!putRes.ok) {
        const errData = await putRes.json().catch(() => ({}));
        throw new Error(errData.message || `HTTP ${putRes.status}`);
      }

      setPublishStatus("¡Listo! Ofertas publicadas en GitHub. Netlify actualizará tu tienda en ~30 segundos.");
    } catch (err) {
      setPublishStatus(`No se pudo publicar en GitHub: ${err.message}`, true);
    }
  }

  async function loadOffersData() {
    let serverOffers = {};
    try {
      const r = await fetch("ofertas.json", { cache: "no-cache" });
      if (r.ok) {
        const d = await r.json();
        serverOffers = d && typeof d.ofertas === "object" ? d.ofertas : {};
      }
    } catch {}

    try {
      const localRaw = localStorage.getItem(CFG.localOffersKey);
      if (localRaw) {
        const localParsed = JSON.parse(localRaw);
        offersMap = localParsed && typeof localParsed.ofertas === "object" ? localParsed.ofertas : serverOffers;
        return;
      }
    } catch {}
    offersMap = serverOffers;
  }

  async function openDashboard() {
    els.loginView.hidden = true;
    els.dashboardView.hidden = false;

    const [prodRes, syncRes] = await Promise.all([
      fetch("productos.json", { cache: "no-cache" }),
      fetch("sync-status.json", { cache: "no-cache" }).catch(() => null),
    ]);
    const prodData = await prodRes.json();
    catalog = (prodData.productos || []).map((p) => ({
      ...p,
      _s: normalizeText(`${p.nombre} ${p.marca}`),
    }));
    catalogById = new Map(catalog.map((p) => [Number(p.id), p]));

    els.statProducts.textContent = catalog.length.toLocaleString("es-CR");

    if (syncRes && syncRes.ok) {
      const syncData = await syncRes.json();
      if (syncData.ultima_sincronizacion) {
        els.statSync.textContent = new Date(syncData.ultima_sincronizacion).toLocaleDateString("es-CR", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        });
      }
      els.statChanges.textContent = String(syncData.cambios_precio || 0);
    }

    await loadOffersData();
    renderActiveOffers();
    renderSearchResults("");
  }

  // Login
  els.loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.loginError.textContent = "";
    const user = els.loginUser.value.trim();
    const pass = els.loginPass.value;
    const hash = await sha256Hex(pass);

    if (user === CFG.adminUser && hash === CFG.adminPasswordSha256) {
      sessionStorage.setItem(SESSION_KEY, "1");
      await openDashboard();
    } else {
      els.loginError.textContent = "Usuario o contraseña incorrectos.";
    }
  });

  bindDashboardEvents();

  if (sessionStorage.getItem(SESSION_KEY) === "1") {
    openDashboard();
  }
})();
