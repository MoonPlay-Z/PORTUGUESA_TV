"use strict";
/*
 * PORTUGUESA TV — Orquestador del catálogo auto-adaptable.
 * Cada API está en su propio módulo bajo service/apis/*.js; este archivo solo
 * coordina la salud (health), el backoff, el failover y la resolución cruzada de streams.
 */

var fs = require("fs");
var path = require("path");
var registry = require("./apis");
var common = require("./apis/common");
var consumet = require("./consumet");

var DEFAULTS = {
  mode: "auto",                 // auto = primera fuente sana | all = merge de todas
  timeout: 12000,
  tmdbKey: "",
  omdbKey: "",
  enabled: {
    consumet: true, tvmaze: true, imdb: true, imdbapi: true,
    archive: true, anilist: true, cinemeta: true,
    tmdb: false, omdb: false
  }
};
var state = JSON.parse(JSON.stringify(DEFAULTS));
var health = {};
var lastVerify = null;

function userDataDir() { return process.env.Portug_USERDATA_DIR || process.cwd(); }
function configFile() { return path.join(userDataDir(), "portug-catalog-apis.json"); }
function log(msg) { try { console.log("[portug-catalog-apis] " + msg); } catch (e) {} }

function loadConfig() {
  try {
    if (fs.existsSync(configFile())) {
      var cfg = JSON.parse(fs.readFileSync(configFile(), "utf8"));
      if (cfg && typeof cfg === "object") {
        if (cfg.mode && /^(auto|all)$/.test(cfg.mode)) state.mode = cfg.mode;
        if (cfg.timeout) state.timeout = Math.max(3000, parseInt(cfg.timeout, 10) || 12000);
        if (typeof cfg.tmdbKey === "string") state.tmdbKey = cfg.tmdbKey;
        if (typeof cfg.omdbKey === "string") state.omdbKey = cfg.omdbKey;
        if (cfg.enabled) {
          for (var k in state.enabled) {
            if (Object.prototype.hasOwnProperty.call(cfg.enabled, k)) state.enabled[k] = !!cfg.enabled[k];
          }
        }
      }
    }
  } catch (e) { log("config: " + (e && e.message || e)); }
  applyKeys();
}
function saveConfig() {
  try {
    var dir = userDataDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(configFile(), JSON.stringify(state, null, 2));
  } catch (e) { log("no se pudo guardar config: " + (e && e.message || e)); }
}
function applyKeys() {
  registry.setKeys({ tmdb: state.tmdbKey, omdb: state.omdbKey });
}
loadConfig();

/* ---------------------------- salud / backoff ---------------------------- */

function usable(id) {
  var m = registry.get(id);
  if (!m) return false;
  if (!state.enabled[id]) return false;
  if (m.requiresKey && typeof m.hasKey === "function" && !m.hasKey()) return false;
  var h = health[id];
  return !h || !h.until || Date.now() > h.until;
}
function markOk(id, ms) { health[id] = { fails: 0, ok: true, ms: ms || 0, lastOk: Date.now(), until: 0 }; }
function markFail(id, err) {
  var h = health[id] || { fails: 0 };
  h.fails = (h.fails || 0) + 1;
  h.ok = false;
  h.lastError = String(err && err.message || err || "error").slice(0, 160);
  h.until = Date.now() + Math.min(900000, 20000 * Math.pow(2, Math.min(h.fails - 1, 5)));
  health[id] = h;
  log((registry.get(id).label || id) + " marcada como fallida (#" + h.fails + "): " + h.lastError);
}
function order() {
  return registry.ids().filter(usable).sort(function (a, b) {
    var ha = health[a], hb = health[b];
    var fa = ha && !ha.ok ? 1 : 0, fb = hb && !hb.ok ? 1 : 0;
    if (fa !== fb) return fa - fb;
    return (ha && ha.ms || 0) - (hb && hb.ms || 0);
  });
}

