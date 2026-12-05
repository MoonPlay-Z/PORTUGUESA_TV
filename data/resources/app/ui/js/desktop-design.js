/* =============================================================================
   DESIGN v2 — Portuguesa TV PC Edition (diseño/code.html)
   - Shell PC de 3 columnas en Inicio (Header superior + Sidebar izq + Video 16:9
     con tira de info/acciones + Drawer derecho de canales con tabs/filtro).
   - Overlays del reproductor a pantalla completa (#screen-player).
   ============================================================================= */
(function () {
  "use strict";

  var RECENT_KEY = "portug_recent_channels_v1";
  var activeDrawerTab = "all"; // "all" | "fav" | "recent"
  var drawerFilterQuery = "";

  var TAB_META = {
    "TV": { icon: "tv", label: "Canales 24/7" },
    "CANALES 24/7": { icon: "tv", label: "Canales 24/7" },
    "DESTACADOS": { icon: "thumb_up", label: "Recomendados" },
    "RECOMENDADOS": { icon: "thumb_up", label: "Recomendados" },
    "PELÍCULA": { icon: "movie", label: "Películas" },
    "PELICULA": { icon: "movie", label: "Películas" },
    "PELÍCULAS": { icon: "movie", label: "Películas" },
    "SERIES": { icon: "live_tv", label: "Series" },
    "KIDS": { icon: "child_care", label: "Infantil" },
    "INFANTIL": { icon: "child_care", label: "Infantil" },
    "ANIME": { icon: "animation", label: "Anime" },
    "ANIMACIÓN": { icon: "animation", label: "Anime" },
    "NOVELAS": { icon: "menu_book", label: "Novelas" },
    "HISTORIAL": { icon: "history", label: "Historial" }
  };

  var SVG_PATHS = {
    tv: "M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z",
    thumb_up: "M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z",
    movie: "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z",
    live_tv: "M21 6h-7.59l3.29-3.29L16 2l-4 4-4-4-.71.71L10.59 6H3c-1.1 0-2 .89-2 2v12c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.11-.9-2-2-2zm0 14H3V8h18v12zM9 10v8l7-4z",
    child_care: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8 0-.29.02-.58.05-.86 2.36-1.05 4.23-2.98 5.21-5.37C11.07 8.33 14.05 10 17.42 10c.78 0 1.53-.09 2.25-.26.21.71.33 1.47.33 2.26 0 4.41-3.59 8-8 8zM9.5 13.5c.83 0 1.5-.67 1.5-1.5s-.67-1.5-1.5-1.5S8 11.17 8 12s.67 1.5 1.5 1.5zm5 0c.83 0 1.5-.67 1.5-1.5s-.67-1.5-1.5-1.5-1.5.67-1.5 1.5.67 1.5 1.5 1.5z",
    animation: "M15 2c-3.87 0-7 3.13-7 7 0 3.87 3.13 7 7 7s7-3.13 7-7c0-3.87-3.13-7-7-7zm0 12c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zM9 13.85C7.17 13.09 6 11.19 6 9c0-2.19 1.17-4.09 3-4.85V2.06C5.93 2.9 4 5.71 4 9s1.93 6.1 5 6.94v-2.09zM5.21 17.5C3.22 15.96 2 13.62 2 11c0-2.62 1.22-4.96 3.21-6.5V2.2C2.07 4.02 0 7.27 0 11s2.07 6.98 5.21 8.8v-2.3z",
    menu_book: "M21 5c-1.11-.35-2.33-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z",
    history: "M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z",
    star: "M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z",
    play_arrow: "M8 5v14l11-7z",
    pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
    volume_up: "M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
    volume_off: "M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z",
    pip: "M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z",
    fullscreen: "M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z",
    epg: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
    share: "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z",
    filter_list: "M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z"
  };

  function svgIcon(name, cls) {
    var d = SVG_PATHS[name] || SVG_PATHS.tv;
    return '<svg class="pc-svg-ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="' + d + '"/></svg>';
  }

  function setSlotIcon(el, name) {
    if (!el || el.dataset.pcIcon === name) return;
    el.dataset.pcIcon = name;
    el.innerHTML = svgIcon(name);
  }

  function api() { return window.__portug || null; }

  function setText(el, txt) {
    var s = String(txt == null ? "" : txt);
    if (el && el.textContent !== s) el.textContent = s;
  }

  function initPlutoPlaybackToolbar() {
    var toolbar = document.getElementById("pluto-playback-toolbar");
    var status = document.getElementById("pluto-playback-status");
    var closeButton = document.getElementById("pluto-playback-return");
    var backButton = document.getElementById("pluto-playback-back");
    var desktop = window.portugDesktopInfo;
    if (!toolbar || !desktop) return;

    if (closeButton) {
      closeButton.addEventListener("click", function () {
        desktop.closePlutoPlayer().catch(function () {
          setText(status, "No se pudo volver a PORTUGUESA TV.");
        });
      });
    }
    if (backButton) {
      backButton.addEventListener("click", function () {
        desktop.goBackPlutoPlayer().catch(function () {
          setText(status, "No se pudo volver atrás en Pluto TV.");
        });
      });
    }
    if (typeof desktop.onPlutoPlayerState === "function") {
      desktop.onPlutoPlayerState(function (state) {
        var isOpen = !!(state && state.open);
        toolbar.hidden = !isOpen;
        setText(status, isOpen ? state.message : "");
      });
    }
  }

  function toggleCls(el, cls, force) {
    if (!el || !el.classList) return;
    var want = !!force;
    if (el.classList.contains(cls) !== want) el.classList.toggle(cls, want);
  }

  var tabsObserver = null;
  var pagesObserver = null;
  var rowsObserver = null;
  var plutoCatalogState = {
    view: "live",
    categories: [],
    channels: [],
    publicCatalogs: {
      movies: { items: [], categories: [], loaded: false, loading: false, error: null },
      shows: { items: [], categories: [], loaded: false, loading: false, error: null }
    },
    searchResults: [],
    searchResultsQuery: "",
    searchLoading: false,
    searchError: "",
    searchRequestId: 0,
    category: "",
    query: "",
    loaded: false,
    loading: false,
    channelError: null,
    loadId: 0,
    playId: 0,
    detailReturnFocus: null,
    detailItem: null,
    detailShowSlug: "",
    detailSeasonNumber: 0,
    detailRequestId: 0,
    previewWasPlaying: false
  };
  var plutoSearchTimer = null;

  function isTextEntry(target) {
    if (!target) return false;
    var tag = String(target.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || !!target.isContentEditable;
  }

  function channelKey(ch) {
    if (!ch) return "";
    return String(ch.channelCode || ch.streamUrl || ch.id || ch.name || "");
  }

  function loadRecents() {
    try {
      var raw = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (_) { return []; }
  }

  var lastPushedKey = "";
  function pushRecentChannel(ch) {
    var k = channelKey(ch);
    if (!k || k === lastPushedKey) return;
    lastPushedKey = k;
    var list = loadRecents().filter(function (x) { return x && x.key !== k; });
    list.unshift({
      key: k,
      name: ch.name || "Canal",
      category: ch.category || ch.group || "",
      logo: ch.logo || ""
    });
    if (list.length > 30) list.length = 30;
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function currentChannelObj() {
    var p = api();
    if (!p || !p.state || !Array.isArray(p.channels)) return null;
    return p.channels[p.state.channel] || p.channels[0] || null;
  }

  function isChannelFavorite(ch) {
    var p = api();
    if (!ch || !p || !p.state) return false;
    var favs = p.state.liveFavorites || {};
    var k = channelKey(ch);
    return !!(favs[k] || ch.fav);
  }

  function formatClock() {
    var d = new Date();
    var h = d.getHours();
    var m = d.getMinutes();
    var ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return h + ":" + (m < 10 ? "0" + m : m) + " " + ampm;
  }

  /* =========================================================================
     1. TOP DESKTOP HEADER BAR
     ========================================================================= */
  function initHeaderBar() {
    var clockEl = document.getElementById("pc-header-clock");
    var qualEl = document.getElementById("pc-header-quality");
    var searchEl = document.getElementById("pc-global-search");
    var settingsBtn = document.getElementById("pc-btn-settings");
    var profileBtn = document.getElementById("pc-btn-profile");

    function updateHeaderMeta() {
      if (clockEl) clockEl.textContent = formatClock();
      if (qualEl) {
        var p = api();
        var q = (p && typeof p.getPlaybackQuality === "function" && p.getPlaybackQuality()) || "1080";
        var qLabel = /^\d+$/.test(String(q)) ? (q + "p") : String(q).toUpperCase();
        qualEl.textContent = qLabel + " · 60 fps";
      }
    }
    updateHeaderMeta();
    setInterval(updateHeaderMeta, 10000);

    if (settingsBtn) {
      settingsBtn.addEventListener("click", function () {
        var p = api();
        if (p && p.settingsPanel) p.settingsPanel(4);
        else if (p && p.openSettings) p.openSettings();
      });
    }
    if (profileBtn) {
      profileBtn.addEventListener("click", function () {
        var p = api();
        if (p && p.settingsPanel) p.settingsPanel(0);
        else if (p && p.openSettings) p.openSettings();
      });
    }
    if (searchEl) {
      searchEl.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") {
          ev.preventDefault();
          var q = String(searchEl.value || "").trim();
          var p = api();
          if (p && p.search) {
            p.search(q);
            searchEl.blur();
          }
        } else if (ev.key === "Escape") {
          searchEl.blur();
        }
      });
    }

    window.addEventListener("keydown", function (ev) {
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "k") {
        var home = document.getElementById("screen-home");
        if (home && home.classList.contains("is-active") && searchEl) {
          ev.preventDefault();
          ev.stopPropagation();
          searchEl.focus();
          searchEl.select();
        }
      }
    }, true);
  }

  /* =========================================================================
     2. LEFT NAVIGATION SIDEBAR (#home-tabs)
     ========================================================================= */
  function enhanceSidebar() {
    var tabsEl = document.getElementById("home-tabs");
    var homeScreen = document.getElementById("screen-home");
    if (!tabsEl || !homeScreen) return;

    if (tabsObserver) tabsObserver.disconnect();
    try {
      toggleCls(tabsEl, "is-collapsed", false);
      toggleCls(tabsEl, "is-expanded", true);

      var items = tabsEl.querySelectorAll(".tab-item");
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        var titleEl = item.querySelector(".tab-title");
        var iconEl = item.querySelector(".tab-icon");
        if (item.id !== "pc-sidebar-pluto" && item.id.indexOf("pc-sidebar-api-") !== 0 && item.dataset.pcPlutoCloseBound !== "1") {
          item.dataset.pcPlutoCloseBound = "1";
          item.addEventListener("click", closePlutoCatalog);
        }
        if (titleEl && item.dataset.pcStyled !== "1") {
          var raw = String(titleEl.textContent || "").trim().toUpperCase();
          var meta = TAB_META[raw];
          if (meta) {
            setText(titleEl, meta.label);
            if (iconEl) {
              iconEl.innerHTML = svgIcon(meta.icon, "pc-tab-svg-icon");
            }
          }
          item.dataset.pcStyled = "1";
        }
      }

      if (items.length && !tabsEl.querySelector("#pc-sidebar-shortcuts")) {
        var hint = document.createElement("div");
        hint.id = "pc-sidebar-shortcuts";
        hint.className = "pc-sidebar-shortcuts";
        hint.innerHTML =
          '<div class="pc-shortcut-row"><span>Silenciar</span><kbd>M</kbd></div>' +
          '<div class="pc-shortcut-row"><span>Pantalla completa</span><kbd>F</kbd></div>';
        tabsEl.appendChild(hint);
      }

      if (items.length && !tabsEl.querySelector("#pc-sidebar-pluto")) {
        var plutoItem = document.createElement("button");
        plutoItem.type = "button";
        plutoItem.id = "pc-sidebar-pluto";
        plutoItem.className = "tab-item focusable pc-pluto-nav-item";
        plutoItem.setAttribute("aria-label", "Abrir catálogo de Pluto TV");
        plutoItem.title = "Abrir catálogo de Pluto TV";
        plutoItem.dataset.pcStyled = "1";
        plutoItem.innerHTML =
          '<div class="tab-pill"></div>' +
          '<div class="tab-icon">' + svgIcon("live_tv", "pc-tab-svg-icon") + '</div>' +
          '<div class="tab-title">Pluto TV</div>';
        plutoItem._activate = function () { openPlutoCatalog(); };
        plutoItem.addEventListener("click", plutoItem._activate);

        var insertBefore = null;
        var currentItems = tabsEl.querySelectorAll(".tab-item");
        for (var j = 0; j < currentItems.length; j++) {
          var currentTitle = currentItems[j].querySelector(".tab-title");
          var currentName = String(currentTitle && currentTitle.textContent || "").trim().toUpperCase();
          if (currentName.indexOf("PEL") === 0 || currentName.indexOf("SERIE") === 0) {
            insertBefore = currentItems[j];
            break;
          }
        }
        tabsEl.insertBefore(plutoItem, insertBefore);
      }

      if (tabsEl.querySelectorAll(".tab-item").length && !tabsEl.querySelector("[data-pc-api-nav]")) {
        var apiModules = [
          { id: "consumet", label: "Consumet / FlixHQ", icon: "movie" },
          { id: "cinemeta", label: "Cinemeta", icon: "movie" },
          { id: "tvmaze", label: "TVMaze", icon: "tv" },
          { id: "imdb", label: "IMDb", icon: "movie" },
          { id: "archive", label: "Archive.org", icon: "movie" },
          { id: "anilist", label: "AniList", icon: "movie" },
          { id: "imdbapi", label: "IMDb API", icon: "movie" }
        ];
        for (var ai = 0; ai < apiModules.length; ai++) {
          (function (mod) {
            if (tabsEl.querySelector("#pc-sidebar-api-" + mod.id)) return;
            var apiItem = document.createElement("button");
            apiItem.type = "button";
            apiItem.id = "pc-sidebar-api-" + mod.id;
            apiItem.className = "tab-item focusable pc-pluto-nav-item";
            apiItem.setAttribute("aria-label", "Abrir catálogo de " + mod.label);
            apiItem.title = "Catálogo de " + mod.label;
            apiItem.dataset.pcStyled = "1";
            apiItem.dataset.pcApiOpen = mod.id;
            apiItem.innerHTML =
              '<div class="tab-pill"></div>' +
              '<div class="tab-icon">' + svgIcon(mod.icon, "pc-tab-svg-icon") + '</div>' +
              '<div class="tab-title">' + mod.label + '</div>';
            apiItem._activate = function () {
              if (window.PortugOpenApiCatalog) window.PortugOpenApiCatalog(mod.id);
            };
            apiItem.addEventListener("click", function (ev) {
              ev.stopPropagation();
              if (typeof apiItem._activate === "function") apiItem._activate();
            });
            var apiInsertBefore = null;
            var apiItems = tabsEl.querySelectorAll(".tab-item");
            for (var aj = 0; aj < apiItems.length; aj++) {
              var apiTitle = apiItems[aj].querySelector(".tab-title");
              var apiName = String(apiTitle && apiTitle.textContent || "").trim().toUpperCase();
              if (apiName.indexOf("PEL") === 0 || apiName.indexOf("SERIE") === 0) {
                apiInsertBefore = apiItems[aj];
                break;
              }
            }
            tabsEl.insertBefore(apiItem, apiInsertBefore);
          })(apiModules[ai]);
        }
      }
    } finally {
      if (tabsObserver) tabsObserver.observe(tabsEl, { childList: true, attributes: true, subtree: true, attributeFilter: ["class"] });
    }

    syncHomeTabMode();
  }

  function ensurePlutoCatalog() {
    var existing = document.getElementById("pc-pluto-catalog");
    if (existing) return existing;
    var home = document.getElementById("screen-home");
    if (!home) return null;

    var panel = document.createElement("section");
    panel.id = "pc-pluto-catalog";
    panel.className = "pc-pluto-catalog";
    panel.setAttribute("aria-label", "Catálogo de Pluto TV");
    panel.setAttribute("aria-hidden", "true");
    panel.innerHTML =
      '<header class="pc-pluto-header">' +
        '<div class="pc-pluto-heading">' +
          '<h1>Pluto TV</h1>' +
          '<p id="pc-pluto-description">Canales en vivo de películas, series, anime, novelas y más.</p>' +
        '</div>' +
        '<div class="pc-pluto-tools">' +
          '<label class="pc-pluto-search">' +
            '<span class="sr-only">Buscar en Pluto TV</span>' +
            '<input id="pc-pluto-search" type="search" placeholder="Buscar canal o categoría..." autocomplete="off">' +
          '</label>' +
          '<button id="pc-pluto-close" class="pc-pluto-close focusable" type="button">Volver a Canales 24/7</button>' +
        '</div>' +
      '</header>' +
      '<nav class="pc-pluto-modes" aria-label="Tipo de contenido">' +
        '<button id="pc-pluto-mode-all" class="pc-pluto-category focusable" type="button" aria-pressed="false">Todo</button>' +
        '<button id="pc-pluto-mode-live" class="pc-pluto-category focusable" type="button" aria-pressed="true">En vivo</button>' +
        '<button id="pc-pluto-mode-movies" class="pc-pluto-category focusable" type="button" aria-pressed="false">Películas</button>' +
        '<button id="pc-pluto-mode-shows" class="pc-pluto-category focusable" type="button" aria-pressed="false">Series</button>' +
      '</nav>' +
      '<nav id="pc-pluto-categories" class="pc-pluto-categories" aria-label="Categorías de Pluto TV"></nav>' +
      '<div class="pc-pluto-count" id="pc-pluto-count" aria-live="polite"></div>' +
      '<div class="pc-pluto-status-row">' +
        '<div class="pc-pluto-catalog-status" id="pc-pluto-status" role="status" aria-live="polite"></div>' +
        '<button id="pc-pluto-retry" class="pc-pluto-close focusable" type="button" hidden>Reintentar</button>' +
      '</div>' +
      '<div class="pc-pluto-grid" id="pc-pluto-grid"></div>' +
      '<section class="pc-pluto-watch" id="pc-pluto-watch" aria-label="Reproductor de Pluto TV" hidden>' +
        '<div class="pc-pluto-watch-head">' +
          '<button id="pc-pluto-watch-back" class="pc-pluto-close focusable" type="button">‹ Volver al catálogo</button>' +
          '<span>En vivo · Pluto TV</span>' +
        '</div>' +
        '<video id="pc-pluto-video" controls playsinline preload="none"></video>' +
        '<div class="pc-pluto-watch-info">' +
          '<h2 id="pc-pluto-watch-title"></h2>' +
          '<p id="pc-pluto-watch-category"></p>' +
          '<p id="pc-pluto-watch-status" role="status" aria-live="polite"></p>' +
        '</div>' +
      '</section>' +
      '<section class="pc-pluto-detail" id="pc-pluto-detail" role="dialog" aria-modal="true" aria-labelledby="pc-pluto-detail-title" hidden>' +
        '<header class="pc-pluto-detail-header">' +
          '<button id="pc-pluto-detail-back" class="pc-pluto-close focusable" type="button">‹ Volver al catálogo</button>' +
          '<a id="pc-pluto-detail-official" class="pc-pluto-close pc-pluto-detail-official" target="_blank" rel="noopener noreferrer">Reproducir en Pluto TV</a>' +
        '</header>' +
        '<div class="pc-pluto-detail-content">' +
          '<img id="pc-pluto-detail-image" class="pc-pluto-detail-image" alt="" hidden>' +
          '<div class="pc-pluto-detail-copy">' +
            '<h2 id="pc-pluto-detail-title"></h2>' +
            '<div id="pc-pluto-detail-meta" class="pc-pluto-detail-meta"></div>' +
            '<p id="pc-pluto-detail-genres" class="pc-pluto-detail-genres"></p>' +
            '<p id="pc-pluto-detail-description" class="pc-pluto-detail-description"></p>' +
            '<p id="pc-pluto-detail-cast" class="pc-pluto-detail-cast"></p>' +
            '<p id="pc-pluto-detail-collections" class="pc-pluto-detail-collections"></p>' +
          '</div>' +
        '</div>' +
        '<section id="pc-pluto-episodes" class="pc-pluto-episodes" aria-label="Temporadas y episodios" hidden>' +
          '<div class="pc-pluto-episodes-header">' +
            '<label for="pc-pluto-season">Temporada</label>' +
            '<select id="pc-pluto-season" class="focusable"></select>' +
            '<button id="pc-pluto-episodes-retry" class="pc-pluto-close focusable" type="button" hidden>Reintentar</button>' +
          '</div>' +
          '<p id="pc-pluto-episodes-status" role="status" aria-live="polite"></p>' +
          '<div id="pc-pluto-episodes-list" class="pc-pluto-episodes-list"></div>' +
        '</section>' +
      '</section>';
    home.appendChild(panel);

    document.getElementById("pc-pluto-search").addEventListener("input", function (ev) {
      plutoCatalogState.query = String(ev.target.value || "").trim();
      if (plutoCatalogState.view === "all") schedulePlutoSearch(plutoCatalogState.query);
      renderPlutoCatalog();
    });
    document.getElementById("pc-pluto-close").addEventListener("click", closePlutoCatalog);
    document.getElementById("pc-pluto-mode-all").addEventListener("click", function () {
      setPlutoView("all");
    });
    document.getElementById("pc-pluto-mode-live").addEventListener("click", function () {
      setPlutoView("live");
    });
    document.getElementById("pc-pluto-mode-movies").addEventListener("click", function () {
      setPlutoView("movies");
    });
    document.getElementById("pc-pluto-mode-shows").addEventListener("click", function () {
      setPlutoView("shows");
    });
    document.getElementById("pc-pluto-watch-back").addEventListener("click", closePlutoWatch);
    document.getElementById("pc-pluto-detail-back").addEventListener("click", closePlutoDetails);
    document.getElementById("pc-pluto-season").addEventListener("change", function (event) {
      var season = Number(event.target.value);
      if (plutoCatalogState.detailShowSlug && season) {
        loadPlutoShowSeason(plutoCatalogState.detailShowSlug, season);
      }
    });
    document.getElementById("pc-pluto-episodes-retry").addEventListener("click", function () {
      if (plutoCatalogState.detailShowSlug && plutoCatalogState.detailSeasonNumber) {
        loadPlutoShowSeason(plutoCatalogState.detailShowSlug, plutoCatalogState.detailSeasonNumber);
      } else if (plutoCatalogState.detailItem) {
        loadPlutoShowDetail(plutoCatalogState.detailItem);
      }
    });
    document.getElementById("pc-pluto-retry").addEventListener("click", function () {
      if (plutoCatalogState.view === "live") loadPlutoCatalog(true);
      else if (plutoCatalogState.view === "all") {
        if (plutoCatalogState.searchError && plutoCatalogState.query.length >= 2) {
          searchPlutoCatalog(plutoCatalogState.query);
        } else {
          loadPlutoAllCatalog(true);
        }
      }
      else loadPlutoPublicCatalog(plutoCatalogState.view, true);
    });
    panel.addEventListener("keydown", function (ev) {
      var detail = document.getElementById("pc-pluto-detail");
      if (detail && !detail.hidden && ev.key === "Tab") {
        var focusable = detail.querySelectorAll("button:not([disabled]), a[href], select:not([disabled])");
        if (focusable.length) {
          var first = focusable[0];
          var last = focusable[focusable.length - 1];
          if (ev.shiftKey && document.activeElement === first) {
            ev.preventDefault();
            last.focus();
          } else if (!ev.shiftKey && document.activeElement === last) {
            ev.preventDefault();
            first.focus();
          }
        }
      }
      if (ev.key === "Escape") {
        if (detail && !detail.hidden) closePlutoDetails();
        else closePlutoCatalog();
      }
    });
    return panel;
  }

  function openPlutoCatalog() {
    var p = api();
    var panel = ensurePlutoCatalog();
    if (!panel) return;
    var wasOpen = panel.classList.contains("is-open");
    var preview = getPreviewVideo();
    if (!wasOpen) {
      plutoCatalogState.previewWasPlaying = !!(p && p.state && p.state.tab === 0 && preview && !preview.paused);
    }
    panel.classList.add("is-open");
    panel.setAttribute("aria-hidden", "false");
    pauseMainPageMedia();
    if (plutoCatalogState.view === "live") loadPlutoCatalog(false);
    else if (plutoCatalogState.view === "all") {
      loadPlutoAllCatalog(false);
      if (plutoCatalogState.query.length >= 2 &&
          plutoCatalogState.searchResultsQuery !== plutoCatalogState.query) {
        schedulePlutoSearch(plutoCatalogState.query);
      }
    }
    else loadPlutoPublicCatalog(plutoCatalogState.view, false);
  }

  function bindPlutoPreviewPlaybackGuard() {
    document.addEventListener("play", function (event) {
      var panel = document.getElementById("pc-pluto-catalog");
      var catalogVideo = document.getElementById("pc-pluto-video");
      if (panel && panel.classList.contains("is-open") &&
          event.target !== catalogVideo && event.target && typeof event.target.pause === "function") event.target.pause();
    }, true);
  }

  function pauseMainPageMedia() {
    var media = document.querySelectorAll("video, audio");
    for (var i = 0; i < media.length; i++) {
      try { media[i].pause(); } catch (_) {}
    }
  }

  function closePlutoCatalog() {
    var panel = document.getElementById("pc-pluto-catalog");
    if (!panel || !panel.classList.contains("is-open")) return;
    closePlutoDetails();
    closePlutoWatch();
    cancelPlutoSearch();
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
    var previewWasPlaying = plutoCatalogState.previewWasPlaying;
    plutoCatalogState.previewWasPlaying = false;
    if (previewWasPlaying) {
      setTimeout(function () {
        var current = api();
        var preview = getPreviewVideo();
        if (!panel.classList.contains("is-open") && current && current.state && current.state.tab === 0 && preview) {
          var playPromise = preview.play();
          if (playPromise && playPromise.catch) playPromise.catch(function () {});
        }
      }, 0);
    }
  }

  function closePlutoWatch() {
    plutoCatalogState.playId++;
    var watch = document.getElementById("pc-pluto-watch");
    var video = document.getElementById("pc-pluto-video");
    if (video) {
      if (window.PortugDesktopMedia && typeof window.PortugDesktopMedia.stop === "function") {
        window.PortugDesktopMedia.stop(video);
      }
      try { video.pause(); } catch (_) {}
      video.removeAttribute("src");
      try { video.load(); } catch (_) {}
    }
    if (watch) watch.hidden = true;
  }

  function formatPlutoRuntime(seconds) {
    var totalMinutes = Math.floor((Number(seconds) || 0) / 60);
    if (!totalMinutes) return "";
    var hours = Math.floor(totalMinutes / 60);
    var minutes = totalMinutes % 60;
    if (hours && minutes) return hours + " h " + minutes + " min";
    if (hours) return hours + (hours === 1 ? " hora" : " horas");
    return minutes + " min";
  }

  function openPlutoDetails(item, returnFocus) {
    var detail = document.getElementById("pc-pluto-detail");
    if (!detail || !item) return;
    plutoCatalogState.detailReturnFocus = returnFocus || null;
    plutoCatalogState.detailRequestId++;
    plutoCatalogState.detailItem = item;
    plutoCatalogState.detailShowSlug = "";
    plutoCatalogState.detailSeasonNumber = 0;

    var title = String(item.title || "Título Pluto TV");
    var typeLabel = item.type === "shows" ? "Serie" : "Película";
    var meta = [typeLabel];
    if (Number(item.year)) meta.push(String(item.year));
    var runtime = formatPlutoRuntime(item.runtimeSeconds);
    if (runtime) meta.push(runtime);
    if (item.rating) meta.push(String(item.rating));

    var image = document.getElementById("pc-pluto-detail-image");
    if (image) {
      var imageUrl = String(item.heroImage || item.image || "");
      image.hidden = !imageUrl;
      if (imageUrl) image.src = imageUrl;
      else image.removeAttribute("src");
    }
    setText(document.getElementById("pc-pluto-detail-title"), title);
    setText(document.getElementById("pc-pluto-detail-meta"), meta.join(" · "));
    setText(document.getElementById("pc-pluto-detail-genres"), (item.genres || []).join(" · "));
    setText(document.getElementById("pc-pluto-detail-description"), item.description || "Sin sinopsis disponible.");
    setText(document.getElementById("pc-pluto-detail-cast"), item.cast && item.cast.length
      ? "Protagonizada por: " + item.cast.join(", ")
      : "");
    setText(document.getElementById("pc-pluto-detail-collections"), item.collections && item.collections.length
      ? "Colecciones: " + item.collections.join(" · ")
      : "");
    var episodesPanel = document.getElementById("pc-pluto-episodes");
    if (episodesPanel) episodesPanel.hidden = item.type !== "shows";
    if (item.type === "shows") loadPlutoShowDetail(item);

    var officialLink = document.getElementById("pc-pluto-detail-official");
    if (officialLink) officialLink.href = String(item.officialUrl || "https://pluto.tv/latam/");
    detail.hidden = false;
    detail.setAttribute("aria-hidden", "false");
    var back = document.getElementById("pc-pluto-detail-back");
    if (back) back.focus();
  }

  function closePlutoDetails() {
    var detail = document.getElementById("pc-pluto-detail");
    if (!detail || detail.hidden) return;
    detail.hidden = true;
    detail.setAttribute("aria-hidden", "true");
    plutoCatalogState.detailRequestId++;
    plutoCatalogState.detailShowSlug = "";
    plutoCatalogState.detailSeasonNumber = 0;
    plutoCatalogState.detailItem = null;
    var returnFocus = plutoCatalogState.detailReturnFocus;
    plutoCatalogState.detailReturnFocus = null;
    if (returnFocus && typeof returnFocus.focus === "function") returnFocus.focus();
  }

  function getPlutoShowSlug(item) {
    try {
      var officialUrl = new URL(String(item && item.officialUrl || ""));
      if (officialUrl.hostname !== "pluto.tv" && officialUrl.hostname !== "www.pluto.tv") return "";
      var match = officialUrl.pathname.match(/^\/latam\/shows\/([a-z0-9-]+)\/?$/i);
      return match ? match[1] : "";
    } catch (_) {
      return "";
    }
  }

  function setPlutoEpisodesStatus(message, isError) {
    var status = document.getElementById("pc-pluto-episodes-status");
    if (!status) return;
    status.textContent = String(message || "");
    toggleCls(status, "is-error", !!isError);
  }

  function getPlutoErrorText(error, fallback) {
    if (typeof error === "string" && error.trim()) return error;
    if (error && (error.message || error.errorText)) return String(error.message || error.errorText);
    return fallback || "Error desconocido";
  }

  function requestPlutoShowData(kind, requestId, onResult) {
    var p = api();
    if (!p || typeof p.service !== "function") {
      onResult(new Error("El servicio local no está disponible."));
      return;
    }
    p.service("plutoPublicCatalog", { kind: kind }, function (err, data) {
      if (requestId !== plutoCatalogState.detailRequestId) return;
      onResult(err, data);
    });
  }

  function loadPlutoShowDetail(item) {
    var slug = getPlutoShowSlug(item);
    var select = document.getElementById("pc-pluto-season");
    var list = document.getElementById("pc-pluto-episodes-list");
    var retry = document.getElementById("pc-pluto-episodes-retry");
    if (!slug) {
      setPlutoEpisodesStatus("No se pudo identificar la página oficial de esta serie.", true);
      if (retry) retry.hidden = true;
      return;
    }

    plutoCatalogState.detailShowSlug = slug;
    plutoCatalogState.detailSeasonNumber = 0;
    var requestId = ++plutoCatalogState.detailRequestId;
    if (select) {
      while (select.firstChild) select.removeChild(select.firstChild);
      select.disabled = true;
    }
    if (list) while (list.firstChild) list.removeChild(list.firstChild);
    if (retry) retry.hidden = true;
    setPlutoEpisodesStatus("Cargando temporadas y episodios…", false);

    requestPlutoShowData("series:" + encodeURIComponent(slug), requestId, function (err, data) {
      if (err || !data || !Array.isArray(data.seasons)) {
        setPlutoEpisodesStatus("No se pudieron cargar las temporadas de esta serie: " + getPlutoErrorText(err, "respuesta inválida"), true);
        if (retry) retry.hidden = false;
        console.error("[Pluto TV] Falló la carga de temporadas:", err || "Respuesta inválida");
        return;
      }
      if (!data.seasons.length) {
        setPlutoEpisodesStatus("Pluto TV no publicó temporadas para esta serie.", false);
        if (retry) retry.hidden = false;
        return;
      }
      for (var i = 0; i < data.seasons.length; i++) {
        var season = data.seasons[i];
        var option = document.createElement("option");
        option.value = String(Number(season.number) || "");
        option.textContent = String(season.label || ("Temporada " + option.value));
        select.appendChild(option);
      }
      select.disabled = false;
      var selected = Number(data.selectedSeason) || Number(data.seasons[0].number);
      plutoCatalogState.detailSeasonNumber = selected;
      select.value = String(selected);
      renderPlutoShowEpisodes(data.episodes, selected);
    });
  }

  function loadPlutoShowSeason(slug, seasonNumber) {
    var select = document.getElementById("pc-pluto-season");
    var list = document.getElementById("pc-pluto-episodes-list");
    var retry = document.getElementById("pc-pluto-episodes-retry");
    var season = Math.max(1, Number(seasonNumber) || 1);
    var requestId = ++plutoCatalogState.detailRequestId;
    plutoCatalogState.detailSeasonNumber = season;
    if (select) select.value = String(season);
    if (list) while (list.firstChild) list.removeChild(list.firstChild);
    if (retry) retry.hidden = true;
    setPlutoEpisodesStatus("Cargando episodios de la temporada " + season + "…", false);

    requestPlutoShowData(
      "season:" + encodeURIComponent(slug) + ":" + encodeURIComponent(String(season)),
      requestId,
      function (err, data) {
        if (err || !data || !Array.isArray(data.episodes)) {
          setPlutoEpisodesStatus("No se pudieron cargar los episodios de la temporada " + season + ": " + getPlutoErrorText(err, "respuesta inválida"), true);
          if (retry) retry.hidden = false;
          console.error("[Pluto TV] Falló la carga de episodios:", err || "Respuesta inválida");
          return;
        }
        renderPlutoShowEpisodes(data.episodes, season);
      }
    );
  }

  function renderPlutoShowEpisodes(episodes, seasonNumber) {
    var list = document.getElementById("pc-pluto-episodes-list");
    if (!list) return;
    while (list.firstChild) list.removeChild(list.firstChild);
    var items = Array.isArray(episodes) ? episodes : [];
    if (!items.length) {
      setPlutoEpisodesStatus("No hay episodios disponibles para la temporada " + seasonNumber + ".", false);
      return;
    }
    setPlutoEpisodesStatus(items.length + (items.length === 1 ? " episodio disponible." : " episodios disponibles."), false);
    for (var i = 0; i < items.length; i++) {
      var episode = items[i];
      var officialUrl;
      try {
        var parsedUrl = new URL(String(episode.officialUrl || ""));
        if ((parsedUrl.hostname !== "pluto.tv" && parsedUrl.hostname !== "www.pluto.tv") ||
            !/^\/latam\/shows\/[^/?#]+\/episode\/[^/?#]+\/?$/i.test(parsedUrl.pathname)) continue;
        officialUrl = parsedUrl.href;
      } catch (_) {
        continue;
      }
      var link = document.createElement("a");
      link.className = "pc-pluto-episode focusable";
      link.href = officialUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      var title = document.createElement("span");
      title.className = "pc-pluto-episode-title";
      title.textContent = String(episode.title || "Episodio");
      var meta = document.createElement("span");
      meta.className = "pc-pluto-episode-meta";
      meta.textContent = String(episode.label || ("Temporada " + seasonNumber));
      link.appendChild(meta);
      link.appendChild(title);
      if (episode.description) {
        var description = document.createElement("span");
        description.className = "pc-pluto-episode-description";
        description.textContent = String(episode.description);
        link.appendChild(description);
      }
      list.appendChild(link);
    }
  }

  function normalizePlutoCategory(category) {
    return String(category || "").replace(/\s+·\s+Pluto TV$/i, "").trim();
  }

  function normalizePlutoSearchText(value) {
    var text = String(value || "").toLowerCase();
    if (typeof text.normalize === "function") {
      text = text.normalize("NFD").replace(/n\u0303/g, "ñ").replace(/[\u0300-\u036f]/g, "");
    } else {
      text = text.replace(/[áàäâã]/g, "a").replace(/[éèëê]/g, "e")
        .replace(/[íìïî]/g, "i").replace(/[óòöôõ]/g, "o")
        .replace(/[úùüû]/g, "u");
    }
    try {
      return text.replace(new RegExp("[^\\p{L}\\p{N}]+", "gu"), " ").trim();
    } catch (_) {
      return text.replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/g, " ").trim();
    }
  }

  function plutoSearchWordMatches(word, term) {
    if (word.indexOf(term) !== -1) return true;
    if (term.length < 5 || Math.abs(word.length - term.length) > 1) return false;

    var wordIndex = 0;
    var termIndex = 0;
    var differences = 0;
    while (wordIndex < word.length && termIndex < term.length) {
      if (word.charAt(wordIndex) === term.charAt(termIndex)) {
        wordIndex++;
        termIndex++;
        continue;
      }
      if (++differences > 1) return false;
      if (word.length > term.length) wordIndex++;
      else if (term.length > word.length) termIndex++;
      else {
        wordIndex++;
        termIndex++;
      }
    }
    if (wordIndex < word.length || termIndex < term.length) differences++;
    return differences <= 1;
  }

  function plutoSearchWordsMatch(words, term) {
    return words.some(function (word) {
      return plutoSearchWordMatches(word, term);
    });
  }

  function getPlutoSearchRank(item, query) {
    if (!query) return 0;
    var title = normalizePlutoSearchText(item.title || item.name || "");
    var titleWords = title ? title.split(" ") : [];
    var queryWords = query.split(" ").filter(Boolean);
    if (!queryWords.length) return 0;
    if (title === query) return 0;

    var compactTitle = title.replace(/\s/g, "");
    var compactQuery = query.replace(/\s/g, "");
    if (title.indexOf(query) !== -1 || (compactQuery && compactTitle.indexOf(compactQuery) !== -1)) return 1;
    if (queryWords.every(function (term) { return plutoSearchWordsMatch(titleWords, term); })) return 2;

    var searchable = normalizePlutoSearchText([
      item.name, item.title, item.category, (item.collections || []).join(" "),
      item.synopsis, item.description, (item.genres || []).join(" "), (item.cast || []).join(" ")
    ].join(" "));
    var searchableWords = searchable ? searchable.split(" ") : [];
    return queryWords.every(function (term) {
      return plutoSearchWordsMatch(searchableWords, term);
    }) ? 3 : -1;
  }

  function setPlutoStatus(message, isError) {
    var status = document.getElementById("pc-pluto-status");
    if (!status) return;
    status.textContent = String(message || "");
    toggleCls(status, "is-error", !!isError);
  }

  function updatePlutoAllStatus() {
    if (plutoCatalogState.view !== "all") return;
    var retry = document.getElementById("pc-pluto-retry");
    if (plutoCatalogState.searchError) {
      if (retry) retry.hidden = false;
      setPlutoStatus("No se pudo completar la búsqueda oficial de Pluto TV: " + plutoCatalogState.searchError, true);
      return;
    }
    if (plutoCatalogState.searchLoading) {
      if (retry) retry.hidden = true;
      setPlutoStatus("Buscando en el catálogo oficial de Pluto TV…", false);
      return;
    }
    var sources = [
      { label: "canales", loading: plutoCatalogState.loading, loaded: plutoCatalogState.loaded, error: plutoCatalogState.channelError },
      { label: "películas", loading: plutoCatalogState.publicCatalogs.movies.loading, loaded: plutoCatalogState.publicCatalogs.movies.loaded, error: plutoCatalogState.publicCatalogs.movies.error },
      { label: "series", loading: plutoCatalogState.publicCatalogs.shows.loading, loaded: plutoCatalogState.publicCatalogs.shows.loaded, error: plutoCatalogState.publicCatalogs.shows.error }
    ];
    var pending = sources.some(function (source) { return source.loading; });
    var failed = sources.filter(function (source) { return !!source.error; });
    if (retry) retry.hidden = pending || !failed.length;
    if (pending) {
      setPlutoStatus("Cargando canales, películas y series de Pluto TV…", false);
      return;
    }
    if (failed.length) {
      var available = sources.some(function (source) { return source.loaded; });
      setPlutoStatus(
        (available ? "Resultados parciales. " : "") +
          "No se pudieron cargar " + failed.map(function (source) { return source.label; }).join(", ") + ".",
        true
      );
      return;
    }
    setPlutoStatus(
      "Listo: " + plutoCatalogState.channels.length + " canales, " +
        plutoCatalogState.publicCatalogs.movies.items.length + " películas y " +
        plutoCatalogState.publicCatalogs.shows.items.length + " series.",
      false
    );
  }

  function cancelPlutoSearch() {
    var pending = !!plutoSearchTimer || plutoCatalogState.searchLoading || !!plutoCatalogState.searchError;
    if (plutoSearchTimer) clearTimeout(plutoSearchTimer);
    plutoSearchTimer = null;
    plutoCatalogState.searchRequestId++;
    plutoCatalogState.searchLoading = false;
    plutoCatalogState.searchError = "";
    if (pending) plutoCatalogState.searchResultsQuery = "";
  }

  function schedulePlutoSearch(query) {
    if (plutoSearchTimer) clearTimeout(plutoSearchTimer);
    plutoSearchTimer = null;
    plutoCatalogState.searchRequestId++;
    plutoCatalogState.searchResults = [];
    plutoCatalogState.searchResultsQuery = query;
    plutoCatalogState.searchError = "";
    var term = String(query || "").trim();
    plutoCatalogState.searchLoading = term.length >= 2;
    if (term.length < 2) {
      updatePlutoAllStatus();
      return;
    }
    updatePlutoAllStatus();
    plutoSearchTimer = setTimeout(function () {
      plutoSearchTimer = null;
      searchPlutoCatalog(term);
    }, 320);
  }

  function searchPlutoCatalog(query) {
    var p = api();
    var term = String(query || "").trim();
    var requestId = ++plutoCatalogState.searchRequestId;
    plutoCatalogState.searchLoading = true;
    plutoCatalogState.searchError = "";
    if (!p || typeof p.service !== "function") {
      plutoCatalogState.searchLoading = false;
      plutoCatalogState.searchError = "El servicio local no está disponible.";
      updatePlutoAllStatus();
      renderPlutoCatalog();
      return;
    }

    updatePlutoAllStatus();
    renderPlutoCatalog();
    p.service("plutoPublicCatalog", { kind: "search:" + encodeURIComponent(term) }, function (err, data) {
      if (requestId !== plutoCatalogState.searchRequestId) return;
      plutoCatalogState.searchLoading = false;
      if (err || !data || !Array.isArray(data.items)) {
        plutoCatalogState.searchError = getPlutoErrorText(err, "Respuesta inválida");
        console.error("[Pluto TV] Falló la búsqueda oficial:", err || "Respuesta inválida");
      } else {
        plutoCatalogState.searchResults = data.items.filter(function (item) {
          return item && item.source === "pluto-public" && item.officialUrl;
        });
        plutoCatalogState.searchResultsQuery = term;
      }
      updatePlutoAllStatus();
      renderPlutoCatalog();
    });
  }

  function loadPlutoAllCatalog(force) {
    loadPlutoCatalog(force);
    loadPlutoPublicCatalog("movies", force);
    loadPlutoPublicCatalog("shows", force);
    updatePlutoAllStatus();
  }

  function setPlutoView(view) {
    if (view !== "all" && view !== "live" && view !== "movies" && view !== "shows") return;
    if (view !== "all") cancelPlutoSearch();
    closePlutoDetails();
    closePlutoWatch();
    plutoCatalogState.view = view;
    plutoCatalogState.category = "";
    setPlutoStatus("", false);
    var retryButton = document.getElementById("pc-pluto-retry");
    if (retryButton) retryButton.hidden = true;
    var modeButtons = {
      all: document.getElementById("pc-pluto-mode-all"),
      live: document.getElementById("pc-pluto-mode-live"),
      movies: document.getElementById("pc-pluto-mode-movies"),
      shows: document.getElementById("pc-pluto-mode-shows")
    };
    Object.keys(modeButtons).forEach(function (key) {
      if (modeButtons[key]) modeButtons[key].setAttribute("aria-pressed", key === view ? "true" : "false");
    });
    var description = document.getElementById("pc-pluto-description");
    if (description) {
      description.textContent = view === "live"
        ? "Canales en vivo de películas, series, anime, novelas y más."
        : view === "all"
          ? "Busca en los canales, películas y series disponibles de Pluto TV."
          : "Selección pública de Pluto TV. La reproducción se abre en el sitio oficial.";
    }
    var search = document.getElementById("pc-pluto-search");
    if (search) {
      search.placeholder = view === "live"
        ? "Buscar canal o categoría..."
        : view === "all"
          ? "Buscar canales, películas o series..."
        : view === "movies"
          ? "Buscar película por título, actor o género..."
          : "Buscar serie, actor o género...";
    }
    if (view === "live") loadPlutoCatalog(false);
    else if (view === "all") loadPlutoAllCatalog(false);
    else loadPlutoPublicCatalog(view, false);
    if (view === "all") schedulePlutoSearch(plutoCatalogState.query);
    renderPlutoCatalog();
  }

  function loadPlutoPublicCatalog(kind, force) {
    var p = api();
    var catalog = plutoCatalogState.publicCatalogs[kind];
    if (!catalog) return;
    if (!p || typeof p.service !== "function") {
      catalog.error = new Error("El servicio local no está disponible.");
      catalog.loading = false;
      setPlutoStatus("El servicio local no está disponible. Inicia PORTUGUESA TV e inténtalo de nuevo.", true);
      updatePlutoAllStatus();
      renderPlutoCatalog();
      return;
    }
    if (!force && catalog.loading) return;
    if (!force && catalog.loaded) {
      if (plutoCatalogState.view === kind) setPlutoStatus("Selección pública; la reproducción continúa en Pluto TV.", false);
      updatePlutoAllStatus();
      renderPlutoCatalog();
      return;
    }

    catalog.loading = true;
    catalog.loaded = false;
    catalog.error = null;
    catalog.items = [];
    catalog.categories = [];
    setPlutoStatus("Cargando metadatos públicos de Pluto TV…", false);
    var retry = document.getElementById("pc-pluto-retry");
    if (retry) retry.hidden = true;
    renderPlutoCatalog();

    p.service("plutoPublicCatalog", { kind: kind }, function (err, data) {
      catalog.loading = false;
      if (err || !data || !Array.isArray(data.items)) {
        var message = "No se pudo cargar el catálogo público de Pluto TV.";
        if (err) message += " " + getPlutoErrorText(err);
        else message += " La respuesta no tiene un formato válido.";
        catalog.error = err || new Error("Respuesta inválida del catálogo público.");
        if (plutoCatalogState.view === kind) {
          setPlutoStatus(message, true);
          if (retry) retry.hidden = false;
        }
        console.error("[Pluto TV] Falló la carga de metadatos:", err || "Respuesta inválida");
        updatePlutoAllStatus();
        renderPlutoCatalog();
        return;
      }
      catalog.items = data.items.filter(function (item) {
        return item && item.source === "pluto-public" && item.officialUrl;
      });
      catalog.categories = Array.isArray(data.categories) ? data.categories : [];
      catalog.loaded = true;
      catalog.error = null;
      if (plutoCatalogState.view === kind) setPlutoStatus("Selección pública; la reproducción continúa en Pluto TV.", false);
      updatePlutoAllStatus();
      renderPlutoCatalog();
    });
  }

  function derivePlutoCategories(channels) {
    var seen = {};
    var categories = [];
    for (var i = 0; i < channels.length; i++) {
      var name = String(channels[i] && channels[i].category || "").trim();
      var key = name.toLowerCase();
      if (!name || seen[key]) continue;
      seen[key] = true;
      categories.push({ name: name + " · Pluto TV" });
    }
    return categories;
  }

  function loadPlutoCatalog(force) {
    var p = api();
    if (!p || typeof p.service !== "function") {
      plutoCatalogState.channelError = new Error("El servicio local no está disponible.");
      plutoCatalogState.loading = false;
      setPlutoStatus("El servicio local no está disponible. Inicia PORTUGUESA TV e inténtalo de nuevo.", true);
      updatePlutoAllStatus();
      renderPlutoCatalog();
      return;
    }
    if (!force && plutoCatalogState.loading) return;
    if (!force && plutoCatalogState.loaded) {
      renderPlutoCatalog();
      return;
    }

    var loadId = ++plutoCatalogState.loadId;
    plutoCatalogState.loading = true;
    plutoCatalogState.loaded = false;
    plutoCatalogState.channelError = null;
    plutoCatalogState.categories = [];
    plutoCatalogState.channels = [];
    setPlutoStatus("Cargando el catálogo de canales Pluto TV…", false);
    var retry = document.getElementById("pc-pluto-retry");
    if (retry) retry.hidden = true;
    renderPlutoCatalog();

    var categoriesDone = false;
    var channelsDone = false;
    var categoryError = null;
    var channelError = null;
    var allChannels = [];

    function finishLoad() {
      if (loadId !== plutoCatalogState.loadId || !categoriesDone || !channelsDone) return;
      plutoCatalogState.loading = false;
      if (channelError) {
        plutoCatalogState.channelError = channelError;
        if (plutoCatalogState.view === "live") {
          setPlutoStatus("No se pudo cargar el catálogo de Pluto TV: " + String(channelError.message || channelError), true);
          if (retry) retry.hidden = false;
        }
        console.error("[Pluto TV] Falló la carga de canales:", channelError);
        updatePlutoAllStatus();
        renderPlutoCatalog();
        return;
      }
      plutoCatalogState.channels = allChannels;
      plutoCatalogState.categories = categoryError ? derivePlutoCategories(allChannels) : plutoCatalogState.categories;
      plutoCatalogState.loaded = true;
      plutoCatalogState.channelError = null;
      if (categoryError) {
        console.error("[Pluto TV] No se pudieron cargar las categorías:", categoryError);
        if (plutoCatalogState.view === "live") {
          setPlutoStatus("Canales cargados, pero falló la lista de categorías. Puedes buscar por nombre.", true);
        }
      } else if (plutoCatalogState.view === "live") {
        setPlutoStatus("");
      }
      updatePlutoAllStatus();
      renderPlutoCatalog();
    }

    p.service("plutoCategories", {}, function (err, data) {
      if (loadId !== plutoCatalogState.loadId) return;
      categoryError = err || null;
      plutoCatalogState.categories = !err && data && Array.isArray(data.categories) ? data.categories : [];
      if (!err && (!data || !Array.isArray(data.categories))) {
        categoryError = new Error("Respuesta de categorías Pluto TV inválida");
      }
      categoriesDone = true;
      finishLoad();
    });

    function loadPage(pageNum) {
      p.service("plutoChannels", { pageNum: pageNum, pageSize: 100 }, function (err, data) {
        if (loadId !== plutoCatalogState.loadId) return;
        if (err) {
          channelError = err;
          channelsDone = true;
          return finishLoad();
        }
        var batch = data && Array.isArray(data.channels) ? data.channels : [];
        if (!data || !Array.isArray(data.channels)) {
          channelError = new Error("Respuesta de canales Pluto TV inválida");
          channelsDone = true;
          return finishLoad();
        }
        for (var i = 0; i < batch.length; i++) {
          if (batch[i] && batch[i].source === "pluto-tv") allChannels.push(batch[i]);
        }
        if (data.hasMore && batch.length) return loadPage(pageNum + 1);
        channelsDone = true;
        finishLoad();
      });
    }
    loadPage(1);
  }

  function renderPlutoCatalog() {
    var categoryNav = document.getElementById("pc-pluto-categories");
    var grid = document.getElementById("pc-pluto-grid");
    var countEl = document.getElementById("pc-pluto-count");
    if (!categoryNav || !grid) return;

    var view = plutoCatalogState.view;
    var isAll = view === "all";
    var publicCatalog = view === "movies" || view === "shows" ? plutoCatalogState.publicCatalogs[view] : null;
    var categories = view === "live"
      ? plutoCatalogState.categories.map(function (item) { return normalizePlutoCategory(item.name); })
      : (publicCatalog ? publicCatalog.categories : []);
    var entries = view === "live"
      ? plutoCatalogState.channels
      : isAll
        ? plutoCatalogState.channels.concat(plutoCatalogState.publicCatalogs.movies.items, plutoCatalogState.publicCatalogs.shows.items)
        : (publicCatalog ? publicCatalog.items : []);
    if (isAll && plutoCatalogState.searchResultsQuery === plutoCatalogState.query) {
      entries = entries.concat(plutoCatalogState.searchResults);
    }
    var loading = view === "live"
      ? plutoCatalogState.loading
      : isAll
        ? plutoCatalogState.loading || plutoCatalogState.publicCatalogs.movies.loading ||
          plutoCatalogState.publicCatalogs.shows.loading || plutoCatalogState.searchLoading
        : !!(publicCatalog && publicCatalog.loading);
    var loaded = view === "live"
      ? plutoCatalogState.loaded
      : isAll
        ? !loading
        : !!(publicCatalog && publicCatalog.loaded);
    categoryNav.hidden = isAll;

    while (categoryNav.firstChild) categoryNav.removeChild(categoryNav.firstChild);
    var allButton = document.createElement("button");
    allButton.type = "button";
    allButton.className = "pc-pluto-category focusable";
    allButton.textContent = "Todos";
    allButton.setAttribute("data-category", "");
    allButton.setAttribute("aria-pressed", plutoCatalogState.category ? "false" : "true");
    allButton._activate = function () {
      plutoCatalogState.category = "";
      renderPlutoCatalog();
    };
    allButton.addEventListener("click", allButton._activate);
    categoryNav.appendChild(allButton);

    for (var c = 0; c < categories.length; c++) {
      var label = String(categories[c] || "").trim();
      if (!label) continue;
      (function (categoryLabel) {
        var categoryButton = document.createElement("button");
        categoryButton.type = "button";
        categoryButton.className = "pc-pluto-category focusable";
        categoryButton.textContent = categoryLabel;
        categoryButton.setAttribute("data-category", categoryLabel);
        categoryButton.setAttribute("aria-pressed", plutoCatalogState.category.toLowerCase() === categoryLabel.toLowerCase() ? "true" : "false");
        categoryButton._activate = function () {
          plutoCatalogState.category = categoryLabel;
          renderPlutoCatalog();
        };
        categoryButton.addEventListener("click", categoryButton._activate);
        categoryNav.appendChild(categoryButton);
      })(label);
    }

    while (grid.firstChild) grid.removeChild(grid.firstChild);
    var query = normalizePlutoSearchText(plutoCatalogState.query);
    var category = normalizePlutoSearchText(plutoCatalogState.category);
    if (isAll && !query) {
      if (countEl) countEl.textContent = loading ? "Cargando catálogos…" : "Busca entre canales, películas y series";
      var prompt = document.createElement("div");
      prompt.className = "pc-pluto-empty";
      prompt.textContent = loading
        ? "Cargando catálogos de Pluto TV…"
        : "Escribe un título, actor o género para buscar en todo Pluto TV.";
      grid.appendChild(prompt);
      return;
    }
    var matches = [];
    var seenEntries = Object.create(null);
    for (var i = 0; i < entries.length; i++) {
      var channel = entries[i];
      var entryKey = channel.officialUrl || channel.id || channel.name || channel.title;
      if (entryKey && seenEntries[entryKey]) continue;
      if (entryKey) seenEntries[entryKey] = true;
      var isLiveEntry = channel.source === "pluto-tv";
      var entryCategories = isLiveEntry ? [channel.category || ""] : (channel.collections || []);
      var categoryText = normalizePlutoSearchText(entryCategories.join(" "));
      var hasCategory = isLiveEntry
        ? categoryText === category
        : entryCategories.some(function (name) { return normalizePlutoSearchText(name) === category; });
      if (category && !hasCategory) continue;
      var rank = getPlutoSearchRank(channel, query);
      if (rank < 0) continue;
      matches.push({ item: channel, rank: rank, index: i });
    }
    if (query) {
      matches.sort(function (a, b) { return a.rank - b.rank || a.index - b.index; });
    }

    if (countEl) {
      var labels = {
        all: ["resultado", "resultados"],
        live: ["canal", "canales"],
        movies: ["película", "películas"],
        shows: ["serie", "series"]
      };
      countEl.textContent = loading
        ? (isAll && plutoCatalogState.searchLoading
          ? "Buscando en Pluto TV…"
          : view === "live" ? "Cargando canales…" : "Cargando fichas…")
        : "Mostrando " + matches.length + " " + (matches.length === 1 ? labels[view][0] : labels[view][1]);
    }
    if (!matches.length && !loading) {
      var empty = document.createElement("div");
      empty.className = "pc-pluto-empty";
      empty.textContent = loaded
        ? query
          ? "No encontramos coincidencias. Prueba con otras palabras o revisa las fuentes disponibles."
          : "No hay resultados que coincidan con esta categoría."
        : "El catálogo de Pluto TV aparecerá aquí cuando esté disponible.";
      grid.appendChild(empty);
      return;
    }

    for (var j = 0; j < matches.length; j++) {
      (function (channel) {
        var isLive = channel.source === "pluto-tv";
        var card = document.createElement("button");
        card.type = "button";
        if (isLive) {
          card._plutoChannel = channel;
          card.setAttribute("aria-label", "Reproducir " + String(channel.name || "canal Pluto TV"));
          card._activate = function () { playPlutoChannel(channel); };
          card.addEventListener("click", card._activate);
        } else {
          card.setAttribute("aria-label", "Ver detalles de " + String(channel.title || "título"));
          card._activate = function () { openPlutoDetails(channel, card); };
          card.addEventListener("click", card._activate);
        }
        card.className = "pc-pluto-card focusable" + (isLive ? "" : " pc-pluto-vod-card");

        var logoBox = document.createElement("span");
        logoBox.className = "pc-pluto-card-logo" + (isLive ? "" : " pc-pluto-vod-poster");
        var imageUrl = isLive ? channel.logo : channel.image;
        if (imageUrl) {
          var logo = document.createElement("img");
          logo.src = imageUrl;
          logo.alt = "";
          logo.loading = "lazy";
          logo.onerror = function () { logoBox.classList.add("is-missing-logo"); };
          logoBox.appendChild(logo);
        } else {
          logoBox.classList.add("is-missing-logo");
          logoBox.innerHTML = svgIcon("live_tv");
        }

        var info = document.createElement("span");
        info.className = "pc-pluto-card-info";
        var title = document.createElement("span");
        title.className = "pc-pluto-card-title";
        title.textContent = String(isLive ? (channel.name || "Canal Pluto TV") : (channel.title || "Título Pluto TV"));
        var meta = document.createElement("span");
        meta.className = "pc-pluto-card-category";
        var itemType = channel.type === "shows" ? "Serie" : "Película";
        meta.textContent = String(isLive
          ? (channel.category || "Pluto TV")
          : (isAll ? itemType + " · " : "") + ((channel.collections || []).join(" · ") || "Pluto TV"));
        info.appendChild(title);
        info.appendChild(meta);
        if (!isLive && channel.description) {
          var synopsis = document.createElement("span");
          synopsis.className = "pc-pluto-vod-description";
          synopsis.textContent = String(channel.description);
          info.appendChild(synopsis);
        }
        if (!isLive) {
          var officialLink = document.createElement("span");
          officialLink.className = "pc-pluto-vod-link";
          officialLink.textContent = "Ver detalles";
          info.appendChild(officialLink);
        }
        card.appendChild(logoBox);
        card.appendChild(info);
        grid.appendChild(card);
      })(matches[j].item);
    }
  }

  function playPlutoChannel(channel) {
    var p = api();
    var watch = document.getElementById("pc-pluto-watch");
    var video = document.getElementById("pc-pluto-video");
    var title = document.getElementById("pc-pluto-watch-title");
    var category = document.getElementById("pc-pluto-watch-category");
    var status = document.getElementById("pc-pluto-watch-status");
    if (!p || typeof p.service !== "function" || !watch || !video || !channel || !channel.streamUrl) {
      if (status) status.textContent = "Este canal Pluto TV no tiene una señal reproducible.";
      if (watch) watch.hidden = false;
      return;
    }

    var playId = ++plutoCatalogState.playId;
    watch.hidden = false;
    if (title) title.textContent = String(channel.name || "Pluto TV");
    if (category) category.textContent = String(channel.category || "Canal en vivo");
    if (status) status.textContent = "Conectando con Pluto TV…";
    if (window.PortugDesktopMedia && typeof window.PortugDesktopMedia.stop === "function") {
      window.PortugDesktopMedia.stop(video);
    }
    try { video.pause(); } catch (_) {}
    video.removeAttribute("src");

    p.service("resolveLive", {
      streamUrl: channel.streamUrl,
      channelCode: channel.channelCode || "",
      name: channel.name || ""
    }, function (err, resolved) {
      if (playId !== plutoCatalogState.playId) return;
      if (err || !resolved || !(resolved.proxyPath || resolved.url)) {
        var message = "No se pudo iniciar este canal de Pluto TV.";
        if (err) message += " " + String(err.message || err);
        if (status) status.textContent = message;
        console.error("[Pluto TV] Falló la reproducción:", err || "URL de reproducción vacía");
        return;
      }
      var streamUrl = resolved.proxyPath || resolved.url;
      if (window.PortugDesktopMedia && typeof window.PortugDesktopMedia.load === "function") {
        window.PortugDesktopMedia.load(video, streamUrl, {
          isHls: !!resolved.isHls,
          isLive: true,
          onError: function (message) {
            if (playId === plutoCatalogState.playId && status) status.textContent = String(message || "Error al reproducir Pluto TV.");
          }
        });
      } else {
        video.src = streamUrl;
        video.load();
        var playPromise = video.play();
        if (playPromise && playPromise.catch) playPromise.catch(function (playError) {
          if (status) status.textContent = "No se pudo reproducir este canal: " + String(playError.message || playError);
        });
      }
    });
  }

  function syncHomeTabMode() {
    var homeScreen = document.getElementById("screen-home");
    if (!homeScreen) return;
    var p = api();
    var tabIdx = (p && p.state && typeof p.state.tab === "number") ? p.state.tab : 0;
    var isLive = tabIdx === 0;
    toggleCls(homeScreen, "is-live-tab", isLive);
    toggleCls(homeScreen, "is-vod-tab", !isLive);

    var fab = document.getElementById("desktop-catalog-fab");
    var drawer = document.getElementById("pc-channel-drawer");
    if (fab) {
      if (isLive && drawer) {
        if (fab.parentNode !== drawer) {
          if (pagesObserver) pagesObserver.disconnect();
          try { drawer.appendChild(fab); }
          finally {
            var pagesEl = document.getElementById("home-pages");
            if (pagesObserver && pagesEl) pagesObserver.observe(pagesEl, { childList: true, subtree: true });
          }
        }
      } else if (!isLive && fab.parentNode !== homeScreen) {
        homeScreen.appendChild(fab);
      }
    }
  }

  /* =========================================================================
     3. LIVE PREVIEW STAGE + INFO STRIP + RIGHT CHANNEL DRAWER (TAB 0)
     ========================================================================= */
  function getPreviewVideo() {
    return document.querySelector(".home-page .live-preview-video");
  }

  function syncLivePreviewMeta() {
    var ch = currentChannelObj();
    var p = api();
    var titleEl = document.getElementById("live-preview-title");
    var subEl = document.getElementById("live-preview-subtitle");
    var favBtn = document.getElementById("live-preview-fav-btn");
    var catEl = document.getElementById("pc-strip-category");
    var metaEl = document.getElementById("pc-strip-meta");
    var nextEl = document.getElementById("pc-strip-next");
    var qualBtn = document.getElementById("live-preview-quality");

    if (ch) pushRecentChannel(ch);

    var chName = (ch && ch.name) ? ch.name : "PORTUGUESA TV";
    var chCat = (ch && (ch.category || ch.group)) ? (ch.category || ch.group) : "";
    var activeCat = (p && typeof p.getLiveCategory === "function" && p.getLiveCategory()) || null;
    var catLabel = chCat || (activeCat && activeCat.name && activeCat.name !== "Todos" ? activeCat.name : "EN VIVO 24/7");
    var chIdx = (p && p.state && typeof p.state.channel === "number") ? (p.state.channel + 1) : 1;
    var chNum = chIdx < 10 ? "0" + chIdx : String(chIdx);

    if (titleEl) setText(titleEl, chName);
    if (subEl) setText(subEl, (ch && ch.epg) ? ch.epg : (catLabel + " · Señal en directo"));
    if (favBtn) toggleCls(favBtn, "is-favorite", isChannelFavorite(ch));
    if (catEl) setText(catEl, String(catLabel).toUpperCase());
    if (metaEl) setText(metaEl, "Canal " + chNum + " · Señal estable");
    if (nextEl) setText(nextEl, (ch && ch.epg) ? ch.epg : ("Transmisión continua 24/7 — " + chName));
    if (qualBtn) {
      var q = (p && typeof p.getPlaybackQuality === "function" && p.getPlaybackQuality()) || "1080";
      setText(qualBtn, /^\d+$/.test(String(q)) ? (q + "p") : String(q).toUpperCase());
    }
  }

  function syncPreviewControlsState() {
    var vid = getPreviewVideo();
    var playIcon = document.getElementById("live-preview-play-icon");
    var muteIcon = document.getElementById("live-preview-mute-icon");
    var volEl = document.getElementById("live-preview-vol");
    if (!vid) return;
    if (playIcon) setSlotIcon(playIcon, vid.paused ? "play_arrow" : "pause");
    if (muteIcon) setSlotIcon(muteIcon, (vid.muted || vid.volume === 0) ? "volume_off" : "volume_up");
    if (volEl && document.activeElement !== volEl) {
      volEl.value = String(vid.muted ? 0 : Math.round((vid.volume != null ? vid.volume : 1) * 100));
    }
  }

  function mountLiveStageOverlays(liveMain) {
    if (!liveMain || liveMain.dataset.pcOverlaysReady === "1") return;
    liveMain.dataset.pcOverlaysReady = "1";

    var topOv = document.createElement("div");
    topOv.id = "live-preview-top-overlay";
    topOv.className = "live-preview-top-overlay";
    topOv.innerHTML =
      '<div class="player-live-badge" id="live-preview-badge">' +
        '<span class="player-live-dot"></span>' +
        '<span>EN VIVO</span>' +
      '</div>' +
      '<button type="button" id="live-preview-fav-btn" class="player-fav-btn" title="Añadir canal actual a favoritos" aria-label="Añadir canal actual a favoritos">' +
        '<span class="player-fav-icon">' + svgIcon("star") + '</span>' +
        '<span class="player-fav-text">Favorito</span>' +
      '</button>';

    var botOv = document.createElement("div");
    botOv.id = "live-preview-bottom-overlay";
    botOv.className = "live-preview-bottom-overlay";
    botOv.innerHTML =
      '<div class="player-progress"><div class="player-progress-fill" style="width:100%"></div></div>' +
      '<div class="player-controls-row">' +
        '<div class="player-ctl-cluster">' +
          '<button type="button" id="live-preview-play-btn" class="player-ctl-btn player-ctl-play" title="Pausar / Reanudar (Espacio)" aria-label="Pausar o reanudar">' +
            '<span id="live-preview-play-icon" class="pc-icon-slot">' + svgIcon("pause") + '</span>' +
          '</button>' +
          '<button type="button" id="live-preview-mute-btn" class="player-ctl-btn player-ctl-mute" title="Silenciar (M)" aria-label="Silenciar audio">' +
            '<span id="live-preview-mute-icon" class="pc-icon-slot">' + svgIcon("volume_up") + '</span>' +
          '</button>' +
          '<input type="range" id="live-preview-vol" class="player-vol" min="0" max="100" value="100" step="any" aria-label="Volumen">' +
          '<div class="player-ctl-titles">' +
            '<h1 id="live-preview-title">PORTUGUESA TV</h1>' +
            '<p id="live-preview-subtitle">Cargando canal en directo…</p>' +
          '</div>' +
        '</div>' +
        '<div class="player-ctl-cluster player-ctl-cluster-right">' +
          '<button type="button" id="live-preview-quality" class="player-quality-pill" title="Ajustes de calidad">1080p</button>' +
          '<button type="button" id="live-preview-pip" class="player-ctl-btn player-ctl-icon" title="Imagen en imagen (PiP)" aria-label="Imagen en imagen">' +
            svgIcon("pip") +
          '</button>' +
          '<button type="button" id="live-preview-fs" class="player-ctl-btn player-ctl-icon" title="Pantalla completa (F)" aria-label="Pantalla completa">' +
            svgIcon("fullscreen") +
          '</button>' +
        '</div>' +
      '</div>';

    liveMain.appendChild(topOv);
    liveMain.appendChild(botOv);

    var vid = getPreviewVideo();
    if (vid) {
      vid.addEventListener("play", syncPreviewControlsState);
      vid.addEventListener("pause", syncPreviewControlsState);
      vid.addEventListener("volumechange", syncPreviewControlsState);
      vid.addEventListener("dblclick", function () {
        var p = api();
        if (p && p.openPlayer) p.openPlayer("live");
      });
    }

    var favBtn = document.getElementById("live-preview-fav-btn");
    if (favBtn) {
      favBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var p = api();
        if (p && typeof p.toggleChannelFav === "function") {
          p.toggleChannelFav();
          syncLivePreviewMeta();
        }
      });
    }

    var playBtn = document.getElementById("live-preview-play-btn");
    if (playBtn) {
      playBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var v = getPreviewVideo();
        if (!v) return;
        if (v.paused) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
        else v.pause();
        syncPreviewControlsState();
      });
    }

    var muteBtn = document.getElementById("live-preview-mute-btn");
    if (muteBtn) {
      muteBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var v = getPreviewVideo();
        if (!v) return;
        v.muted = !v.muted;
        syncPreviewControlsState();
      });
    }

    var volEl = document.getElementById("live-preview-vol");
    if (volEl) {
      volEl.addEventListener("input", function (ev) {
        ev.stopPropagation();
        var v = getPreviewVideo();
        if (!v) return;
        var val = Math.max(0, Math.min(100, Number(volEl.value) || 0));
        v.volume = val / 100;
        v.muted = val === 0;
        syncPreviewControlsState();
      });
    }

    var qualBtn = document.getElementById("live-preview-quality");
    if (qualBtn) {
      qualBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var p = api();
        if (p && p.settingsPanel) p.settingsPanel(4);
      });
    }

    var pipBtn = document.getElementById("live-preview-pip");
    if (pipBtn) {
      pipBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var v = getPreviewVideo();
        if (v && v.requestPictureInPicture) {
          try { var pr = v.requestPictureInPicture(); if (pr && pr.catch) pr.catch(function () {}); } catch (_) {}
        }
      });
    }

    var fsBtn = document.getElementById("live-preview-fs");
    if (fsBtn) {
      fsBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var p = api();
        if (p && p.openPlayer) p.openPlayer("live");
      });
    }
  }

  function mountInfoStrip(page0) {
    if (!page0 || page0.querySelector("#pc-live-info-strip")) return;
    var strip = document.createElement("section");
    strip.id = "pc-live-info-strip";
    strip.className = "pc-live-info-strip";
    strip.setAttribute("aria-label", "Información del canal");
    strip.innerHTML =
      '<div class="pc-strip-left">' +
        '<div class="pc-strip-badges">' +
          '<span id="pc-strip-category" class="pc-strip-cat">EN VIVO 24/7</span>' +
          '<span id="pc-strip-meta" class="pc-strip-meta">Canal 01 · Señal estable</span>' +
        '</div>' +
        '<p class="pc-strip-next-line">A continuación: <span id="pc-strip-next">Transmisión continua 24/7</span></p>' +
      '</div>' +
      '<div class="pc-strip-actions">' +
        '<button type="button" id="pc-strip-epg-btn" class="pc-strip-btn">' +
          svgIcon("epg") +
          '<span>Guía EPG</span>' +
        '</button>' +
        '<button type="button" id="pc-strip-share-btn" class="pc-strip-btn">' +
          svgIcon("share") +
          '<span>Compartir</span>' +
        '</button>' +
      '</div>';

    page0.appendChild(strip);

    var epgBtn = document.getElementById("pc-strip-epg-btn");
    if (epgBtn) {
      epgBtn.addEventListener("click", function () {
        var p = api();
        if (p && typeof p.openCategories === "function") {
          p.openCategories(epgBtn);
        }
      });
    }
    var shareBtn = document.getElementById("pc-strip-share-btn");
    if (shareBtn) {
      shareBtn.addEventListener("click", function () {
        var p = api();
        if (p && p.settingsPanel) p.settingsPanel(3);
      });
    }
  }

  function renderRecentChannelsList() {
    var recentEl = document.getElementById("pc-recent-list");
    if (!recentEl) return;
    var p = api();
    var allCh = (p && Array.isArray(p.channels)) ? p.channels : [];
    var recents = loadRecents();
    var q = String(drawerFilterQuery || "").toLowerCase().trim();
    recentEl.innerHTML = "";

    var matched = [];
    for (var i = 0; i < recents.length; i++) {
      var r = recents[i];
      if (!r || !r.key) continue;
      if (q && String(r.name || "").toLowerCase().indexOf(q) < 0) continue;
      var idx = -1;
      for (var j = 0; j < allCh.length; j++) {
        if (channelKey(allCh[j]) === r.key) { idx = j; break; }
      }
      if (idx >= 0) matched.push({ idx: idx, ch: allCh[idx] });
    }

    if (!matched.length) {
      var empty = document.createElement("div");
      empty.className = "live-list-status";
      empty.textContent = q ? "Sin canales recientes que coincidan." : "Todavía no hay canales recientes en esta sesión.";
      recentEl.appendChild(empty);
      return;
    }

    var currentIdx = (p && p.state) ? p.state.channel : -1;
    matched.forEach(function (entry) {
      var row = document.createElement("div");
      row.className = "live-row pc-recent-row" + (entry.idx === currentIdx ? " is-current" : "");

      var icon = document.createElement("div");
      icon.className = "row-icon";
      if (entry.ch.logo) {
        icon.style.backgroundImage = "url(" + entry.ch.logo + ")";
        icon.style.backgroundSize = "contain";
        icon.style.backgroundRepeat = "no-repeat";
        icon.style.backgroundPosition = "center";
      }
      var playBadge = document.createElement("div");
      playBadge.className = "row-play";
      playBadge.innerHTML = svgIcon("play_arrow");

      var meta = document.createElement("div");
      meta.className = "pc-row-meta";
      var nm = document.createElement("div");
      nm.className = "row-name";
      nm.textContent = entry.ch.name || "Canal";
      var sub = document.createElement("div");
      sub.className = "pc-row-sub";
      sub.textContent = entry.idx === currentIdx ? "Reproduciendo ahora" : (entry.ch.category || "Reciente · HD");
      meta.appendChild(nm);
      meta.appendChild(sub);

      var fav = isChannelFavorite(entry.ch);
      var star = document.createElement("button");
      star.type = "button";
      star.className = "channel-star" + (fav ? " is-favorite" : "");
      star.innerHTML = svgIcon("star");
      star.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (p && typeof p.toggleChannelFav === "function") {
          p.toggleChannelFav(entry.idx);
          renderRecentChannelsList();
          syncLivePreviewMeta();
        }
      });

      row.appendChild(icon);
      row.appendChild(playBadge);
      row.appendChild(meta);
      row.appendChild(star);

      row.addEventListener("click", function () {
        if (p && typeof p.selectChannel === "function") {
          p.selectChannel(entry.idx, true);
          renderRecentChannelsList();
          syncLivePreviewMeta();
        }
      });
      row.addEventListener("dblclick", function () {
        if (p && p.openPlayer) p.openPlayer("live");
      });

      recentEl.appendChild(row);
    });
  }

  function enhanceLiveRows(liveList) {
    if (!liveList) return;
    if (rowsObserver) rowsObserver.disconnect();
    try {
      var rows = liveList.querySelectorAll(".live-row");
      var p = api();
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        if (row.dataset.pcEnhanced !== "1") {
          row.dataset.pcEnhanced = "1";
          var playEl = row.querySelector(".row-play");
          if (playEl && !playEl.querySelector(".pc-svg-ico")) {
            playEl.innerHTML = svgIcon("play_arrow");
          }
          var nameEl = row.querySelector(".row-name");
          if (nameEl && !row.querySelector(".pc-row-meta")) {
            var meta = document.createElement("div");
            meta.className = "pc-row-meta";
            nameEl.parentNode.insertBefore(meta, nameEl);
            meta.appendChild(nameEl);
            var sub = document.createElement("div");
            sub.className = "pc-row-sub";
            meta.appendChild(sub);
          }
        }
        var subEl = row.querySelector(".pc-row-sub");
        if (subEl) {
          var ch = (p && Array.isArray(p.channels) && typeof row._channel === "number") ? p.channels[row._channel] : null;
          var nextSub = row.classList.contains("is-current")
            ? "Reproduciendo ahora"
            : ((ch && (ch.epg || ch.category)) ? (ch.epg || ch.category) : "En vivo · HD");
          setText(subEl, nextSub);
        }
      }
    } finally {
      if (rowsObserver) rowsObserver.observe(liveList, { childList: true, attributes: true, subtree: true, attributeFilter: ["class"] });
    }
  }

  function mountChannelDrawer(page0) {
    if (!page0) return;
    var liveList = page0.querySelector(".live-list");
    if (!liveList) return;

    var drawer = page0.querySelector("#pc-channel-drawer");
    if (!drawer) {
      drawer = document.createElement("aside");
      drawer.id = "pc-channel-drawer";
      drawer.className = "pc-channel-drawer";
      drawer.setAttribute("aria-label", "Lista de canales 24/7");
      drawer.innerHTML =
        '<div class="pc-drawer-tabs" role="tablist" aria-label="Filtrar lista de canales">' +
          '<button type="button" role="tab" class="pc-drawer-tab is-active" data-filter="all" aria-selected="true">Todos</button>' +
          '<button type="button" role="tab" class="pc-drawer-tab" data-filter="fav" aria-selected="false">Favoritos</button>' +
          '<button type="button" role="tab" class="pc-drawer-tab" data-filter="recent" aria-selected="false">Recientes</button>' +
        '</div>' +
        '<label class="pc-drawer-filter" for="pc-channel-filter-input">' +
          '<span class="sr-only">Filtrar canales</span>' +
          svgIcon("filter_list", "pc-drawer-filter-ico") +
          '<input id="pc-channel-filter-input" type="search" class="pc-drawer-filter-input" placeholder="Filtrar canales 24/7..." autocomplete="off" spellcheck="false">' +
        '</label>' +
        '<div id="pc-recent-list" class="pc-recent-list desktop-scroll" style="display:none"></div>';

      page0.appendChild(drawer);

      var filterInput = drawer.querySelector("#pc-channel-filter-input");
      if (filterInput) {
        filterInput.value = drawerFilterQuery;
        filterInput.addEventListener("input", function () {
          drawerFilterQuery = String(filterInput.value || "");
          if (activeDrawerTab === "recent") {
            renderRecentChannelsList();
          } else {
            var p = api();
            if (p && typeof p.setChannelFilter === "function") p.setChannelFilter(drawerFilterQuery);
          }
        });
      }

      var tabBtns = drawer.querySelectorAll(".pc-drawer-tab");
      tabBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          activeDrawerTab = btn.getAttribute("data-filter") || "all";
          for (var k = 0; k < tabBtns.length; k++) {
            var sel = tabBtns[k] === btn;
            tabBtns[k].classList.toggle("is-active", sel);
            tabBtns[k].setAttribute("aria-selected", sel ? "true" : "false");
          }
          var recentEl = drawer.querySelector("#pc-recent-list");
          var p = api();
          if (activeDrawerTab === "recent") {
            liveList.style.display = "none";
            if (recentEl) {
              recentEl.style.display = "block";
              renderRecentChannelsList();
            }
          } else {
            if (recentEl) recentEl.style.display = "none";
            liveList.style.display = "";
            if (p && typeof p.setLiveFavOnly === "function") {
              p.setLiveFavOnly(activeDrawerTab === "fav");
            }
          }
        });
      });
    }

    if (liveList.parentNode !== drawer) {
      liveList.classList.add("desktop-scroll");
      var recentNode = drawer.querySelector("#pc-recent-list");
      drawer.insertBefore(liveList, recentNode ? recentNode.nextSibling : null);
    }

    var fab = document.getElementById("desktop-catalog-fab");
    if (fab && fab.parentNode !== drawer) {
      drawer.appendChild(fab);
    }

    if (!liveList.dataset.pcBound) {
      liveList.dataset.pcBound = "1";
      /* Single click on a channel row switches channel in the embedded 16:9 preview;
         double-click enters fullscreen player. Star button clicks pass through cleanly. */
      liveList.addEventListener("click", function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest(".channel-star")) {
          setTimeout(syncLivePreviewMeta, 40);
          return;
        }
        var row = ev.target && ev.target.closest ? ev.target.closest(".live-row") : null;
        if (!row || typeof row._channel !== "number") return;
        ev.preventDefault();
        ev.stopPropagation();
        var p = api();
        if (p && typeof p.selectChannel === "function") {
          p.selectChannel(row._channel, true);
          syncLivePreviewMeta();
        }
      }, true);

      liveList.addEventListener("dblclick", function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest(".channel-star")) return;
        var row = ev.target && ev.target.closest ? ev.target.closest(".live-row") : null;
        if (!row) return;
        var p = api();
        if (p && p.openPlayer) p.openPlayer("live");
      });

      if (typeof MutationObserver !== "undefined" && !rowsObserver) {
        rowsObserver = new MutationObserver(function () {
          enhanceLiveRows(liveList);
          syncLivePreviewMeta();
        });
        rowsObserver.observe(liveList, { childList: true, attributes: true, subtree: true, attributeFilter: ["class"] });
      }
    }

    enhanceLiveRows(liveList);
  }

  function enhanceLivePage() {
    var page0 = document.querySelector("#home-pages .home-page");
    if (!page0) return;
    var liveMain = page0.querySelector(".live-main");
    if (!liveMain) return;
    if (pagesObserver) pagesObserver.disconnect();
    try {
      mountLiveStageOverlays(liveMain);
      mountInfoStrip(page0);
      mountChannelDrawer(page0);
      syncLivePreviewMeta();
      syncPreviewControlsState();
    } finally {
      var pagesEl = document.getElementById("home-pages");
      if (pagesObserver && pagesEl) pagesObserver.observe(pagesEl, { childList: true, subtree: true });
    }
    syncHomeTabMode();
  }

  /* =========================================================================
     4. FULLSCREEN PLAYER OVERLAYS (#screen-player)
     ========================================================================= */
  function initFullscreenPlayerOverlays() {
    var stage = document.getElementById("player-stage");
    var screenPlayer = document.getElementById("screen-player");
    var video = document.getElementById("player-video");
    var topOverlay = document.getElementById("player-top-overlay");
    var bottomOverlay = document.getElementById("player-bottom-overlay");
    var liveLabel = document.getElementById("player-live-label");
    var favBtn = document.getElementById("player-fav-btn");
    var progress = document.getElementById("player-progress");
    var progressFill = document.getElementById("player-progress-fill");
    var progressThumb = document.getElementById("player-progress-thumb");
    var playPauseBtn = document.getElementById("play-pause-btn");
    var playPauseIcon = document.getElementById("play-pause-icon");
    var muteBtn = document.getElementById("mute-btn");
    var muteIcon = document.getElementById("mute-icon");
    var volEl = document.getElementById("player-vol");
    var titleEl = document.getElementById("player-channel-title");
    var subEl = document.getElementById("player-channel-subtitle");
    var qualityBtn = document.getElementById("player-quality");
    var pipBtn = document.getElementById("player-pip");
    var fsBtn = document.getElementById("player-fs");

    if (!stage || !screenPlayer) return;

    function isPlayerActive() { return screenPlayer.classList.contains("is-active"); }
    function isLiveMode() {
      var p = api();
      if (p && p.state && p.state.playerMode) return p.state.playerMode === "live";
      var liveBar = document.getElementById("player-infobar");
      return !!(liveBar && liveBar.classList.contains("is-active"));
    }
    function relayVod() {
      var u = String((video && video.src) || "");
      return u.indexOf(":8795/") >= 0;
    }

    function syncLiveLabel() {
      if (!liveLabel) return;
      liveLabel.textContent = isLiveMode() ? "En vivo" : "VOD";
    }

    function toggleFav() {
      var p = api();
      if (p && typeof p.toggleChannelFav === "function") {
        p.toggleChannelFav();
        if (favBtn) favBtn.classList.toggle("is-favorite", isChannelFavorite(currentChannelObj()));
      }
    }

    function designDuration() {
      if (!video) return 0;
      if (isFinite(video.duration) && video.duration > 0) return video.duration;
      var tot = document.getElementById("vod-time-total");
      var t = tot ? String(tot.textContent || "") : "";
      var m = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
      if (m) {
        var g = m[3] != null ? (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) : (Number(m[1]) * 60 + Number(m[2]));
        if (g > 180 && g < 86400) return g;
      }
      return 0;
    }

    function syncProgress() {
      if (!progressFill || !progress) return;
      var dur = designDuration();
      var cur = video ? (video.currentTime || 0) : 0;
      var pct = isLiveMode() ? 100 : (dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0);
      progressFill.style.width = pct + "%";
      if (progressThumb) progressThumb.style.left = pct + "%";
    }

    function seekToClientX(clientX) {
      if (!progress || !video || relayVod() || isLiveMode()) return;
      var dur = designDuration();
      if (!(dur > 0)) return;
      var rect = progress.getBoundingClientRect();
      if (!rect || !(rect.width > 0)) return;
      var ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      try { video.currentTime = ratio * dur; } catch (_) {}
    }

    function syncInfo() {
      if (!titleEl) return;
      var ch = currentChannelObj();
      var name = "";
      if (isLiveMode()) {
        name = (ch && ch.name) || "";
        if (subEl) subEl.textContent = (ch && (ch.epg || ch.category)) || "Señal en directo";
        if (favBtn) {
          favBtn.style.display = "";
          favBtn.classList.toggle("is-favorite", isChannelFavorite(ch));
        }
      } else {
        var vodTitle = document.getElementById("vod-infobar-title");
        name = (vodTitle && vodTitle.textContent && vodTitle.textContent.trim()) || "";
        var p = api();
        if (!name && p && p.state && p.state.playerItem) {
          name = p.state.playerItem.title || p.state.playerItem.name || "";
        }
        if (subEl) subEl.textContent = "";
        if (favBtn) favBtn.style.display = "none";
      }
      setText(titleEl, name || "PORTUGUESA TV");
      if (playPauseIcon && video) setSlotIcon(playPauseIcon, video.paused ? "play_arrow" : "pause");
      if (muteIcon && video) setSlotIcon(muteIcon, (video.muted || video.volume === 0) ? "volume_off" : "volume_up");
      if (volEl && video && document.activeElement !== volEl) {
        volEl.value = String(video.muted ? 0 : Math.round((video.volume != null ? video.volume : 1) * 100));
      }
    }

    var hideTimer = null;
    var hover = false;
    function showOverlays() {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      if (bottomOverlay) bottomOverlay.classList.remove("is-hidden");
      if (topOverlay) topOverlay.classList.remove("is-hidden");
      screenPlayer.classList.add("design-controls");
    }
    function hideOverlays() {
      if (bottomOverlay) bottomOverlay.classList.add("is-hidden");
      if (topOverlay) topOverlay.classList.add("is-hidden");
    }
    function scheduleHide() {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(function () {
        hideTimer = null;
        if (!hover && video && !video.paused) hideOverlays();
      }, 3600);
    }

    if (playPauseBtn) playPauseBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var dpbPlay = document.getElementById("dpb-play");
      if (dpbPlay) { dpbPlay.click(); return; }
      if (video) { if (video.paused) video.play().catch(function () {}); else video.pause(); }
    });
    if (muteBtn) muteBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var dpbMute = document.getElementById("dpb-mute");
      if (dpbMute) { dpbMute.click(); return; }
      if (video) video.muted = !video.muted;
    });
    if (volEl) volEl.addEventListener("input", function (ev) {
      ev.stopPropagation();
      var val = Math.max(0, Math.min(100, Number(volEl.value) || 0));
      if (video) { video.volume = val / 100; video.muted = val === 0; }
      var dpbVol = document.getElementById("dpb-vol");
      if (dpbVol) dpbVol.value = String(val);
    });
    if (qualityBtn) qualityBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var dpbQuality = document.getElementById("dpb-quality");
      if (dpbQuality) dpbQuality.click();
    });
    if (pipBtn) pipBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (video && video.requestPictureInPicture) {
        try { var pr = video.requestPictureInPicture(); if (pr && pr.catch) pr.catch(function () {}); } catch (_) {}
      }
    });
    if (fsBtn) fsBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var fsBtnEl = document.getElementById("desktop-fullscreen");
      if (fsBtnEl) fsBtnEl.click();
    });
    if (favBtn) favBtn.addEventListener("click", function (ev) { ev.stopPropagation(); toggleFav(); });

    if (progress) {
      progress.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); seekToClientX(ev.clientX); });
      progress.addEventListener("pointermove", function (ev) { if (ev.buttons) { ev.stopPropagation(); seekToClientX(ev.clientX); } });
    }
    if (video) {
      video.addEventListener("loadedmetadata", syncProgress);
      video.addEventListener("durationchange", syncProgress);
      video.addEventListener("timeupdate", syncProgress);
      video.addEventListener("play", function () { showOverlays(); scheduleHide(); syncInfo(); syncLiveLabel(); });
      video.addEventListener("pause", function () { showOverlays(); syncInfo(); });
      video.addEventListener("volumechange", syncInfo);
    }

    stage.addEventListener("mousemove", function () { hover = true; showOverlays(); scheduleHide(); });
    stage.addEventListener("mouseleave", function () { hover = false; });

    setInterval(function () {
      if (!isPlayerActive()) {
        screenPlayer.classList.remove("design-controls");
        return;
      }
      screenPlayer.classList.add("design-controls");
      syncInfo();
      syncLiveLabel();
      syncProgress();
    }, 1000);
  }

  /* =========================================================================
     5. HOME KEYBOARD SHORTCUTS (M = Mute, F = Fullscreen, Space = Play/Pause)
     ========================================================================= */
  function bindHomeShortcuts() {
    window.addEventListener("keydown", function (ev) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey || isTextEntry(ev.target)) return;
      var home = document.getElementById("screen-home");
      if (!home || !home.classList.contains("is-active")) return;
      var p = api();
      if (!p || !p.state || p.state.tab !== 0) return;
      var catOverlay = document.getElementById("desktop-catalog-overlay");
      if (catOverlay && catOverlay.classList.contains("is-open")) return;

      var key = String(ev.key || "").toLowerCase();
      var v = getPreviewVideo();
      if (key === "m" && v) {
        ev.preventDefault();
        v.muted = !v.muted;
        syncPreviewControlsState();
      } else if (key === "f") {
        ev.preventDefault();
        if (p.openPlayer) p.openPlayer("live");
      } else if (key === " " && v) {
        ev.preventDefault();
        if (v.paused) v.play().catch(function () {});
        else v.pause();
        syncPreviewControlsState();
      }
    });
  }

  /* =========================================================================
     BOOT & OBSERVERS
     ========================================================================= */
  function init() {
    bindPlutoPreviewPlaybackGuard();
    initPlutoPlaybackToolbar();
    initHeaderBar();
    initFullscreenPlayerOverlays();
    bindHomeShortcuts();

    enhanceSidebar();
    enhanceLivePage();

    if (typeof MutationObserver !== "undefined") {
      var tabsEl = document.getElementById("home-tabs");
      if (tabsEl) {
        tabsObserver = new MutationObserver(function () { enhanceSidebar(); });
        tabsObserver.observe(tabsEl, { childList: true, attributes: true, subtree: true, attributeFilter: ["class"] });
      }
      var pagesEl = document.getElementById("home-pages");
      if (pagesEl) {
        pagesObserver = new MutationObserver(function () { enhanceLivePage(); });
        pagesObserver.observe(pagesEl, { childList: true, subtree: true });
      }
    }

    setInterval(function () {
      var home = document.getElementById("screen-home");
      if (home && home.classList.contains("is-active")) {
        syncHomeTabMode();
        syncLivePreviewMeta();
        syncPreviewControlsState();
      }
    }, 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
