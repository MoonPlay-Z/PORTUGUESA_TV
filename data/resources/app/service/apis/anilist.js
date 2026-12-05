"use strict";
/* Módulo: AniList — anime y tendencias (GraphQL POST, sin clave). */
var c = require("./common");

var SEARCH_Q = "query($s:String,$p:Int){Page(page:$p,perPage:25){media(search:$s,type:ANIME){id title{romaji english native} seasonYear coverImage{extraLarge large} bannerImage averageScore description}}}";
var TOP_Q = "query($p:Int){Page(page:$p,perPage:25){media(type:ANIME,sort:POPULARITY_DESC){id title{romaji english native} seasonYear coverImage{extraLarge large} bannerImage averageScore description}}}";

function parse(m) {
  if (!m || !m.title) return null;
  return c.makeItem("anilist", "ani_", "AniList", {
    rawId: m.id, title: m.title.english || m.title.romaji || m.title.native,
    year: m.seasonYear || "", series: true, type: "serie",
    poster: (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || "",
    landscape: m.bannerImage || "",
    score: m.averageScore ? String(m.averageScore / 10) : "—",
    overview: String(m.description || "").replace(/<[^>]+>/g, "").slice(0, 300)
  });
}

module.exports = {
  id: "anilist",
  label: "AniList",
  prefix: "ani_",
  requiresKey: false,
  probe: function (cb) {
    var t = Date.now();
    c.postJson("https://graphql.anilist.co", { query: "query{Page(perPage:1){media(type:ANIME,sort:POPULARITY_DESC){id}}}" }, 8000, function (e) {
      cb(e, e ? 0 : Date.now() - t);
    });
  },
  search: function (q, p, cb) {
    c.postJson("https://graphql.anilist.co", { query: SEARCH_Q, variables: { s: q, p: p } }, 12000, function (err, data) {
      if (err) return cb(err);
      var list = (data && data.Page && data.Page.media) || [], out = [];
      for (var i = 0; i < list.length; i++) { var it = parse(list[i]); if (it) out.push(it); }
      cb(null, { items: out, page: p, hasNextPage: list.length >= 25, total: out.length });
    });
  },
  home: function (p, cb) {
    c.postJson("https://graphql.anilist.co", { query: TOP_Q, variables: { p: p } }, 12000, function (err, data) {
      if (err) return cb(err);
      var list = (data && data.Page && data.Page.media) || [], out = [];
      for (var i = 0; i < list.length; i++) { var it = parse(list[i]); if (it) out.push(it); }
      cb(null, { items: out, page: p, lastPage: p + 1, hasNextPage: true, total: out.length });
    });
  }
};