/* --------------------------------- ids ---------------------------------- */

function decode(id) { return common.decodeWith(registry.prefixMap(), id); }
function isKnownId(id) { return !!decode(id); }

/* ----------------------- ejecución auto-adaptable ------------------------ */

function run(method, args, cb, onlySource) {
  var ids = onlySource && registry.get(onlySource) ? [onlySource] : order();
  var merged = [], errors = [];

  function finish(res, id) {
    if (res) res.apiSource = res.apiSource || id || order()[0] || "";
    cb(null, res);
  }
  function next() {
    if (!ids.length) {
      if (state.mode === "all" && !onlySource && merged.length) {
        return finish({ items: merged, page: args[1] || 1, lastPage: args[1] || 1, hasNextPage: false, total: merged.length, merged: true }, "multi");
      }
      var err = new Error("ninguna API de películas/series respondió" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
      err.sources = errors;
      return cb(err);
    }
    var id = ids.shift();
    var mod = registry.get(id);
    if (!mod || typeof mod[method] !== "function") return next();

    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      markFail(id, new Error("timeout"));
      next();
    }, state.timeout + 6000);

    mod[method].apply(mod, args.concat([function (err, res) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      if (err) { markFail(id, err); errors.push(mod.label + ": " + (err.message || err)); return next(); }
      markOk(id, res && res.ms || 0);
      var items = (res && res.items) || [];
      if (!onlySource && state.mode === "all") { merged = merged.concat(items); return next(); }
      if (!items.length) { errors.push(mod.label + ": sin resultados"); return next(); }
      res.source = "autoapis";
      res.apiSource = id;
      for (var i = 0; i < items.length; i++) items[i].apiSource = id;
      finish(res, id);
    }]));
  }
  next();
}

function search(query, page, cb, source) {
  var q = String(query || "").trim();
  if (!q) return home(page, cb, source);
  run("search", [q, Math.max(1, parseInt(page, 10) || 1)], cb, source);
}
function home(page, cb, source) {
  run("home", [Math.max(1, parseInt(page, 10) || 1)], cb, source);
}

/* Reproducción cruzada: un título de metadatos se busca en las fuentes
   que pueden entregar video (Consumet primero, Archive.org después). */
function crossPlay(title, cb) {
  var chain = [];
  function addConsumet() {
    if (!usable("consumet")) return;
    chain.push({ id: "consumet", run: function (next) {
      consumet.search(title, 1, function (err, res) {
        if (err || !res || !(res.items || []).length) return next(err || new Error("sin coincidencias"));
        var best = common.bestMatch(title, res.items);
        consumet.info(best.id, function (e2, info) {
          if (e2) return next(e2);
          var eps = (info && info.episodes) || [];
          if (!eps.length) return next(new Error("sin episodios"));
          consumet.resolve({ contentId: eps[0].id }, function (e3, out) {
            if (e3) return next(e3);
            markOk("consumet", 0);
            out.title = out.title || title;
            out.matchedFrom = best.title;
            cb(null, out);
          });
        });
      });
    } });
  }
  function addArchive() {
    if (!usable("archive")) return;
    var mod = registry.get("archive");
    chain.push({ id: "archive", run: function (next) {
      mod.search(title, 1, function (err, res) {
        if (err || !res || !(res.items || []).length) return next(err || new Error("sin coincidencias"));
        var best = common.bestMatch(title, res.items);
        var d = decode(best.id);
        mod.resolve(d && d.data || {}, function (e2, out) {
          if (e2) return next(e2);
          markOk("archive", 0);
          out.title = best.title || title;
          out.matchedFrom = best.title;
          cb(null, out);
        });
      });
    } });
  }
  addConsumet(); addArchive();

  function step() {
    if (!chain.length) return cb(new Error("ninguna fuente reproducible encontró '" + title + "'"));
    var entry = chain.shift();
    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      markFail(entry.id, new Error("timeout en búsqueda cruzada"));
      step();
    }, state.timeout + 4000);
    entry.run(function (err) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      if (err) markFail(entry.id, err);
      step();
    });
  }
  step();
}

