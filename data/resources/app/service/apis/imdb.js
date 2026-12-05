"use strict";
/* Módulo: IMDb Suggest — búsqueda keyless con pósters. */
var c = require("./common");

module.exports = {
  id: "imdb",
  label: "IMDb Suggest",
  prefix: "imdb_",
  requiresKey: false,
  probe: function (cb) {
    var t = Date.now();
    c.simpleGet("https://v3.sg.media-imdb.com/suggestion/x/spider-man.json", 8000, function (e) {
      cb(e, e ? 0 : Date.now() - t);
    });
  },
  search: function (q, p, cb) {
    c.simpleGet("https://v3.sg.media-imdb.com/suggestion/x/" + encodeURIComponent(q) + ".json", 12000, function (err, data) {
      if (err) return cb(err);
      var rows = (data && data.d) || [], out = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r.id || !r.l) continue;
        var series = /tv|series|episode/i.test(String(r.q || ""));
        var it = c.makeItem("imdb", "imdb_", "IMDb", {
          rawId: r.id, title: r.l, year: r.y || "", series: series,
          type: series ? "serie" : "movie", poster: (r.i && r.i.imageUrl) || ""
        });
        if (it) out.push(it);
      }
      cb(null, { items: out, page: p, hasNextPage: false, total: out.length });
    });
  }
};
