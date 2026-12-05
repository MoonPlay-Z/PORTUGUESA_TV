"use strict";
/* Módulo: Archive.org — películas de dominio público con MP4 reproducible. */
var c = require("./common");

function query(q, p) {
  return "https://archive.org/advancedsearch.php?q=" +
    encodeURIComponent(q ? "mediatype:movies AND (" + q + ")" : "mediatype:movies AND licenseurl:*publicdomain*") +
    "&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&rows=40&page=" + p +
    "&sort%5B%5D=downloads+desc&output=json";
}

function parse(doc) {
  if (!doc || !doc.identifier) return null;
  return c.makeItem("archive", "arc_", "Archive.org", {
    rawId: doc.identifier, title: doc.title || doc.identifier, year: doc.year || "",
    series: false, type: "movie", playable: true,
    url: "https://archive.org/details/" + doc.identifier
  });
}

module.exports = {
  id: "archive",
  label: "Archive.org",
  prefix: "arc_",
  requiresKey: false,
  playable: true,
  probe: function (cb) {
    var t = Date.now();
    c.simpleGet(query("", 1).replace("rows=40", "rows=1"), 8000, function (e) { cb(e, e ? 0 : Date.now() - t); });
  },
  search: function (q, p, cb) {
    c.simpleGet(query(q ? "title:(" + q + ")" : "", p), 12000, function (err, data) {
      if (err) return cb(err);
      var docs = (data && data.response && data.response.docs) || [], out = [];
      for (var i = 0; i < docs.length; i++) { var it = parse(docs[i]); if (it) out.push(it); }
      cb(null, { items: out, page: p, hasNextPage: docs.length >= 40, total: out.length });
    });
  },
  home: function (p, cb) { module.exports.search("", p, cb); },
  resolve: function (d, cb) {
    c.simpleGet("https://archive.org/metadata/" + encodeURIComponent(d.id), 12000, function (err, data) {
      if (err) return cb(err);
      var files = (data && data.files) || [];
      var cands = files.filter(function (f) { return /\.mp4$/i.test(f.name || "") && !/\.mp4\.torrent/i.test(f.name || ""); });
      cands.sort(function (a, b) {
        var pa = /512kb/i.test(a.name) ? 0 : 1, pb = /512kb/i.test(b.name) ? 0 : 1;
        return pa - pb || (parseInt(a.size, 10) || 0) - (parseInt(b.size, 10) || 0);
      });
      if (!cands.length) return cb(new Error("este ítem de Archive.org no tiene MP4"));
      var url = "https://archive.org/download/" + encodeURIComponent(d.id) + "/" + encodeURIComponent(cands[0].name);
      cb(null, { url: url, isHls: false, mime: "video/mp4", headers: {}, subtitles: [], source: "archive.org" });
    });
  }
};
