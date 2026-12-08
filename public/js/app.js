/**
 * Aura Árabe Perfumería — Motor de Tienda (Catálogo, Filtros, Ofertas Propias y WhatsApp)
 */
(function () {
  "use strict";

  const CFG = window.AURA_CONFIG;
  const PAGE_SIZE = 24;

  const state = {
    allProducts: [],
    filtered: [],
    shownCount: PAGE_SIZE,
    category: "Todos",
    brand: "",
    query: "",
    minPrice: null,
    maxPrice: null,
    sort: "featured",
    offersMap: {},
  };

  // Referencias DOM
  const els = {
    grid: document.getElementById("products-grid"),
    offersSection: document.getElementById("ofertas"),
    offersGrid: document.getElementById("offers-grid"),
    navOffersLink: document.getElementById("nav-offers-link"),
    pillOffers: document.getElementById("pill-offers"),
    btnViewAllOffers: document.getElementById("btn-view-all-offers"),
    searchInput: document.getElementById("search-input"),
    searchClear: document.getElementById("search-clear"),
    sortSelect: document.getElementById("sort-select"),
    brandSelect: document.getElementById("brand-select"),
    minPrice: document.getElementById("min-price"),
    maxPrice: document.getElementById("max-price"),
    resetBtn: document.getElementById("reset-filters"),
    emptyResetBtn: document.getElementById("empty-reset-btn"),
    categoryPills: document.getElementById("category-pills"),
    resultsCounter: document.getElementById("results-counter"),
    syncBadge: document.getElementById("sync-badge"),
    statTotal: document.getElementById("stat-total-products"),
    emptyState: document.getElementById("empty-state"),
    loadMoreWrap: document.getElementById("load-more-wrap"),
    loadMoreBtn: document.getElementById("load-more-btn"),
    modal: document.getElementById("product-modal"),
    modalClose: document.getElementById("modal-close"),
    modalImg: document.getElementById("modal-img"),
    modalTags: document.getElementById("modal-tags"),
    modalBrand: document.getElementById("modal-brand"),
    modalTitle: document.getElementById("modal-title"),
    modalPriceBox: document.getElementById("modal-price-box"),
    modalDesc: document.getElementById("modal-desc"),
    modalSpecs: document.getElementById("modal-specs"),
    modalWaBtn: document.getElementById("modal-wa-btn"),
    copySinpeBtn: document.getElementById("copy-sinpe-btn"),
    toast: document.getElementById("toast"),
    yearNow: document.getElementById("year-now"),
  };

  function formatCRC(value) {
    const n = Math.round(Number(value) || 0);
    return "₡" + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function normalizeText(str) {
    return (str || "")
      .toString()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function buildWhatsAppProductUrl(product) {
    const priceText = formatCRC(product.precioFinal);
    const msg = `Hola, me gustaría cotizar un perfume o hacer un pedido: ${product.nombre} - Precio: ${priceText}`;
    return `https://wa.me/${CFG.whatsappNumber}?text=${encodeURIComponent(msg)}`;
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.remove("show"), 2600);
  }

  function loadLocalOfferOverrides() {
    try {
      const raw = localStorage.getItem(CFG.localOffersKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed.ofertas === "object" ? parsed.ofertas : null;
    } catch {
      return null;
    }
  }

  function enrichProductsWithOffers(products, offersMap) {
    return products.map((p) => {
      const offer = offersMap[String(p.id)];
      let hasOffer = false;
      let precioFinal = Number(p.precio) || 0;
      let descuentoPct = 0;
      let etiquetaOferta = "";

      if (offer && offer.activa !== false) {
        if (offer.precioOferta && Number(offer.precioOferta) > 0 && Number(offer.precioOferta) < precioFinal) {
          precioFinal = Math.round(Number(offer.precioOferta));
          descuentoPct = Math.round(((p.precio - precioFinal) / p.precio) * 100);
          hasOffer = true;
        } else if (offer.porcentaje && Number(offer.porcentaje) > 0 && Number(offer.porcentaje) < 95) {
          descuentoPct = Math.round(Number(offer.porcentaje));
          precioFinal = Math.round(p.precio * (1 - descuentoPct / 100));
          hasOffer = true;
        }
        etiquetaOferta = offer.etiqueta || "Oferta Aura Árabe";
      }

      return {
        ...p,
        precioRegular: Number(p.precio) || 0,
        precioFinal,
        tieneOferta: hasOffer,
        descuentoPct,
        etiquetaOferta,
        _search: normalizeText(`${p.nombre} ${p.marca} ${(p.categorias || []).join(" ")}`),
      };
    });
  }

  function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";

    const primaryCat = product.es_arabe
      ? "Árabe"
      : (product.categorias || []).includes("Estuches")
      ? "Estuche"
      : "Diseñador";

    const waUrl = buildWhatsAppProductUrl(product);

    card.innerHTML = `
      <div class="product-media" data-open-id="${product.id}">
        <div class="card-badges">
          <span class="badge-cat">${primaryCat}</span>
          ${product.tieneOferta ? `<span class="badge-offer">-${product.descuentoPct}% OFF</span>` : ""}
        </div>
        <img
          src="${product.imagen}"
          alt="${escapeHtml(product.nombre)}"
          loading="lazy"
          decoding="async"
          onerror="this.onerror=null;this.src='images/brand/logo.webp';"
        />
      </div>
      <div class="product-body">
        <div class="product-brand">${escapeHtml(product.marca)}</div>
        <h3 class="product-title" data-open-id="${product.id}">${escapeHtml(product.nombre)}</h3>
        <div class="product-meta-line">${escapeHtml(product.genero || "Unisex")} • ${escapeHtml(product.presentacion || "Original")}</div>
        <div class="product-price-wrap">
          <span class="price-current">${formatCRC(product.precioFinal)}</span>
          ${product.tieneOferta ? `<span class="price-old">${formatCRC(product.precioRegular)}</span>` : ""}
          ${product.tieneOferta && product.etiquetaOferta ? `<span class="offer-label-chip">${escapeHtml(product.etiquetaOferta)}</span>` : ""}
        </div>
        <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="card-wa-btn">
          Pedir por WhatsApp
        </a>
      </div>
    `;

    card.querySelectorAll("[data-open-id]").forEach((el) => {
      el.addEventListener("click", () => openProductModal(product));
    });

    return card;
  }

  function escapeHtml(str) {
    return (str || "")
      .toString()
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderOffersSection() {
    const offers = state.allProducts.filter((p) => p.tieneOferta);
    if (offers.length === 0) {
      els.offersSection.hidden = true;
      els.navOffersLink.hidden = true;
      els.pillOffers.hidden = true;
      return;
    }

    els.offersSection.hidden = false;
    els.navOffersLink.hidden = false;
    els.pillOffers.hidden = false;
    els.pillOffers.textContent = `🔥 Ofertas (${offers.length})`;

    els.offersGrid.innerHTML = "";
    const frag = document.createDocumentFragment();
    offers.slice(0, 8).forEach((p) => frag.appendChild(createProductCard(p)));
    els.offersGrid.appendChild(frag);
  }

  function populateBrands() {
    const counts = new Map();
    state.allProducts.forEach((p) => {
      if (p.marca) counts.set(p.marca, (counts.get(p.marca) || 0) + 1);
    });
    const sortedBrands = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], "es"));
    els.brandSelect.innerHTML = '<option value="">Todas las marcas (' + sortedBrands.length + ")</option>";
    const frag = document.createDocumentFragment();
    sortedBrands.forEach(([brand, count]) => {
      const opt = document.createElement("option");
      opt.value = brand;
      opt.textContent = `${brand} (${count})`;
      frag.appendChild(opt);
    });
    els.brandSelect.appendChild(frag);
  }

  function applyFilters(resetPagination = true) {
    if (resetPagination) state.shownCount = PAGE_SIZE;

    const q = normalizeText(state.query).trim();
    const tokens = q ? q.split(/\s+/) : [];

    let list = state.allProducts.filter((p) => {
      if (state.category === "Ofertas") {
        if (!p.tieneOferta) return false;
      } else if (state.category !== "Todos") {
        if (!(p.categorias || []).includes(state.category)) return false;
      }

      if (state.brand && p.marca !== state.brand) return false;
      if (state.minPrice !== null && p.precioFinal < state.minPrice) return false;
      if (state.maxPrice !== null && p.precioFinal > state.maxPrice) return false;

      if (tokens.length > 0) {
        for (const t of tokens) {
          if (!p._search.includes(t)) return false;
        }
      }
      return true;
    });

    // Ordenamiento
    if (state.sort === "price-asc") {
      list.sort((a, b) => a.precioFinal - b.precioFinal);
    } else if (state.sort === "price-desc") {
      list.sort((a, b) => b.precioFinal - a.precioFinal);
    } else if (state.sort === "name-asc") {
      list.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    } else {
      // Destacados: primero ofertas propias, luego árabes populares, luego orden alfabético
      list.sort((a, b) => {
        if (a.tieneOferta !== b.tieneOferta) return a.tieneOferta ? -1 : 1;
        if (a.es_arabe !== b.es_arabe) return a.es_arabe ? -1 : 1;
        return a.nombre.localeCompare(b.nombre, "es");
      });
    }

    state.filtered = list;
    renderGrid();
  }

  function renderGrid() {
    const total = state.filtered.length;
    const slice = state.filtered.slice(0, state.shownCount);

    els.grid.innerHTML = "";
    if (total === 0) {
      els.emptyState.hidden = false;
      els.loadMoreWrap.hidden = true;
      els.resultsCounter.innerHTML = "Mostrando <strong>0</strong> perfumes";
      return;
    }

    els.emptyState.hidden = true;
    const frag = document.createDocumentFragment();
    slice.forEach((p) => frag.appendChild(createProductCard(p)));
    els.grid.appendChild(frag);

    els.resultsCounter.innerHTML = `Mostrando <strong>${slice.length}</strong> de <strong>${total.toLocaleString("es-CR")}</strong> perfumes`;

    if (slice.length < total) {
      els.loadMoreWrap.hidden = false;
      const remaining = total - slice.length;
      els.loadMoreBtn.textContent = `Cargar más perfumes (${remaining.toLocaleString("es-CR")} restantes)`;
    } else {
      els.loadMoreWrap.hidden = true;
    }
  }

  function openProductModal(product) {
    els.modalImg.src = product.imagen;
    els.modalImg.alt = product.nombre;
    els.modalImg.onerror = () => {
      els.modalImg.onerror = null;
      els.modalImg.src = "images/brand/logo.webp";
    };

    els.modalTags.innerHTML = (product.categorias || [])
      .map((c) => `<span class="badge-cat">${escapeHtml(c)}</span>`)
      .join("") + (product.tieneOferta ? `<span class="badge-offer">-${product.descuentoPct}% OFF</span>` : "");

    els.modalBrand.textContent = product.marca;
    els.modalTitle.textContent = product.nombre;
    els.modalPriceBox.innerHTML = `
      <span class="modal-price">${formatCRC(product.precioFinal)}</span>
      ${product.tieneOferta ? `<span class="price-old" style="font-size:1rem;">${formatCRC(product.precioRegular)}</span>` : ""}
    `;
    els.modalDesc.textContent = product.descripcion || "";
    els.modalSpecs.innerHTML = `
      <div><span>Casa Perfumera</span><strong>${escapeHtml(product.marca)}</strong></div>
      <div><span>Género</span><strong>${escapeHtml(product.genero || "Unisex")}</strong></div>
      <div><span>Presentación</span><strong>${escapeHtml(product.presentacion || "Estándar")}</strong></div>
      <div><span>Concentración</span><strong>${escapeHtml(product.concentracion || "Original")}</strong></div>
    `;
    els.modalWaBtn.href = buildWhatsAppProductUrl(product);

    els.modal.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    els.modal.classList.remove("open");
    document.body.style.overflow = "";
  }

  function setCategory(cat) {
    state.category = cat;
    els.categoryPills.querySelectorAll(".pill-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.cat === cat);
    });
    applyFilters(true);
  }

  function resetAllFilters() {
    state.category = "Todos";
    state.brand = "";
    state.query = "";
    state.minPrice = null;
    state.maxPrice = null;
    state.sort = "featured";

    els.searchInput.value = "";
    els.searchClear.hidden = true;
    els.brandSelect.value = "";
    els.minPrice.value = "";
    els.maxPrice.value = "";
    els.sortSelect.value = "featured";

    setCategory("Todos");
  }

  function bindEvents() {
    let searchTimer;
    els.searchInput.addEventListener("input", () => {
      const val = els.searchInput.value;
      els.searchClear.hidden = !val;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.query = val;
        applyFilters(true);
      }, 140);
    });

    els.searchClear.addEventListener("click", () => {
      els.searchInput.value = "";
      els.searchClear.hidden = true;
      state.query = "";
      applyFilters(true);
      els.searchInput.focus();
    });

    els.categoryPills.addEventListener("click", (e) => {
      const btn = e.target.closest(".pill-btn");
      if (!btn) return;
      setCategory(btn.dataset.cat);
    });

    els.btnViewAllOffers.addEventListener("click", () => {
      setCategory("Ofertas");
      document.getElementById("catalogo").scrollIntoView({ behavior: "smooth" });
    });

    els.brandSelect.addEventListener("change", () => {
      state.brand = els.brandSelect.value;
      applyFilters(true);
    });

    els.sortSelect.addEventListener("change", () => {
      state.sort = els.sortSelect.value;
      applyFilters(true);
    });

    const onPriceChange = () => {
      const minV = parseInt(els.minPrice.value, 10);
      const maxV = parseInt(els.maxPrice.value, 10);
      state.minPrice = Number.isFinite(minV) && minV > 0 ? minV : null;
      state.maxPrice = Number.isFinite(maxV) && maxV > 0 ? maxV : null;
      applyFilters(true);
    };
    els.minPrice.addEventListener("input", onPriceChange);
    els.maxPrice.addEventListener("input", onPriceChange);

    els.resetBtn.addEventListener("click", resetAllFilters);
    els.emptyResetBtn.addEventListener("click", resetAllFilters);

    els.loadMoreBtn.addEventListener("click", () => {
      state.shownCount += PAGE_SIZE;
      renderGrid();
    });

    els.modalClose.addEventListener("click", closeModal);
    els.modal.addEventListener("click", (e) => {
      if (e.target === els.modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && els.modal.classList.contains("open")) closeModal();
    });

    els.copySinpeBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(CFG.sinpeRaw);
        showToast("Número SINPE 8981-7793 copiado");
      } catch {
        showToast("SINPE Móvil: 8981-7793");
      }
    });
  }

  async function init() {
    if (els.yearNow) els.yearNow.textContent = String(new Date().getFullYear());
    bindEvents();

    try {
      const [prodRes, offersRes] = await Promise.all([
        fetch("productos.json", { cache: "no-cache" }),
        fetch("ofertas.json", { cache: "no-cache" }).catch(() => null),
      ]);

      const prodData = await prodRes.json();
      let serverOffers = {};
      if (offersRes && offersRes.ok) {
        const od = await offersRes.json();
        serverOffers = od && typeof od.ofertas === "object" ? od.ofertas : {};
      }

      // Si el admin guardó una vista previa local en este navegador, se combina
      const localOverrides = loadLocalOfferOverrides();
      state.offersMap = localOverrides || serverOffers;

      const rawProducts = Array.isArray(prodData.productos) ? prodData.productos : [];
      state.allProducts = enrichProductsWithOffers(rawProducts, state.offersMap);

      if (els.statTotal) {
        els.statTotal.textContent = `${state.allProducts.length.toLocaleString("es-CR")}+`;
      }
      if (prodData.actualizado && els.syncBadge) {
        const d = new Date(prodData.actualizado);
        els.syncBadge.textContent = `Precios actualizados: ${d.toLocaleDateString("es-CR", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}`;
      }

      populateBrands();
      renderOffersSection();
      applyFilters(true);
    } catch (err) {
      console.error("Error cargando catálogo:", err);
      els.resultsCounter.textContent = "No se pudo cargar el catálogo. Recargá la página o escribinos por WhatsApp.";
    }
  }

  init();
})();
