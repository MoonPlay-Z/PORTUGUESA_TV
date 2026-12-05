"use strict";
/* Módulo: OMDb — requiere clave propia (plan gratuito). */
var c = require("./common");
var key = "";

function withKey(path) { return "https://www.omdbapi.com/?apikey=" + encodeURIComponent(key) + path; }

module.exports = {
  id: "omdb",
  label: "OMDb",
  prefix: "omdb_",
  requiresKey: true,
  setKeys: function (keys) { key = (keys && keys.omdb) || ""; },
  hasKey: function () { return !!key; },
  probe: function (cb) {
    if (!key) return cb(new Error("sin clave OMDb"));
    var t = Date.now();
    c.simpleGet(withKey("&s=batman&page=1"), 8000, function (e) { cb(e, e ? 0 : Date.now() - t); });
  },
  search: function (q, p, cb) {
    if (!key) return cb(new Error("falta la clave OMDb"));
    c.simpleGet(withKey("&s=" + encodeURIComponent(q) + "&page=" + p), 12000, function (err, data) {
      if (err) return cb(err);
      if (data && data.Response === "False") return cb(new Error(data.Error || "OMDb"));
      var rows = (data && data.Search) || [], out = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var series = /series/i.test(r.Type || "");
        out.push(c.makeItem("omdb", "omdb_", "OMDb", {
          rawId: r.imdbID, title: r.Title, year: r.Year, series: series,
          type: series ? "serie" : "movie",
          poster: r.Poster && r.Poster !== "N/A" ? r.Poster : ""
        }));
      }
      cb(null, { items: out, page: p, hasNextPage: rows.length >= 10, total: out.length });
    });
  }
};
