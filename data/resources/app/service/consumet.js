"use strict";
/*
 * PORTUGUESA TV — Adaptación de Consumet API (prince-ao/consumet-api)
 * -------------------------------------------------------------------
 * Proveedor FlixHQ (MOVIES.FlixHQ de @consumet/extensions) portado a JS plano
 * para el servicio local (sin TypeScript, cheerio ni dependencias nuevas).
 *
 * Soporta dos backends:
 *   1) "api"    -> un consumet-api auto-hospedado (por ejemplo el incluido en
 *                  consumet-api-main/ escuchando en :3000). Se configura con
 *                  Portug_CONSUMET_API o con el archivo portug-consumet.json.
 *   2) "direct" -> scraping directo de FlixHQ replicando los selectores del
 *                  provider original de Consumet. Se usa si no hay API o si
 *                  la API configurada falla.
 *
 * Los ids devueltos a la UI llevan el prefijo "cmt_" para que el servicio sepa
 * que deben resolverse con este módulo (catalogEpisodes / resolve / detail).
 */

var https = require("https");
var http = require("http");
var urlmod = require("url");
var fs = require("fs");
var pathmod = require("path");

var upstream = null;
try { upstream = require("./upstream"); } catch (e) { upstream = null; }

var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
var DEFAULT_FLIXHQ_BASE = "https://flixhq.to";
var DEFAULT_TIMEOUT = 15000;
var CACHE_TTL = { search: 300000, home: 300000, info: 600000, watch: 60000 };
var ID_PREFIX = "cmt_";

var state = {
  flixBase: process.env.Portug_FLIXHQ_BASE || DEFAULT_FLIXHQ_BASE,
  apiUrl: process.env.Portug_CONSUMET_API || "",
  mode: "auto",              // auto | api | direct
  fallbackDirect: true,
  timeout: DEFAULT_TIMEOUT,
  cache: {}
};

function userDataDir() {
  return process.env.Portug_USERDATA_DIR || process.cwd();
}

function log(msg) {
  try { console.log("[portug-consumet] " + msg); } catch (e) {}
}

/* ------------------------------------------------------------------ *
 * Configuración
 * ------------------------------------------------------------------ */

function loadConfig() {
  try {
    var file = pathmod.join(userDataDir(), "portug-consumet.json");
    if (fs.existsSync(file)) {
      var cfg = JSON.parse(fs.readFileSync(file, "utf8"));
      if (cfg && typeof cfg === "object") {
        if (cfg.apiUrl) state.apiUrl = String(cfg.apiUrl).replace(/\/+$/, "");
        if (cfg.flixBase) state.flixBase = String(cfg.flixBase).replace(/\/+$/, "");
        if (cfg.mode && /^(auto|api|direct)$/.test(cfg.mode)) state.mode = cfg.mode;
        if (typeof cfg.fallbackDirect === "boolean") state.fallbackDirect = cfg.fallbackDirect;
        if (cfg.timeout) state.timeout = Math.max(3000, parseInt(cfg.timeout, 10) || DEFAULT_TIMEOUT);
      }
    }
  } catch (e) {
    log("no se pudo leer portug-consumet.json: " + (e && e.message || e));
  }
  return status();
}

function configure(opts) {
  opts = opts || {};
  if (opts.apiUrl !== undefined) state.apiUrl = String(opts.apiUrl || "").replace(/\/+$/, "");
  if (opts.flixBase !== undefined) state.flixBase = String(opts.flixBase || "").replace(/\/+$/, "") || DEFAULT_FLIXHQ_BASE;
  if (opts.mode !== undefined && /^(auto|api|direct)$/.test(String(opts.mode))) state.mode = String(opts.mode);
  if (opts.fallbackDirect !== undefined) state.fallbackDirect = !!opts.fallbackDirect;
  if (opts.timeout !== undefined) state.timeout = Math.max(3000, parseInt(opts.timeout, 10) || DEFAULT_TIMEOUT);
  state.cache = {};
  try {
    var dir = userDataDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(pathmod.join(dir, "portug-consumet.json"), JSON.stringify({
      apiUrl: state.apiUrl,
      flixBase: state.flixBase,
      mode: state.mode,
      fallbackDirect: state.fallbackDirect,
      timeout: state.timeout
    }, null, 2));
  } catch (e) {
    log("no se pudo guardar portug-consumet.json: " + (e && e.message || e));
  }
  return status();
}

function status() {
  return {
    available: true,
    apiUrl: state.apiUrl || "",
    flixBase: state.flixBase,
    mode: state.mode,
    fallbackDirect: state.fallbackDirect,
    usingProxy: !!(upstream && upstream.enabled()),
    cacheEntries: Object.keys(state.cache).length,
    provider: "MOVIES.FlixHQ (consumet adaptation)"
  };
}

loadConfig();

/* ------------------------------------------------------------------ *
 * Cliente HTTP (soporta el proxy del proyecto y timeouts)
 * ------------------------------------------------------------------ */

