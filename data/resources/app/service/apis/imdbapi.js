"use strict";
/* Módulo: imdbapi.dev — API IMDb sin clave (búsqueda, ficha y episodios). */
var c = require("./common");
var BASE = "https://api.imdbapi.dev";

function pick(objs, key) {
  for (var i = 0; i < objs.length; i++) if (objs[i] && objs[i][key] !== undefined) return objs[i][key];
  return undefined;
}

function parse(t) {
  if (!t) return null;
  var id = t.id || t.titleId || t.imdb_id;
  var title = (t.titleText && t.titleText.text) || t.title || t.primaryTitle || (t.originalTitleText && t.originalTitleText.text);
  if (!id || !title) return null;
  var type = String(t.titleType || t.type || "").toLowerCase();
  var series = /tv|series|episode/.test(type);
  var image = (t.primaryImage && t.primaryImage.url) || t.primaryImageUrl || "";
  return c.makeItem("imdbapi", "imdbapi_", "IMDb API", {
    rawId: id, title: title,
    year: t.releaseYear || t.startYear || t.year || "",
    series: series, type: series ? "serie" : "movie",
    poster: image,
    score: (t.ratings && (t.ratings.aggregateRating || t.ratings.rating)) || t.rating || "—",
    overview: t.plot || ""
  });
}

function tryPaths(paths, cb, idx) {
  idx = idx || 0;
  if (idx >= paths.length) return cb(new Error("ningún endpoint de imdbapi.dev respondió"));
  c.simpleGet(BASE + paths[idx], 9000, function (err, data) {
    if (!err && data) {
      var arr = data.titles || data.results || (Array.isArray(data) ? data : null);
      if (arr) return cb(null, arr);
      err = new Error("respuesta sin 'titles'");
    }
    tryPaths(paths, cb, idx + 1);
  });
}

module.exports = {
  id: "imdbapi",
  label: "IMDb API (imdbapi.dev)",
  prefix: "imdbapi_",
  requiresKey: false,
  probe: function (cb) {
    var t = Date.now();
    tryPaths(["/titles?query=batman&limit=1", "/search/titles?query=batman&limit=1"], function (e) {
      cb(e, e ? 0 : Date.now() - t);
    });
  },
  search: function (q, p, cb) {
    tryPaths([
      "/titles?query=" + encodeURIComponent(q) + "&limit=25",
      "/search/titles?query=" + encodeURIComponent(q) + "&limit=25",
      "/titles?title=" + encodeURIComponent(q) + "&pageSize=25"
    ], function (err, arr) {
      if (err) return cb(err);
      var out = [];
      for (var i = 0; i < arr.length; i++) { var it = parse(arr[i]); if (it) out.push(it); }
      cb(null, { items: out, page: p, hasNextPage: false, total: out.length });
    });
  },
  home: function (p, cb) {
    tryPaths([
      "/titles?sortBy=SORT_BY_POPULARITY&pageSize=30",
      "/titles?types=MOVIE&sortBy=SORT_BY_POPULARITY&pageSize=30"
    ], function (err, arr) {
      if (err) return cb(err);
      var out = [];
      for (var i = 0; i < arr.length; i++) { var it = parse(arr[i]); if (it) out.push(it); }
      cb(null, { items: out, page: p, lastPage: p + 1, hasNextPage: true, total: out.length });
    });
  },
  episodes: function (d, season, cb) {
    c.simpleGet(BASE + "/titles/" + encodeURIComponent(d.id) + "/episodes?season=" + (Number(season) || 1) + "&pageSize=50", 12000, function (err, data) {
      if (err) return cb(err);
      var arr = data && (data.episodes || data.response && data.response.episodes || data.results) || [];
      var list = [];
      for (var i = 0; i < arr.length; i++) {
        var ep = arr[i];
        var s = Number(pick([ep], "seasonNumber") || pick([ep], "season") || 1);
        if (s !== (Number(season) || 1)) continue;
        list.push({
          id: c.encode("imdbapi_", { id: d.id, ep: ep.id, t: d.t, type: "serie" }),
          number: Number(pick([ep], "episodeNumber") || pick([ep], "number") || i + 1),
          title: ep.title || ("Episodio " + (i + 1)),
          season: s
        });
      }
      cb(null, { seasons: [Number(season) || 1], episodes: list, source: "imdbapi", title: d.t || "" });
    });
  }
};
