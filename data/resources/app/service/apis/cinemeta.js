"use strict";
/* Módulo: Cinemeta (Stremio) — metadatos keyless por IMDb ID, catálogos y episodios. */
var c = require("./common");
var BASE = "https://v3-cinemeta.strem.io";

function parse(meta) {
  if (!meta || !meta.id) return null;
  var series = String(meta.type || "") === "series";
  return c.makeItem("cinemeta", "cnm_", "Cinemeta", {
    rawId: meta.imdb_id || meta.id,
    title: meta.name || "",
    year: String(meta.releaseInfo || "").slice(0, 4),
    series: series,
    type: series ? "serie" : "movie",
    poster: meta.poster || "",
    landscape: meta.background || meta.poster || "",
    score: meta.imdbRating ? String(meta.imdbRating) : "—",
    genres: meta.genres || [],
    overview: String(meta.description || "").slice(0, 300),
    url: meta.id ? "https://www.imdb.com/title/" + (meta.imdb_id || meta.id) + "/" : ""
  });
}

function catalog(type, path, cb) {
  c.simpleGet(BASE + "/catalog/" + type + "/" + path + ".json", 12000, function (err, data) {
    if (err) return cb(err);
    var out = [], metas = (data && data.metas) || [];
    for (var i = 0; i < metas.length; i++) { var it = parse(metas[i]); if (it) out.push(it); }
    cb(null, out);
  });
}

module.exports = {
  id: "cinemeta",
  label: "Cinemeta · Stremio",
  prefix: "cnm_",
  requiresKey: false,
  probe: function (cb) {
    var t = Date.now();
    c.simpleGet(BASE + "/meta/movie/tt0372784.json", 8000, function (e) { cb(e, e ? 0 : Date.now() - t); });
  },
  search: function (q, p, cb) {
    var query = "top/search=" + encodeURIComponent(q);
    catalog("movie", query, function (e1, movies) {
      catalog("series", query, function (e2, series) {
        if (e1 && e2) return cb(e1);
        var out = (movies || []).concat(series || []);
        var qn = c.normTitle(q);
        out.sort(function (a, b) {
          function score(it) {
            var t = c.normTitle(it.title);
            return t === qn ? 3 : (t.indexOf(qn) === 0 ? 2 : (t.indexOf(qn) !== -1 ? 1 : 0));
          }
          return score(b) - score(a);
        });
        out = out.slice(0, 60);
        cb(null, { items: out, page: p, hasNextPage: false, total: out.length });
      });
    });
  },
  home: function (p, cb) {
    catalog("movie", "top", function (e1, movies) {
      catalog("series", "top", function (e2, series) {
        if (e1 && e2) return cb(e1);
        var out = (movies || []).concat(series || []).slice(0, 60);
        cb(null, { items: out, page: p, lastPage: p + 1, hasNextPage: true, total: out.length });
      });
    });
  },
  episodes: function (d, season, cb) {
    c.simpleGet(BASE + "/meta/series/" + encodeURIComponent(d.id) + ".json", 12000, function (err, data) {
      if (err) return cb(err);
      var meta = (data && data.meta) || {};
      var videos = meta.videos || [];
      var seasons = [], list = [];
      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        var s = Number(v.season || 1);
        if (seasons.indexOf(s) === -1) seasons.push(s);
        if (s !== (Number(season) || 1)) continue;
        list.push({
          id: c.encode("cnm_", { id: d.id, ep: v.id, t: d.t, type: "serie" }),
          number: Number(v.episode || i + 1),
          title: v.title || ("Episodio " + v.episode),
          duration: v.runtime ? String(v.runtime) + " min" : "",
          season: s
        });
      }
      seasons.sort(function (a, b) { return a - b; });
      cb(null, { seasons: seasons.length ? seasons : [1], episodes: list, source: "cinemeta", title: d.t || "" });
    });
  }
};