function request(targetUrl, options, cb) {
  options = options || {};
  var parsed = urlmod.parse(targetUrl);
  var isHttps = parsed.protocol === "https:";
  var mod = isHttps ? https : http;
  var redirects = typeof options.redirects === "number" ? options.redirects : 4;
  var done = false;

  function finish(err, statusCode, body, finalUrl) {
    if (done) return;
    done = true;
    cb(err, statusCode, body, finalUrl || targetUrl);
  }

  var headers = {
    "User-Agent": USER_AGENT,
    "Accept": options.json ? "application/json,text/plain,*/*" : "text/html,application/xhtml+xml,*/*",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8"
  };
  if (options.headers) {
    for (var hk in options.headers) {
      if (Object.prototype.hasOwnProperty.call(options.headers, hk)) headers[hk] = options.headers[hk];
    }
  }

  var opts = {
    method: options.method || "GET",
    host: parsed.hostname,
    port: parsed.port || (isHttps ? 443 : 80),
    path: (parsed.pathname || "/") + (parsed.search || ""),
    headers: headers,
    rejectUnauthorized: false
  };
  if (upstream && upstream.enabled() && upstream.agentFor) {
    opts.agent = upstream.agentFor(isHttps, parsed.hostname, parsed.port || (isHttps ? 443 : 80));
  }

  var req;
  try {
    req = mod.request(opts, function (res) {
      var code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        if (redirects <= 0) return finish(new Error("demasiadas redirecciones en " + targetUrl));
        var next = urlmod.resolve(targetUrl, res.headers.location);
        return request(next, options, function (e, s, b, u) { finish(e, s, b, u); });
      }
      var chunks = [];
      res.on("data", function (d) { chunks.push(d); });
      res.on("error", function (e) { finish(e); });
      res.on("end", function () {
        finish(null, code, Buffer.concat(chunks).toString("utf8"), targetUrl);
      });
    });
  } catch (e) {
    return finish(e);
  }
  req.on("error", function (e) { finish(e); });
  req.setTimeout(options.timeout || state.timeout, function () {
    try { req.destroy(); } catch (e) {}
    finish(new Error("timeout en " + targetUrl));
  });
  if (options.body) req.write(options.body);
  req.end();
}