function resolve(id, cb) {
  var d = decode(id);
  if (!d) return cb(new Error("id de catálogo desconocido"));
  if (d.source === "consumet") return consumet.resolve({ contentId: id }, cb);
  var mod = registry.get(d.source);
  if (mod && typeof mod.resolve === "function") return mod.resolve(d.data, cb);
  crossPlay(d.data.t, cb);
}

function episodes(id, season, cb) {
  var d = decode(id);
  if (!d) return cb(new Error("id de catálogo desconocido"));
  var mod = registry.get(d.source);
  if (mod && typeof mod.episodes === "function") return mod.episodes(d.data, season, cb);
  cb(null, common.emptyEpisodes(d.source, d.data));
}

function verify(cb) {
  var ids = registry.ids();
  var result = {};
  var pending = ids.length;
  if (!pending) return cb(null, { at: Date.now(), sources: result });
  ids.forEach(function (id) {
    var mod = registry.get(id);
    if (!usable(id)) {
      result[id] = {
        ok: false, skipped: true,
        reason: !state.enabled[id] ? "desactivada" : (mod.requiresKey ? "sin clave API" : "no disponible"),
        label: mod.label, health: health[id] || null
      };
      if (!--pending) { lastVerify = { at: Date.now(), sources: result }; cb(null, lastVerify); }
      return;
    }
    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      markFail(id, new Error("timeout en verificación"));
      result[id] = { ok: false, label: mod.label, error: "timeout", health: health[id] || null };
      if (!--pending) { lastVerify = { at: Date.now(), sources: result }; cb(null, lastVerify); }
    }, 12000);
    mod.probe(function (err, ms) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      if (err) markFail(id, err); else markOk(id, ms);
      result[id] = {
        ok: !err, label: mod.label, ms: ms || 0,
        error: err ? String(err.message || err) : "", health: health[id] || null
      };
      if (!--pending) { lastVerify = { at: Date.now(), sources: result }; cb(null, lastVerify); }
    });
  });
}

function configure(opts) {
  opts = opts || {};
  if (opts.mode && /^(auto|all)$/.test(String(opts.mode))) state.mode = String(opts.mode);
  if (opts.timeout !== undefined) state.timeout = Math.max(3000, parseInt(opts.timeout, 10) || 12000);
  if (opts.tmdbKey !== undefined) state.tmdbKey = String(opts.tmdbKey || "").trim();
  if (opts.omdbKey !== undefined) state.omdbKey = String(opts.omdbKey || "").trim();
  if (opts.enabled && typeof opts.enabled === "object") {
    for (var k in state.enabled) {
      if (Object.prototype.hasOwnProperty.call(opts.enabled, k)) state.enabled[k] = !!opts.enabled[k];
    }
  }
  applyKeys();
  health = {};
  saveConfig();
  return status();
}

function status() {
  return {
    available: true,
    mode: state.mode,
    timeout: state.timeout,
    activeSources: order(),
    catalogSources: registry.list().map(function (s) {
      var h = health[s.id];
      return {
        id: s.id, label: s.label, prefix: s.prefix,
        enabled: !!state.enabled[s.id], usable: usable(s.id),
        requiresKey: !!s.requiresKey, playable: !!s.playable,
        health: h || null
      };
    }),
    keys: { tmdb: !!state.tmdbKey, omdb: !!state.omdbKey },
    lastVerify: lastVerify,
    provider: "multi-api auto-adaptive (modular)"
  };
}

module.exports = {
  configure: configure, status: status, verify: verify,
  search: search, home: home, episodes: episodes, resolve: resolve,
  isKnownId: isKnownId, decode: decode,
  registry: registry
};
