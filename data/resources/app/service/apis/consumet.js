"use strict";
/* Módulo: Consumet / FlixHQ (delega en service/consumet.js). */
var consumet = require("../consumet");

module.exports = {
  id: "consumet",
  label: "Consumet · FlixHQ",
  prefix: "cmt_",
  requiresKey: false,
  playable: true,
  probe: function (cb) {
    var t = Date.now();
    consumet.request(consumet.status().flixBase + "/", { timeout: 8000 }, function (err, st) {
      cb(err || (st >= 500 ? new Error("HTTP " + st) : null), err ? 0 : Date.now() - t);
    });
  },
  search: function (q, p, cb) { consumet.search(q, p, cb); },
  home: function (p, cb) { consumet.browse({ page: p }, cb); },
  episodes: function (d, season, cb) { consumet.episodes(d.id, season, cb); },
  resolve: function (d, cb) { consumet.resolve({ contentId: d.id }, cb); }
};