function requestJson(targetUrl, headers, cb) {
  request(targetUrl, { json: true, headers: headers }, function (err, status, body, finalUrl) {
    if (err) return cb(err);
    if (status < 200 || status >= 300) return cb(new Error("HTTP " + status + " en " + targetUrl));
    var trimmed = String(body || "").replace(/^\s+/, "");
    if (!/^[\[{]/.test(trimmed)) {
      return cb(new Error("respuesta no JSON (posible bloqueo SNI) de " + targetUrl));
    }
    try {
      cb(null, JSON.parse(body), finalUrl);
    } catch (e) {
      cb(new Error("JSON inválido de " + targetUrl + ": " + e.message));
    }
  });
}

function headersFor() {
  return { "Referer": state.flixBase + "/", "User-Agent": USER_AGENT };
}

/* ------------------------------------------------------------------ *
 * Utilidades HTML (parser mínimo, sin cheerio)
 * ------------------------------------------------------------------ */

function parseAttrs(raw) {
  var attrs = {};
  var re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  var m;
  while ((m = re.exec(raw || ""))) {
    attrs[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
  }
  return attrs;
}

function findClosing(html, from, tag) {
  var open = new RegExp("<" + tag + "\\b", "gi");
  var close = new RegExp("</" + tag + "\\s*>", "gi");
  var depth = 1;
  var pos = from;
  var guard = 0;
  while (pos < html.length && guard++ < 20000) {
    open.lastIndex = pos;
    close.lastIndex = pos;
    var o = open.exec(html);
    var c = close.exec(html);
    if (!c) return html.length;
    if (o && o.index < c.index) {
      depth++;
      pos = open.lastIndex;
    } else {
      depth--;
      pos = close.lastIndex;
      if (depth === 0) return c.index;
    }
  }
  return html.length;
}

function findElements(html, tag, classToken) {
  var out = [];
  var re = new RegExp("<" + tag + "\\b([^>]*)>", "gi");
  var m;
  var guard = 0;
  while ((m = re.exec(html || "")) && guard++ < 20000) {
    var attrs = parseAttrs(m[1]);
    if (classToken) {
      var classes = " " + String(attrs["class"] || "").replace(/\s+/g, " ") + " ";
      if (classes.toLowerCase().indexOf(" " + classToken.toLowerCase() + " ") === -1) continue;
    }
    var inner = "";
    var end = re.lastIndex;
    if (!/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(tag)) {
      end = findClosing(html, re.lastIndex, tag);
      inner = html.slice(re.lastIndex, end);
      re.lastIndex = end;
    }
    out.push({ attrs: attrs, inner: inner, text: stripTags(inner), start: m.index, end: end });
  }
  return out;
}

function findById(html, id) {
  var escaped = String(id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var re = new RegExp("<([a-zA-Z][a-zA-Z0-9]*)\\b[^>]*\\bid=[\"']" + escaped + "[\"'][^>]*>", "i");
  var m = re.exec(html || "");
  if (!m) return "";
  var end = findClosing(html, re.lastIndex, m[1]);
  return html.slice(re.lastIndex, end);
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, function (_, n) { try { return String.fromCharCode(parseInt(n, 10)); } catch (e) { return ""; } });
}

function stripTags(html) {
  return decodeEntities(String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")).trim();
}

function attrOf(elements, name) {
  for (var i = 0; i < elements.length; i++) {
    if (elements[i].attrs[name]) return String(elements[i].attrs[name]);
  }
  return "";
}

function cleanCover(style) {
  var m = /url\(["']?([^"')]+)["']?\)/i.exec(String(style || ""));
  return m ? m[1] : "";
}

function isSeries(typeOrHref) {
  return /tv|serie|teleplay/i.test(String(typeOrHref || ""));
}

function toBase64Url(value) {
  var b = Buffer.from(String(value), "utf8").toString("base64");
  return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value) {
  var b = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  while (b.length % 4) b += "=";
  try { return Buffer.from(b, "base64").toString("utf8"); } catch (e) { return ""; }
}

function encodeId(raw) {
  return ID_PREFIX + toBase64Url(raw);
}

function decodeId(id) {
  var s = String(id || "");
  return s.indexOf(ID_PREFIX) === 0 ? fromBase64Url(s.slice(ID_PREFIX.length)) : "";
}

function isConsumetId(id) {
  return typeof id === "string" && id.indexOf(ID_PREFIX) === 0;
}

function tokenFor(episodeId, mediaId, server) {
  return encodeId(JSON.stringify({ e: episodeId, m: mediaId, s: server || "UpCloud" }));
}

function parseToken(id) {
  var raw = decodeId(id);
  try {
    var obj = JSON.parse(raw);
    if (obj && obj.m) return obj;
  } catch (e) {}
  return null;
}

function normalizedItem(raw, row) {
  if (!raw) return null;
  var series = isSeries(raw.type) || isSeries(raw.url);
  var year = String(raw.releaseDate || raw.season || "").match(/\b(19|20)\d{2}\b/);
  return {
    id: encodeId(raw.id),
    title: String(raw.title || "Sin título"),
    year: year ? year[0] : "—",
    duration: raw.duration || "",
    genres: Array.isArray(raw.genres) ? raw.genres : [],
    score: raw.rating ? String(raw.rating) : "—",
    poster: raw.image || raw.poster || "",
    landscape: raw.cover || "",
    kind: series ? "serie" : "movie",
    type: series ? "teleplay" : "movie",
    seriesType: series ? "serie" : "movie",
    row: row || "Consumet · FlixHQ",
    source: "consumet",
    url: raw.url || "",
    seasons: raw.seasons || ""
  };
}

function cacheGet(key) {
  var c = state.cache[key];
  if (!c) return null;
  var ttl = CACHE_TTL[key.split(":")[0]] || CACHE_TTL.search;
  return Date.now() - c.at < ttl ? c.val : null;
}

function cacheSet(key, value) {
  var keys = Object.keys(state.cache);
  if (keys.length > 120) delete state.cache[keys[0]];
  state.cache[key] = { at: Date.now(), val: value };
}

/* ------------------------------------------------------------------ *
 * Backend directo: scraping de FlixHQ (selectores del provider Consumet)
 * ------------------------------------------------------------------ */

function parseFilmBlocks(html, limit) {
  var blocks = findElements(html, "div", "flw-item");
  var out = [];
  for (var i = 0; i < blocks.length && out.length < (limit || 200); i++) {
    var b = blocks[i].inner;
    var anchors = findElements(b, "a");
    var href = "";
    var title = "";
    for (var j = 0; j < anchors.length; j++) {
      var a = anchors[j];
      if (!href && a.attrs.href && /^\/(?:movie|tv|watch)/.test(a.attrs.href)) href = a.attrs.href;
      if (!title && a.attrs.title) title = stripTags(a.attrs.title);
      if (!title && a.text && a.text.length > 3) title = a.text;
    }
    if (!href) continue;
    var imgs = findElements(b, "img");
    var image = "";
    for (var k = 0; k < imgs.length; k++) {
      var im = imgs[k].attrs["data-src"] || imgs[k].attrs.src || "";
      if (im) { image = im; break; }
    }
    var spans = findElements(b, "span");
    var typeText = "";
    var firstText = "";
    var duration = "";
    for (var s = 0; s < spans.length; s++) {
      var sp = spans[s];
      var txt = sp.text;
      var cls = String(sp.attrs["class"] || "");
      if (/float-right/.test(cls)) typeText = txt;
      else if (/fdi-duration/.test(cls)) duration = txt;
      else if (!firstText && txt && txt.length < 40) firstText = txt;
    }
    if (!title) title = stripTags(b).slice(0, 80);
    var release = /^\d{4}$/.test(firstText) ? firstText : (isNaN(parseInt(firstText, 10)) ? "" : firstText);
    var seasons = /SS\s*(\d+)/i.exec(firstText);
    out.push({
      id: href.replace(/^\//, "").replace(/[?#].*$/, ""),
      title: title,
      url: state.flixBase + href,
      image: image,
      releaseDate: release,
      duration: duration,
      seasons: seasons ? parseInt(seasons[1], 10) : undefined,
      type: isSeries(typeText) || /^\/tv/.test(href) ? "series" : "movie"
    });
  }
  return out;
}

function hasNextPage(html) {
  var nav = findElements(html, "nav");
  if (!nav.length) return false;
  var lis = findElements(nav[0].inner, "li");
  if (!lis.length) return false;
  var last = lis[lis.length - 1].attrs["class"] || "";
  return !/active/.test(last);
}

function directSearch(query, page, cb) {
  var q = String(query || "").trim();
  if (!q) return cb(null, { items: [], page: 1, hasNextPage: false, total: 0 });
  var sanitized = q.replace(/[\W_]+/g, "-").replace(/^-+|-+$/g, "");
  var target = state.flixBase + "/search/" + encodeURIComponent(sanitized) + "?page=" + page;
  request(target, { headers: headersFor() }, function (err, status, html) {
    if (err) return cb(err);
    if (status !== 200) return cb(new Error("FlixHQ HTTP " + status));
    var raw = parseFilmBlocks(html);
    var items = [];
    for (var i = 0; i < raw.length; i++) {
      var item = normalizedItem(raw[i], "Consumet · Búsqueda");
      if (item) items.push(item);
    }
    cb(null, { items: items, page: page, hasNextPage: hasNextPage(html), total: items.length, source: "consumet-direct" });
  });
}

function directHome(page, cb) {
  var target = state.flixBase + "/home";
  request(target, { headers: headersFor() }, function (err, status, html) {
    if (err) return cb(err);
    if (status !== 200) return cb(new Error("FlixHQ HTTP " + status));
    var sections = [];
    var tm = findById(html, "trending-movies");
    var tt = findById(html, "trending-tv");
    if (!tm) { var tmAux = findElements(html, "div", "trending-movies"); tm = tmAux.length ? tmAux[0].inner : ""; }
    if (!tt) { var ttAux = findElements(html, "div", "trending-tv"); tt = ttAux.length ? ttAux[0].inner : ""; }
    if (tm) sections.push(tm);
    if (tt) sections.push(tt);
    if (!sections.length) {
      var blockAreas = findElements(html, "section", "block_area");
      for (var i = 0; i < blockAreas.length && sections.length < 2; i++) sections.push(blockAreas[i].inner);
    }
    var raw = [];
    for (var s = 0; s < sections.length; s++) {
      raw = raw.concat(parseFilmBlocks(sections[s], 60));
    }
    var seen = {};
    var items = [];
    for (var j = 0; j < raw.length; j++) {
      var key = raw[j].id;
      if (seen[key]) continue;
      seen[key] = 1;
      var item = normalizedItem(raw[j], "Consumet · Tendencias");
      if (item) items.push(item);
    }
    var perPage = 30;
    var start = (page - 1) * perPage;
    cb(null, {
      items: items.slice(start, start + perPage),
      page: page,
      lastPage: Math.max(1, Math.ceil(items.length / perPage)),
      hasNextPage: start + perPage < items.length,
      total: items.length,
      source: "consumet-direct"
    });
  });
}

function ajaxHtml(suffix, cb) {
  request(state.flixBase + "/ajax/" + suffix, { headers: headersFor(), json: true }, function (err, status, body) {
    if (err) return cb(err);
    if (status !== 200) return cb(new Error("FlixHQ AJAX " + status + " (" + suffix + ")"));
    cb(null, String(body || ""));
  });
}

function ajaxJson(suffix, cb) {
  requestJson(state.flixBase + "/ajax/" + suffix, headersFor(), cb);
}

function directInfo(mediaId, cb) {
  var target = state.flixBase + "/" + String(mediaId || "").replace(/^\//, "");
  request(target, { headers: headersFor() }, function (err, status, html) {
    if (err) return cb(err);
    if (status !== 200) return cb(new Error("FlixHQ HTTP " + status));

    var watchBlocks = findElements(html, "div", "watch_block");
    var uid = attrOf(watchBlocks, "data-id");
    var headings = findElements(html, "h1", "heading-name");
    if (!headings.length) headings = findElements(html, "div", "heading-name");
    var title = headings.length ? stripTags(headings[0].inner) : "";
    var detail = {
      id: mediaId,
      title: title,
      url: target,
      cover: cleanCover(attrOf(findElements(html, "div", "w_b-cover"), "style")),
      image: attrOf(findElements(html, "img"), "src"),
      description: findElements(html, "div", "description").length ? findElements(html, "div", "description")[0].text : "",
      releaseDate: "",
      genres: [],
      rating: "",
      duration: "",
      type: /^tv/i.test(mediaId) ? "series" : "movie",
      episodes: [],
      recommendations: []
    };

    var posterImgs = findElements(html, "div", "m_i-d-poster");
    if (posterImgs.length) {
      var pimg = findElements(posterImgs[0].inner, "img");
      if (pimg.length) detail.image = pimg[0].attrs.src || pimg[0].attrs["data-src"] || detail.image;
    }
    var rows = findElements(html, "div", "row-line");
    for (var r = 0; r < rows.length; r++) {
      var text = rows[r].text;
      var links = findElements(rows[r].inner, "a");
      var values = [];
      for (var l = 0; l < links.length; l++) values.push(stripTags(links[l].inner));
      if (/Released/i.test(text)) detail.releaseDate = String(text).replace(/^Released:\s*/i, "").trim();
      else if (/Genre/i.test(text) && values.length) detail.genres = values;
      else if (/Duration/i.test(text)) detail.duration = String(text).replace(/^Duration:\s*/i, "").trim();
      else if (/IMDb|Rating/i.test(text)) {
        var m = /([\d.]+)\s*\/\s*10|IMDB\s*:\s*([\d.]+)/i.exec(text);
        detail.rating = m ? (m[1] || m[2]) : "";
      }
    }
    var recs = parseFilmBlocks(html, 12);
    for (var q = 0; q < recs.length; q++) {
      detail.recommendations.push(normalizedItem(recs[q], "Consumet · Recomendados"));
    }

    if (!uid) return cb(null, detail);

    if (detail.type === "series") {
      ajaxHtml("v2/tv/seasons/" + encodeURIComponent(uid), function (err2, seasonsHtml) {
        if (err2) return cb(null, detail);
        var links = findElements(seasonsHtml, "a");
        var seasonIds = [];
        for (var i = 0; i < links.length; i++) {
          if (links[i].attrs["data-id"]) seasonIds.push(links[i].attrs["data-id"]);
        }
        var seasons = [];
        var pending = seasonIds.length;
        if (!pending) return cb(null, detail);
        seasonIds.forEach(function (sid, sidx) {
          ajaxHtml("season/episodes/" + encodeURIComponent(sid), function (e3, epHtml) {
            if (!e3) {
              var eps = findElements(epHtml, "a");
              for (var k = 0; k < eps.length; k++) {
                var idAttr = String(eps[k].attrs.id || "");
                var epId = idAttr.split("-")[1];
                var epTitle = stripTags(eps[k].attrs.title || eps[k].inner);
                if (!epId) continue;
                var numMatch = /^\s*E\s*(\d+)/i.exec(epTitle);
                detail.episodes.push({
                  id: tokenFor(epId, mediaId, "UpCloud"),
                  episodeId: epId,
                  mediaId: mediaId,
                  season: sidx + 1,
                  number: numMatch ? parseInt(numMatch[1], 10) : (k + 1),
                  title: epTitle,
                  url: state.flixBase + "/ajax/v2/episode/servers/" + epId
                });
                if (seasons.indexOf(sidx + 1) === -1) seasons.push(sidx + 1);
              }
            }
            pending--;
            if (!pending) {
              detail.episodes.sort(function (a, b) { return a.season - b.season || a.number - b.number; });
              detail.seasons = seasons;
              cb(null, detail);
            }
          });
        });
      });
    } else {
      ajaxHtml("movie/episodes/" + encodeURIComponent(uid), function (err2, epsHtml) {
        if (!err2) {
          var links = findElements(epsHtml, "a");
          for (var i = 0; i < links.length; i++) {
            if (links[i].attrs["data-linkid"]) {
              detail.episodes.push({
                id: tokenFor(uid, mediaId, "UpCloud"),
                episodeId: uid,
                mediaId: mediaId,
                season: 1,
                number: 1,
                title: detail.title || "Película",
                url: state.flixBase + "/ajax/movie/episodes/" + uid
              });
              break;
            }
          }
        }
        if (!detail.episodes.length) {
          detail.episodes.push({
            id: tokenFor(uid, mediaId, "UpCloud"),
            episodeId: uid,
            mediaId: mediaId,
            season: 1,
            number: 1,
            title: detail.title || "Película",
            url: ""
          });
        }
        detail.seasons = [1];
        cb(null, detail);
      });
    }
  });
}

function directServers(episodeId, mediaId, cb) {
  var isMovie = /movie/i.test(String(mediaId));
  var suffix = isMovie
    ? "movie/episodes/" + encodeURIComponent(episodeId)
    : "v2/episode/servers/" + encodeURIComponent(episodeId);
  ajaxHtml(suffix, function (err, html) {
    if (err) return cb(err);
    var links = findElements(html, "a");
    var servers = [];
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var dataId = isMovie ? a.attrs["data-linkid"] : a.attrs["data-id"];
      if (!dataId) continue;
      var name = stripTags(a.attrs.title || a.inner).toLowerCase().replace(/server\s*/i, "").trim();
      var media = String(mediaId).replace(/\/(movie|tv)\//, isMovie ? "/watch-movie/" : "/watch-tv/");
      servers.push({
        name: name,
        id: dataId,
        url: state.flixBase + "/" + media + "." + dataId
      });
    }
    cb(null, servers);
  });
}

function parseMasterPlaylist(master, masterUrl) {
  var sources = [{ url: masterUrl, quality: "auto", isM3U8: /\.m3u8/i.test(masterUrl) }];
  var re = /#EXT-X-STREAM-INF:[^\n]*RESOLUTION=(\d+)x(\d+)[^\n]*\n([^\n]+)/g;
  var m;
  while ((m = re.exec(master || ""))) {
    var u = String(m[3]).trim();
    if (!/^https?:/i.test(u)) u = urlmod.resolve(masterUrl, u);
    sources.push({ url: u, quality: m[2] + "p", isM3U8: true });
  }
  return sources;
}

/* Decodificador pequeño para páginas MixDrop (equivalente a safeUnpack). */
function unpackEval(packed) {
  try {
    var m = /eval\s*\(\s*function\s*\(p,a,c,k,e,[rd]\)\s*\{[\s\S]*?return p\}\s*\(([\s\S]*?)\)\s*\)/.exec(packed || "");
    if (!m) return packed;
    var args = m[1].split(/,(?=(?:[^']*'[^']*')*[^']*$)/);
    if (args.length < 4) return packed;
    var str = args[0].replace(/^['"]|['"]$/g, "");
    var radix = parseInt(args[1], 10) || 36;
    var count = parseInt(args[2], 10) || 0;
    var words = args[3].replace(/^['"]|['"]$/g, "").split("|");
    var out = str.replace(/\b\w+\b/g, function (word) {
      var n = parseInt(word, radix);
      return isNaN(n) || n >= count || n < 0 ? word : (words[n] || word);
    });
    return out;
  } catch (e) {
    return packed;
  }
}

function extractEmbedSources(link, cb) {
  if (!link) return cb(new Error("sin enlace de servidor"));
  if (/\.(m3u8|mp4|mkv|webm)(\?|$)/i.test(link)) {
    return cb(null, { sources: [{ url: link, quality: "auto", isM3U8: /\.m3u8/i.test(link) }], subtitles: [], headers: { Referer: link } });
  }

  if (/vidcloud|streamsb|doood|vidplay|eatmynerds|rapidcloud|文件的|upcloud/i.test(link) || /\/e\//i.test(link)) {
    var dec = "https://dec.eatmynerds.live?url=" + encodeURIComponent(link);
    return requestJson(dec, headersFor(), function (err, data) {
      var file = data && data.sources && data.sources[0] && data.sources[0].file;
      if (err || !file) return fallbackEmbed(link, cb);
      request(file, { headers: { Referer: link, "User-Agent": USER_AGENT }, timeout: 10000 }, function (e2, st, master) {
        var sources = (!e2 && st === 200 && /#EXTM3U/.test(master || ""))
          ? parseMasterPlaylist(master, file)
          : [{ url: file, quality: "auto", isM3U8: /\.m3u8/i.test(file) }];
        var subs = (data.tracks || []).map(function (t) { return { url: t.file, lang: t.label || "Default" }; });
        cb(null, { sources: sources, subtitles: subs, headers: { Referer: link, "User-Agent": USER_AGENT } });
      });
    });
  }

  return fallbackEmbed(link, cb);
}

function fallbackEmbed(link, cb) {
  request(link, { headers: headersFor(), timeout: 10000 }, function (err, status, html) {
    if (err || !html) return cb(new Error("no se pudo extraer el video del servidor"));
    var unpacked = unpackEval(html);
    var source = "";
    var poster = "";
    var matches = String(unpacked).match(/(?:wurl|poster|file|source)\s*[:=]\s*["']([^"']+)["']/gi) || [];
    for (var i = 0; i < matches.length; i++) {
      var val = matches[i].replace(/^.*?["']/, "").replace(/["']$/, "");
      if (/wurl|file|source/i.test(matches[i]) && !source) source = val;
      if (/poster/i.test(matches[i])) poster = val;
      if (source) break;
    }
    if (!source) {
      var direct = /https?:\\?\/\\?\/[^"'\s]+\.(?:m3u8|mp4)/i.exec(unpacked);
      if (direct) source = direct[0].replace(/\\\//g, "/");
    }
    if (!source) return cb(new Error("el servidor no entregó una fuente reproducible"));
    if (/^\/\//.test(source)) source = "https:" + source;
    cb(null, {
      sources: [{ url: source, quality: "auto", isM3U8: /\.m3u8/i.test(source), poster: poster }],
      subtitles: [],
      headers: { Referer: link, "User-Agent": USER_AGENT }
    });
  });
}

function directWatch(episodeId, mediaId, server, cb) {
  server = server || "UpCloud";
  function withServers(err, servers) {
    if (err) return cb(err);
    var idx = -1;
    for (var i = 0; i < servers.length; i++) {
      if (servers[i].name === server || servers[i].name.indexOf(String(server).toLowerCase()) === 0) { idx = i; break; }
    }
    if (idx === -1) idx = 0;
    if (idx === -1) return cb(new Error("no hay servidores disponibles"));
    var last = servers[idx].url.split(".").pop();
    ajaxJson("episode/sources/" + encodeURIComponent(last), function (e2, data) {
      if (e2) return cb(e2);
      if (!data || !data.link) return cb(new Error("sin enlace de reproducción"));
      extractEmbedSources(data.link, function (e3, result) {
        if (e3) return cb(e3);
        result.source = "consumet-direct";
        cb(null, result);
      });
    });
  }

  if (/^https?:\/\//i.test(episodeId)) return extractEmbedSources(episodeId, function (e, r) {
    if (e) return cb(e);
    r.source = "consumet-direct";
    cb(null, r);
  });

  directServers(episodeId, mediaId, withServers);
}

/* ------------------------------------------------------------------ *
 * Backend API: consumet-api auto-hospedado (consumet-api-main)
 * ------------------------------------------------------------------ */

function apiSearch(query, page, cb) {
  var target = state.apiUrl + "/movies/flixhq/" + encodeURIComponent(String(query || "").trim()) + "?page=" + page;
  requestJson(target, {}, function (err, data) {
    if (err) return cb(err);
    var results = (data && (data.results || data.items)) || [];
    var items = [];
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      var item = normalizedItem({
        id: r.id,
        title: r.title,
        image: r.image || r.poster,
        releaseDate: r.releaseDate,
        duration: r.duration,
        type: r.type,
        url: r.url,
        rating: r.rating
      }, "Consumet · API");
      if (item) items.push(item);
    }
    cb(null, {
      items: items,
      page: data.currentPage || page,
      hasNextPage: !!data.hasNextPage,
      total: items.length,
      source: "consumet-api"
    });
  });
}

function apiInfo(id, cb) {
  requestJson(state.apiUrl + "/movies/flixhq/info?id=" + encodeURIComponent(id), {}, function (err, data) {
    if (err) return cb(err);
    var detail = {
      id: id,
      title: data.title || "",
      url: data.url || state.flixBase + "/" + id,
      cover: data.cover || "",
      image: data.image || "",
      description: data.description || "",
      releaseDate: data.releaseDate || "",
      genres: data.genres || [],
      rating: data.rating || "",
      duration: data.duration || "",
      type: data.type === "Movie" ? "movie" : "series",
      episodes: [],
      recommendations: []
    };
    var eps = (data.episodes || []);
    for (var i = 0; i < eps.length; i++) {
      var ep = eps[i];
      detail.episodes.push({
        id: tokenFor(ep.id, id, "UpCloud"),
        episodeId: ep.id,
        mediaId: id,
        season: ep.season || 1,
        number: ep.number || (i + 1),
        title: ep.title || ("Episodio " + (i + 1)),
        url: ep.url || ""
      });
    }
    detail.seasons = uniqueSeasons(detail.episodes);
    var recs = data.recommendations || [];
    for (var j = 0; j < recs.length; j++) detail.recommendations.push(normalizedItem(recs[j], "Consumet · API"));
    cb(null, detail);
  });
}

function apiWatch(episodeId, mediaId, server, cb) {
  var qs = "?episodeId=" + encodeURIComponent(episodeId) + "&mediaId=" + encodeURIComponent(mediaId) + (server ? "&server=" + encodeURIComponent(server) : "");
  requestJson(state.apiUrl + "/movies/flixhq/watch" + qs, {}, function (err, data) {
    if (err) return cb(err);
    if (!data || !data.sources || !data.sources.length) return cb(new Error("la API no devolvió fuentes"));
    var subs = (data.subtitles || []).map(function (s) { return { url: s.url, lang: s.lang }; });
    cb(null, { sources: data.sources, subtitles: subs, headers: data.headers || {}, source: "consumet-api" });
  });
}

function uniqueSeasons(episodes) {
  var seen = {};
  var out = [];
  for (var i = 0; i < episodes.length; i++) {
    var s = Number(episodes[i].season) || 1;
    if (!seen[s]) { seen[s] = 1; out.push(s); }
  }
  return out.sort(function (a, b) { return a - b; });
}

/* ------------------------------------------------------------------ *
 * API pública del módulo (la usa service/index.js)
 * ------------------------------------------------------------------ */

function useApi() {
  return !!state.apiUrl && (state.mode === "api" || state.mode === "auto");
}

function withFallback(primary, secondary, cb) {
  if (!useApi()) return secondary(function (e, v) { cb(e, v); });
  primary(function (err, value) {
    if (!err) return cb(null, value);
    if (!state.fallbackDirect || state.mode === "api") return cb(err);
    log("API falló (" + (err && err.message || err) + "), probando scraping directo");
    secondary(function (e2, v2) {
      if (e2 && !v2) return cb(err);
      cb(null, v2);
    });
  });
}

function browse(opts, cb) {
  var o = opts || {};
  var page = Math.max(1, parseInt(o.page, 10) || 1);
  var query = String(o.query || o.q || "").trim();
  var key = "search:" + (query || "__home__") + ":" + page;
  var cached = cacheGet(key);
  if (cached) return cb(null, cached);

  if (query) {
    withFallback(
      function (next) { apiSearch(query, page, next); },
      function (next) { directSearch(query, page, next); },
      function (err, result) {
        if (err) return cb(err);
        result.page = page;
        result.lastPage = page + (result.hasNextPage ? 1 : 0);
        cacheSet(key, result);
        cb(null, result);
      }
    );
  } else {
    directHome(page, function (err, result) {
      if (err) return cb(err);
      cacheSet(key, result);
      cb(null, result);
    });
  }
}

function search(query, page, cb) {
  browse({ query: query, page: page }, cb);
}

function info(contentId, cb) {
  var id = decodeId(contentId);
  if (!id) return cb(new Error("id de Consumet inválido"));
  var key = "info:" + id;
  var cached = cacheGet(key);
  if (cached) return cb(null, cached);
  var episodeId = "";
  var parsed = parseToken(contentId);
  if (parsed) episodeId = parsed.e;
  withFallback(
    function (next) { apiInfo(id, next); },
    function (next) { directInfo(id, next); },
    function (err, detail) {
      if (err) return cb(err);
      if (!detail.episodes || !detail.episodes.length) {
        detail.episodes = [{
          id: tokenFor(episodeId || (detail.type === "movie" ? "" : ""), id, "UpCloud"),
          episodeId: episodeId,
          mediaId: id,
          season: 1,
          number: 1,
          title: detail.title || "Película"
        }];
        detail.seasons = [1];
      }
      cacheSet(key, detail);
      cb(null, detail);
    }
  );
}

function episodes(contentId, seasonNum, cb) {
  info(contentId, function (err, detail) {
    if (err) return cb(err);
    var season = Math.max(1, parseInt(seasonNum, 10) || 1);
    var seasons = detail.seasons && detail.seasons.length ? detail.seasons : uniqueSeasons(detail.episodes || []);
    var list = (detail.episodes || []).filter(function (ep) {
      return Number(ep.season || 1) === season;
    }).map(function (ep) {
      return {
        id: ep.id || tokenFor(ep.episodeId, detail.id, "UpCloud"),
        number: ep.number || 1,
        title: ep.title || ("Episodio " + ep.number),
        duration: ep.duration || "",
        season: season,
        mediaId: detail.id,
        episodeId: ep.episodeId
      };
    });
    cb(null, { seasons: seasons.length ? seasons : [1], episodes: list, source: detail.source || "consumet", title: detail.title || "" });
  });
}

function watch(payload, cb) {
  payload = payload || {};
  var epId = payload.episodeId || "";
  var mediaId = payload.mediaId || "";
  var server = payload.server || "UpCloud";
  if (!epId || !mediaId) {
    var parsed = parseToken(payload.contentId || payload.id || "");
    if (parsed) {
      epId = parsed.e || parsed.m;
      mediaId = parsed.m;
      server = parsed.s || server;
    }
  }
  if (!mediaId) return cb(new Error("faltan episodeId o mediaId"));
  if (!epId) epId = mediaId;

  var key = "watch:" + epId + ":" + mediaId + ":" + server;
  var cached = cacheGet(key);
  if (cached) return cb(null, cached);

  withFallback(
    function (next) { apiWatch(epId, mediaId, server, next); },
    function (next) { directWatch(epId, mediaId, server, next); },
    function (err, result) {
      if (err) return cb(err);
      var sources = result.sources || [];
      if (!sources.length) return cb(new Error("sin fuentes de video"));
      var chosen = null;
      if (payload.quality && payload.quality !== "auto") {
        for (var i = 0; i < sources.length; i++) {
          if (String(sources[i].quality) === String(payload.quality)) { chosen = sources[i]; break; }
        }
      }
      if (!chosen) chosen = sources[0];
      var url = chosen.url || chosen.file || "";
      var out = {
        url: url,
        proxyPath: "",
        isHls: !!(chosen.isM3U8 || /\.m3u8/i.test(url)),
        mime: chosen.isM3U8 ? "application/x-mpegurl" : "video/mp4",
        headers: result.headers || {},
        subtitles: result.subtitles || [],
        quality: chosen.quality || "auto",
        qualities: sources.map(function (s) { return s.quality; }),
        source: result.source || "consumet"
      };
      cacheSet(key, out);
      cb(null, out);
    }
  );
}

/* Adaptador para el handler "resolve" del servicio (contentId con cmt_). */
function resolve(payload, cb) {
  var parsed = parseToken(payload && payload.contentId);
  if (!parsed) return cb(new Error("token de Consumet inválido"));
  watch({
    contentId: payload.contentId,
    episodeId: parsed.e,
    mediaId: parsed.m,
    server: parsed.s || payload.server || "UpCloud",
    quality: payload.quality
  }, cb);
}

module.exports = {
  request: request,
  requestJson: requestJson,
  configure: configure,
  status: status,
  isConsumetId: isConsumetId,
  encodeId: encodeId,
  decodeId: decodeId,
  browse: browse,
  search: search,
  info: info,
  episodes: episodes,
  watch: watch,
  resolve: resolve
};
