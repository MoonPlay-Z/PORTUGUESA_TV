"use strict";
/* Helpers compartidos por los módulos de APIs (service/apis/*). */

var consumet = require("../consumet");

var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

function simpleGet(url, timeout, cb) {
  consumet.request(url, {
    json: true,
    timeout: timeout || 12000,
    headers: { "User-Agent": UA, "Accept": "application/json,text/plain,*/*" }
  }, function (err, status, body) {
    if (err) return cb(err);
    if (status < 200 || status >= 300) return cb(new Error("HTTP " + status + " en " + url));
    try { cb(null, JSON.parse(body)); } catch (e) { cb(new Error("JSON inválido: " + e.message)); }
  });
}

function postJson(url, body, timeout, cb) {
  consumet.request(url, {
    method: "POST",
    json: true,
    timeout: timeout || 12000,
    headers: { "User-Agent": UA, "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(body || {})
  }, function (err, status, text) {
    if (err) return cb(err);
    if (status < 200 || status >= 300) return cb(new Error("HTTP " + status + " en " + url));
    try {
      var j = JSON.parse(text);
      if (j.errors && j.errors.length) return cb(new Error(j.errors[0].message || "error GraphQL"));
      cb(null, j.data !== undefined ? j.data : j);
    } catch (e) { cb(new Error("JSON inválido: " + e.message)); }
  });
}

function normTitle(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function bestMatch(title, items) {
  var want = normTitle(title);
  var best = null, bestScore = -1;
  for (var i = 0; i < items.length; i++) {
    var have = normTitle(items[i].title);
    var score = have === want ? 100 :
      (have.indexOf(want) === 0 || want.indexOf(have) === 0 ? 60 :
        (have.indexOf(want) !== -1 || want.indexOf(have) !== -1 ? 40 : 0));
    if (score > bestScore) { best = items[i]; bestScore = score; }
  }
  return bestScore > 0 ? best : (items[0] || null);
}

function encode(prefix, payload) {
  return prefix + Buffer.from(JSON.stringify(payload || {})).toString("base64url");
}

function decodeWith(map, id) {
  var s = String(id || "");
  for (var k in map) {
    var prefix = map[k];
    if (s.indexOf(prefix) === 0) {
      try { return { source: k, data: JSON.parse(Buffer.from(s.slice(prefix.length), "base64url").toString("utf8")) }; }
      catch (e) { return { source: k, data: {} }; }
    }
  }
  return null;
}

function makeItem(source, prefix, label, raw) {
  if (!raw) return null;
  var series = !!raw.series;
  var year = String(raw.year || "").match(/\b(18|19|20)\d{2}\b/);
  return {
    id: raw.id || encode(prefix, { id: raw.rawId, t: raw.title, type: raw.type, url: raw.url || "" }),
    title: String(raw.title || "Sin título"),
    year: year ? year[0] : "—",
    duration: raw.duration || "",
    genres: raw.genres || [],
    score: raw.score || "—",
    poster: raw.poster || "",
    landscape: raw.landscape || "",
    kind: series ? "serie" : "movie",
    type: series ? "teleplay" : "movie",
    seriesType: raw.type || (series ? "serie" : "movie"),
    row: "Auto APIs · " + label,
    source: "autoapis",
    apiSource: source,
    playable: !!raw.playable,
    url: raw.url || "",
    overview: raw.overview || ""
  };
}

function emptyEpisodes(source, d) {
  return { seasons: [1], episodes: [], source: source, metadataOnly: true, title: (d && d.t) || "" };
}

module.exports = {
  UA: UA,
  request: consumet.request,
  requestJson: consumet.requestJson,
  simpleGet: simpleGet,
  postJson: postJson,
  normTitle: normTitle,
  bestMatch: bestMatch,
  encode: encode,
  decodeWith: decodeWith,
  makeItem: makeItem,
  emptyEpisodes: emptyEpisodes
};
