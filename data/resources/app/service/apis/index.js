"use strict";
/* Registro de módulos de APIs. Cada API vive en su propio archivo. */

var IDS = [
  "consumet", "tvmaze", "imdb", "imdbapi", "archive",
  "anilist", "cinemeta", "tmdb", "omdb"
];

var modules = {};
var loadErrors = {};

IDS.forEach(function (id) {
  try {
    var mod = require("./" + id);
    if (mod && mod.id) modules[id] = mod;
  } catch (e) {
    loadErrors[id] = e && e.message || String(e);
    try { console.error("[portug-apis] no se pudo cargar '" + id + "': " + loadErrors[id]); } catch (_) {}
  }
});

function list() {
  return IDS.map(function (id) {
    var m = modules[id];
    return m ? {
      id: id, label: m.label, prefix: m.prefix,
      requiresKey: !!m.requiresKey, playable: !!m.playable,
      available: true
    } : { id: id, label: id, prefix: "", requiresKey: false, available: false, error: loadErrors[id] };
  });
}

function ids() { return Object.keys(modules); }

function prefixMap() {
  var map = {};
  ids().forEach(function (id) { if (modules[id].prefix) map[id] = modules[id].prefix; });
  return map;
}

function get(id) { return modules[id] || null; }

function setKeys(keys) {
  ids().forEach(function (id) { if (typeof modules[id].setKeys === "function") modules[id].setKeys(keys); });
}

module.exports = {
  modules: modules,
  ids: ids,
  list: list,
  get: get,
  prefixMap: prefixMap,
  setKeys: setKeys,
  loadErrors: loadErrors
};
