"use strict";
/* Módulo: TVMaze — series, temporadas, episodios e imágenes (sin clave). */
var c = require("./common");

function parseShow(show) {
  return c.makeItem("tvmaze", "tvz_", "TVMaze", {
    rawId: show.id, title: show.name, year: show.premiered || "",
    genres: show.genres || [],
    score: show.rating && show.rating.average ? String(show.rating.average) : "—",
    poster: (show.image && (show.image.original || show.image.medium)) || "",
    landscape: (show.image && show.image.original) || "",
    series: true, type: "serie", url: show.url || "",
    overview: String(show.summary || "").replace(/<[^>]+>/g, "").slice(0, 300)
  });
}

module.exports = {
  id: "tvmaze",
  label: "TVMaze",
  prefix: "tvz_",
  requiresKey: false,
  probe: function (cb) {
    var t = Date.now();
    c.simpleGet("https://api.tvmaze.com/schedule/web?date=2026-12-05&country=US", 8000, function (e) {
      cb(e, e ? 0 : Date.now() - t);
    });
  },
  search: function (q, p, cb) {
    c.simpleGet("https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(q), 12000, function (err, data) {
      if (err) return cb(err);
      var out = [];
      for (var i = 0; i < (data || []).length; i++) { var it = parseShow(data[i].show); if (it) out.push(it); }
      cb(null, { items: out, page: p, hasNextPage: false, total: out.length });
    });
  },
  home: function (p, cb) {
    c.simpleGet("https://api.tvmaze.com/shows?page=" + Math.max(1, parseInt(p, 10) || 1), 12000, function (err, data) {
      if (err) return cb(err);
      var out = [];
      for (var i = 0; i < (data || []).length; i++) { var it = parseShow(data[i]); if (it) out.push(it); }
      cb(null, { items: out, page: p, lastPage: p + 1, hasNextPage: true, total: out.length });
    });
  },
  episodes: function (d, season, cb) {
    c.simpleGet("https://api.tvmaze.com/shows/" + encodeURIComponent(d.id) + "/episodes", 12000, function (err, data) {
      if (err) return cb(err);
      var seasons = [], list = [];
      for (var i = 0; i < (data || []).length; i++) {
        var ep = data[i];
        var s = Number(ep.season) || 1;
        if (seasons.indexOf(s) === -1) seasons.push(s);
        if (s !== (Number(season) || 1)) continue;
        list.push({
          id: c.encode("tvz_", { id: d.id, ep: ep.id, t: d.t, type: "serie" }),
          number: ep.number || i + 1,
          title: ep.name || ("Episodio " + ep.number),
          duration: ep.runtime ? ep.runtime + " min" : "",
          season: s
        });
      }
      seasons.sort(function (a, b) { return a - b; });
      cb(null, { seasons: seasons.length ? seasons : [1], episodes: list, source: "tvmaze", title: d.t || "" });
    });
  }
};
