"use strict";
/* Módulo: TMDB — requiere clave propia (plan gratuito). */
var c = require("./common");
var key = "";

function base() { return "https://api.themoviedb.org/3"; }
function withKey(path) { return base() + path + (path.indexOf("?") === -1 ? "?" : "&") + "api_key=" + encodeURIComponent(key); }

module.exports = {
  id: "tmdb",
  label: "TMDB",
  prefix: "tmdb_",
  requiresKey: true,
  setKeys: function (keys) { key = (keys && keys.tmdb) || ""; },
  hasKey: function () { return !!key; },
  probe: function (cb) {
    if (!key) return cb(new Error("sin clave TMDB"));
    var t = Date.now();
    c.simpleGet(withKey("/search/multi?query=batman&page=1"), 8000, function (e) { cb(e, e ? 0 : Date.now() - t); });
  },
  search: function (q, p, cb) {
    if (!key) return cb(new Error("falta la clave TMDB"));
    c.simpleGet(withKey("/search/multi?query=" + encodeURIComponent(q) + "&page=" + p), 12000, function (err, data) {
      if (err) return cb(err);
      var rows = (data && data.results) || [], out = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r.poster_path && !r.backdrop_path) continue;
        var series = r.media_type === "tv" || !!r.name;
        out.push(c.makeItem("tmdb", "tmdb_", "TMDB", {
          rawId: r.id, title: r.title || r.name || "",
          year: (r.release_date || r.first_air_date || "").slice(0, 4),
          series: series, type: series ? "serie" : "movie",
          poster: r.poster_path ? "https://image.tmdb.org/t/p/w500" + r.poster_path : "",
          landscape: r.backdrop_path ? "https://image.tmdb.org/t/p/w780" + r.backdrop_path : "",
          score: r.vote_average ? String(r.vote_average.toFixed(1)) : "—",
          overview: r.overview || ""
        }));
      }
      cb(null, { items: out, page: p, hasNextPage: !!data.total_pages && p < data.total_pages, total: out.length });
    });
  }
};
