"use strict";
var dnsx, https = require("https"), http = require("http"), url = require("url");
try { dnsx = require("./dnsx"); } catch (e) { dnsx = null; }

var BASE_API = "https://lamovie.org/wp-api/v1";
var BASE_API_HTTP = "http://lamovie.org/wp-api/v1";
var BASE_API_FORCE_HTTP = "force_http_lamovie";  // Modo: forzar HTTP siempre
var UPLOADS_BASE = "https://lamovie.org/wp-content/uploads";
var IPtv_BASE = "https://iptv-org.github.io/api";
var IPtv_CATEGORIES = "https://iptv-org.github.io/api/categories.json";
var IPtv_CHANNELS = "https://iptv-org.github.io/api/channels.json";
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

var cache = {};
var itemStore = {};
var CACHE_TTL = 600000; // 10 min

var ROOT_CATEGORY = {
  featured: "destacado",
  movies: "pelicula",
  series: "serie",
  anime: "anime",
  kids: "infantil",
  novels: "novela",
  free: "gratis"
};

function getCache(k) {
  var c = cache[k];
  return c && (Date.now() - c.at) < CACHE_TTL ? c.val : null;
}
function setCache(k, v) {
  cache[k] = { at: Date.now(), val: v };
}

function fetchText(targetUrl, extraHeaders, cb) {
  var parsed = url.parse(targetUrl);
  var isHttps = parsed.protocol === "https:";
  var mod = isHttps ? https : http;
  var done = false;
  function finish(err, status, body) {
    if (done) return;
    done = true;
    cb(err, status, body);
  }
  function send(opts) {
    var req;
    try {
      req = mod.request(opts, function (res) {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          var next = url.resolve(targetUrl, res.headers.location);
          res.resume();
          return fetchText(next, extraHeaders, finish);
        }
        var chunks = [];
        res.on("data", function (d) { chunks.push(d); });
        res.on("error", function (err) { finish(err); });
        res.on("end", function () {
          finish(null, res.statusCode, Buffer.concat(chunks).toString("utf8"));
        });
      });
    } catch (err) {
      return finish(err);
    }
    req.on("error", function (err) { finish(err); });
    req.setTimeout(12000, function () {
      try { req.abort(); } catch (_) {}
      finish(new Error("timeout en " + targetUrl));
    });
    req.end();
  }
  var headers = {
    "User-Agent": USER_AGENT,
    Accept: "text/html,application/json,*/*",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8"
  };
  if (extraHeaders) {
    for (var k in extraHeaders) {
      if (Object.prototype.hasOwnProperty.call(extraHeaders, k)) headers[k] = extraHeaders[k];
    }
  }
  var opts = {
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    port: parsed.port || (isHttps ? 443 : 80),
    path: parsed.path,
    method: "GET",
    headers: headers,
    rejectUnauthorized: false
  };
  if (dnsx && typeof dnsx.prepare === "function") {
    dnsx.prepare(opts, function (err, prepared) {
      if (err || !prepared) return send(opts);
      prepared.rejectUnauthorized = false;
      send(prepared);
    });
  } else {
    send(opts);
  }
}

function toHttpUrl(targetUrl) {
  return String(targetUrl || "").replace(/^https:\/\//i, "http://");
}

function fetchJson(targetUrl, extraHeaders, cb, forceHttp) {
  // forceHttp: 0=try HTTPS then HTTP (default), 1=always HTTP, 2=always HTTPS
  var urlsToTry = [];
  if (forceHttp === 1) {
    urlsToTry.push(toHttpUrl(targetUrl));
  } else if (forceHttp === 2) {
    urlsToTry.push(targetUrl);
  } else {
    urlsToTry.push(targetUrl);
    var httpAlt = toHttpUrl(targetUrl);
    if (httpAlt !== targetUrl) urlsToTry.push(httpAlt);
  }

  function tryUrl(idx) {
    if (idx >= urlsToTry.length) return cb(new Error("No se pudo obtener datos de MovieZone - todos los endpoints fallaron"));
    fetchText(urlsToTry[idx], extraHeaders, function (err, status, body) {
      if (err) return tryUrl(idx + 1);
      if (status < 200 || status >= 400) return tryUrl(idx + 1);
      // Detect SNI blocking: HTML en lugar de JSON -> probar siguiente endpoint
      if (body && body.length > 0) {
        var firstChar = body.charAt(0);
        if (firstChar !== "[" && firstChar !== "{") return tryUrl(idx + 1);
      }
      var parsed;
      try { parsed = JSON.parse(body); }
      catch (_) { return tryUrl(idx + 1); }
      cb(null, parsed);
    });
  }
  tryUrl(0);
}

function readJsSingleQuoted(str, startIdx) {
  if (str[startIdx] !== "'") return null;
  var out = "", i = startIdx + 1;
  while (i < str.length) {
    var ch = str[i];
    if (ch === "\\") {
      if (i + 1 >= str.length) return null;
      var nx = str[i + 1];
      if (nx === "n") out += "\n";
      else if (nx === "r") out += "\r";
      else if (nx === "t") out += "\t";
      else out += nx;
      i += 2;
    } else if (ch === "'") {
      return { value: out, end: i + 1 };
    } else {
      out += ch;
      i++;
    }
  }
  return null;
}

function encodeBaseN(c, a) {
  var prefix = c < a ? "" : encodeBaseN(parseInt(c / a, 10), a);
  var rem = c % a;
  return prefix + (rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36));
}

function unpackDeanEdwards(html) {
  if (!html) return null;
  var marker = /eval\(function\(p,a,c,k,e,[dr]\)/g;
  var match;
  while ((match = marker.exec(html)) !== null) {
    try {
      var argsStart = html.indexOf("}('", match.index);
      if (argsStart < 0 || argsStart - match.index > 600) continue;
      var pRes = readJsSingleQuoted(html, argsStart + 2);
      if (!pRes) continue;
      var rest = html.slice(pRes.end, pRes.end + 40);
      var numMatch = /^\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*/.exec(rest);
      if (!numMatch) continue;
      var a = parseInt(numMatch[1], 10);
      var c = parseInt(numMatch[2], 10);
      if (!Number.isFinite(a) || a < 2 || a > 62 || !Number.isFinite(c) || c < 0 || c > 20000) continue;
      var kStart = pRes.end + numMatch[0].length;
      var kRes = readJsSingleQuoted(html, kStart);
      if (!kRes) continue;
      if (!/^\.split\('\|'\)/.test(html.slice(kRes.end, kRes.end + 20))) continue;
      var dict = kRes.value.split("|");
      var p = pRes.value;
      while (c--) {
        if (dict[c]) {
          var token = encodeBaseN(c, a);
          p = p.replace(new RegExp("\\b" + token + "\\b", "g"), dict[c]);
        }
      }
      return p;
    } catch (_) {}
  }
  return null;
}

function extractSubtitles(js) {
  var subs = [];
  if (!js) return subs;
  var re = /file:\s*["'](https?:\/\/[^"']+\.vtt[^"']*)["'][^}]*label:\s*["']([^"']+)["']/g;
  var m;
  while ((m = re.exec(js)) !== null) {
    var label = m[2] || "Español";
    var lang = /span|es/i.test(label) ? "es" : "en";
    subs.push({ url: m[1], lang: lang, format: "vtt" });
  }
  return subs.slice(0, 10);
}

function resolveImageUrl(p) {
  if (!p || typeof p !== "string") return "";
  var s = p.trim();
  if (s.indexOf("http://") === 0 || s.indexOf("https://") === 0) return s;
  if (s.indexOf("/") === 0) return UPLOADS_BASE + s;
  return UPLOADS_BASE + "/" + s;
}

function toCatalogItem(post, catOverride, rowName, extraGenres) {
  if (!post || typeof post !== "object") return null;
  var pt = post.type || "";
  var isSeries = pt === "tvshows" || pt === "animes" || pt === "novels" || pt === "wwe";
  var isCollection = pt === "collections";
  var kind = (isSeries || isCollection) ? "serie" : "película";
  var type = (isSeries || isCollection) ? "teleplay" : "movie";
  var id = "mz_" + (pt || (isSeries ? "tvshows" : "movies")) + "_" + post._id;

  var year = "—";
  if (post.release_date && typeof post.release_date === "string") {
    var y = parseInt(post.release_date.slice(0, 4), 10);
    if (!isNaN(y) && y > 1900 && y < 2100) year = String(y);
  }
  if (year === "—" && post.title) {
    var ym = String(post.title).match(/\((\d{4})\)/);
    if (ym) year = ym[1];
  }

  var poster = "";
  var backdrop = "";
  if (Array.isArray(post.images) && post.images.length > 0) {
    var img0 = post.images[0];
    if (img0 && typeof img0 === "object") {
      poster = resolveImageUrl(img0.poster);
      backdrop = resolveImageUrl(img0.backdrop);
    }
  } else if (post.images && typeof post.images === "object") {
    poster = resolveImageUrl(post.images.poster);
    backdrop = resolveImageUrl(post.images.backdrop);
  }
  if (!poster && Array.isArray(post.galleries) && post.galleries.length > 0) {
    var g0 = post.galleries[0];
    if (typeof g0 === "string") {
      var line = g0.trim().split("\n")[0];
      if (line) poster = line.indexOf("http") === 0 ? line : "https://image.tmdb.org/t/p/w500" + line.trim();
    }
  }

  var score = "—";
  if (post.rating) score = String(post.rating);
  else if (post.community_rating) score = String(post.community_rating);

  var duration = "";
  if (post.runtime) {
    var mins = parseFloat(post.runtime);
    if (!isNaN(mins) && mins > 0) duration = Math.round(mins) + " min";
  }

  var genres = Array.isArray(extraGenres) ? extraGenres.slice() : [];
  if (pt === "novels" && genres.indexOf("Telenovela") === -1) genres.push("Telenovela", "Novela");
  if (pt === "animes" && genres.indexOf("Anime") === -1) genres.push("Anime", "Animación");

  var cat = catOverride || (pt === "novels" ? "novela" : pt === "animes" ? "anime" : isSeries ? "serie" : "pelicula");
  var item = {
    id: id,
    title: String(post.title || post.original_title || ""),
    name: String(post.title || post.original_title || ""),
    category: cat,
    kind: kind,
    score: score,
    year: year,
    duration: duration,
    genres: genres,
    director: "",
    actors: "",
    synopsis: String(post.overview || ""),
    poster: poster,
    landscape: backdrop || poster,
    backdrop: backdrop || poster,
    type: type,
    alias: String(post.original_title || ""),
    country: "",
    releaseDate: String(post.release_date || ""),
    tagline: String(post.tagline || ""),
    volumeCount: isSeries ? 1 : 0,
    updateCount: 0,
    moreAudio: 0,
    moreSubtitle: 0,
    row: rowName || (isSeries ? "Series" : "Películas"),
    streamUrl: "",
    source: "moviezone",
    portal: false
  };
  itemStore[id] = item;
  return item;
}

function fetchListingBatch(specs, cb, httpFallback) {
  var results = new Array(specs.length);
  var remaining = specs.length;
  if (!remaining) return cb(null, []);
  var failed = 0;
  specs.forEach(function (spec, idx) {
    var endpoint = spec.endpoint || (
      (httpFallback ? BASE_API_HTTP : BASE_API) + "/listing/movies?page=" + (spec.page || 1) +
      "&orderBy=" + (spec.orderBy || "ID") +
      "&order=" + (spec.order || "desc") +
      "&postType=" + (spec.postType || "movies") +
      "&postsPerPage=" + (spec.perPage || 30)
    );
    fetchJson(endpoint, { "X-ISP-Region": "VE" }, function (err, data) {
      if (err) failed++;
      var posts = (!err && data && data.data && Array.isArray(data.data.posts)) ? data.data.posts : [];
      results[idx] = { spec: spec, posts: posts };
      remaining--;
      if (remaining === 0) {
        if (failed > 0 && failed === specs.length) return cb(new Error("fetchListingBatch: todas las fuentes fallaron"));
        var merged = [];
        var seen = {};
        for (var i = 0; i < results.length; i++) {
          var batch = results[i];
          if (!batch) continue;
          for (var j = 0; j < batch.posts.length; j++) {
            var p = batch.posts[j];
            if (!p || !p._id) continue;
            var key = (p.type || batch.spec.postType || "m") + "_" + p._id;
            if (seen[key]) continue;
            seen[key] = true;
            var item = toCatalogItem(p, batch.spec.category, batch.spec.row, batch.spec.genres);
            if (item && item.id) merged.push(item);
          }
        }
        cb(null, merged);
      }
    });
  });
}

function specsForRoot(root, page) {
  var p = Math.max(1, parseInt(page, 10) || 1);
  var basePage = (p - 1) * 3 + 1;

  if (root === "series") {
    return [
      { postType: "tvshows", orderBy: "ID", page: basePage, perPage: 35, category: "serie", row: "Estrenos de Series" },
      { postType: "tvshows", orderBy: "views", page: basePage, perPage: 35, category: "serie", row: "Series más populares" },
      { postType: "tvshows", orderBy: "rating", page: basePage, perPage: 35, category: "serie", row: "Series mejor valoradas" },
      { postType: "tvshows", orderBy: "ID", page: basePage + 1, perPage: 35, category: "serie", row: "Recién agregadas" },
      { postType: "tvshows", orderBy: "views", page: basePage + 1, perPage: 35, category: "serie", row: "Tendencias en Series" },
      { postType: "tvshows", orderBy: "ID", page: basePage + 2, perPage: 35, category: "serie", row: "Clásicos y Maratones" },
      { postType: "novels", orderBy: "ID", page: 1, perPage: 50, category: "novela", row: "Telenovelas y Dramas", genres: ["Telenovela", "Novela", "Drama"] }
    ];
  }
  if (root === "anime") {
    return [
      { postType: "animes", orderBy: "ID", page: basePage, perPage: 35, category: "anime", row: "Anime reciente", genres: ["Anime"] },
      { postType: "animes", orderBy: "views", page: basePage, perPage: 35, category: "anime", row: "Anime más popular", genres: ["Anime"] },
      { postType: "animes", orderBy: "rating", page: basePage, perPage: 35, category: "anime", row: "Anime mejor valorado", genres: ["Anime"] },
      { postType: "animes", orderBy: "ID", page: basePage + 1, perPage: 35, category: "anime", row: "Estrenos de Temporada", genres: ["Anime"] },
      { postType: "animes", orderBy: "views", page: basePage + 1, perPage: 35, category: "anime", row: "Favoritos del Público", genres: ["Anime"] },
      { postType: "animes", orderBy: "ID", page: basePage + 2, perPage: 35, category: "anime", row: "Clásicos del Anime", genres: ["Anime"] },
      { postType: "animes", orderBy: "ID", page: basePage + 3, perPage: 35, category: "anime", row: "Más Anime", genres: ["Anime"] }
    ];
  }
  if (root === "novels" || root === "novela" || root === "novelas") {
    return [
      { postType: "novels", orderBy: "ID", page: 1, perPage: 50, category: "novela", row: "Telenovelas populares", genres: ["Telenovela", "Novela"] },
      { postType: "tvshows", orderBy: "views", page: 2, perPage: 30, category: "novela", row: "Dramas y Series", genres: ["Drama", "Telenovela"] },
      { postType: "tvshows", orderBy: "views", page: 3, perPage: 30, category: "novela", row: "Más Novelas y Dramas", genres: ["Drama", "Telenovela"] }
    ];
  }
  if (root === "kids") {
    return [
      { endpoint: BASE_API + "/search?q=animacion&postType=movies", postType: "movies", category: "infantil", row: "Animación y Familia", genres: ["Animación", "Infantil", "Familia"] },
      { endpoint: BASE_API + "/search?q=disney&postType=movies", postType: "movies", category: "infantil", row: "Clásicos Disney", genres: ["Animación", "Infantil", "Familia"] },
      { endpoint: BASE_API + "/search?q=pixar&postType=movies", postType: "movies", category: "infantil", row: "Mundo Pixar", genres: ["Animación", "Infantil", "Familia"] },
      { endpoint: BASE_API + "/search?q=lego&postType=movies", postType: "movies", category: "infantil", row: "LEGO y Aventuras", genres: ["Aventura", "Infantil", "Familia"] },
      { endpoint: BASE_API + "/search?q=pokemon&postType=movies", postType: "movies", category: "infantil", row: "Pokémon y Acción Kids", genres: ["Animación", "Infantil"] },
      { endpoint: BASE_API + "/search?q=mario&postType=movies", postType: "movies", category: "infantil", row: "Videojuegos y Fantasía", genres: ["Aventura", "Infantil"] },
      { endpoint: BASE_API + "/search?q=aventura&postType=movies", postType: "movies", category: "infantil", row: "Aventuras para Todos", genres: ["Aventura", "Infantil", "Familia"] },
      { postType: "animes", orderBy: "views", page: 2, perPage: 35, category: "infantil", row: "Series Animadas", genres: ["Animación", "Infantil"] }
    ];
  }
  if (root === "featured") {
    return [
      { postType: "movies", orderBy: "views", page: 1, perPage: 35, category: "destacado", row: "Películas en Tendencia" },
      { postType: "tvshows", orderBy: "views", page: 1, perPage: 35, category: "destacado", row: "Series en Tendencia" },
      { postType: "animes", orderBy: "views", page: 1, perPage: 35, category: "destacado", row: "Anime Destacado", genres: ["Anime"] },
      { postType: "movies", orderBy: "ID", page: 1, perPage: 35, category: "destacado", row: "Estrenos 2026" },
      { postType: "movies", orderBy: "views", page: 2, perPage: 35, category: "destacado", row: "Éxitos Recomendados" },
      { postType: "tvshows", orderBy: "ID", page: 1, perPage: 35, category: "destacado", row: "Nuevas Series" },
      { postType: "novels", orderBy: "ID", page: 1, perPage: 35, category: "novela", row: "Telenovelas Destacadas", genres: ["Telenovela", "Novela"] }
    ];
  }
  if (root === "free") {
    return [
      { postType: "movies", orderBy: "rating", page: 2, perPage: 35, category: "pelicula", row: "Recomendadas Gratis" },
      { postType: "tvshows", orderBy: "rating", page: 2, perPage: 35, category: "serie", row: "Series Recomendadas" }
    ];
  }
  // Default: movies (8 rich rows = ~230+ movies)
  return [
    { postType: "movies", orderBy: "ID", page: basePage, perPage: 35, category: "pelicula", row: "Estrenos 2026" },
    { postType: "movies", orderBy: "views", page: basePage, perPage: 35, category: "pelicula", row: "Películas más populares" },
    { postType: "movies", orderBy: "rating", page: basePage, perPage: 35, category: "pelicula", row: "Mejor valoradas" },
    { postType: "movies", orderBy: "ID", page: basePage + 1, perPage: 35, category: "pelicula", row: "Recién agregadas" },
    { postType: "movies", orderBy: "views", page: basePage + 1, perPage: 35, category: "pelicula", row: "Éxitos de Taquilla" },
    { postType: "movies", orderBy: "ID", page: basePage + 2, perPage: 35, category: "pelicula", row: "Cine Recomendado" },
    { postType: "movies", orderBy: "views", page: basePage + 2, perPage: 35, category: "pelicula", row: "Imperdibles" },
    { postType: "movies", orderBy: "ID", page: basePage + 3, perPage: 35, category: "pelicula", row: "Clásicos y Más" }
  ];
}

function search(query, pageNum, cb, httpFallback) {
  var q = String(query || "").trim();
  if (!q) return cb(null, { items: [] });
  var page = Math.max(1, parseInt(pageNum, 10) || 1);
  var key = "search:" + q.toLowerCase() + ":" + page;
  var cached = getCache(key);
  if (cached) return cb(null, { items: cached, total: cached.length, cached: true });
  var specs = [
    { endpoint: (httpFallback ? BASE_API_HTTP : BASE_API) + "/search?q=" + encodeURIComponent(q) + "&postType=movies", postType: "movies", category: "pelicula", row: "Resultados · Películas" },
    { endpoint: (httpFallback ? BASE_API_HTTP : BASE_API) + "/search?q=" + encodeURIComponent(q) + "&postType=tvshows", postType: "tvshows", category: "serie", row: "Resultados · Series" },
    { endpoint: (httpFallback ? BASE_API_HTTP : BASE_API) + "/search?q=" + encodeURIComponent(q) + "&postType=animes", postType: "animes", category: "anime", row: "Resultados · Anime", genres: ["Anime"] },
    { endpoint: (httpFallback ? BASE_API_HTTP : BASE_API) + "/search?q=" + encodeURIComponent(q) + "&postType=novels", postType: "novels", category: "novela", row: "Resultados · Novelas", genres: ["Telenovela"] }
  ];
  fetchListingBatch(specs, function (err, items) {
    if (err) return cb(err);
    setCache(key, items);
    cb(null, { items: items, total: items.length, cached: false });
  }, httpFallback);
}

function parseId(rawId) {
  var s = String(rawId || "");
  if (s.indexOf("mz_") === 0) s = s.slice(3);
  return s;
}

function detail(contentId, cb) {
  var cid = parseId(contentId);
  if (!cid) return cb(new Error("falta contentId"));
  fetchJson("https://lamovie.org/wp-api/v1/detail/" + cid, {}, function (err, data) {
    if (err) return cb(err);
    var posts = (data && data.data && data.data.posts) || [];
    var item = posts.length ? toCatalogItem(posts[0], "", "Detalle") : null;
    cb(null, item);
  });
}

function resolve(contentId, seriesId, opt, cb) {
  var cid = parseId(contentId);
  var sid = seriesId ? parseId(seriesId) : null;
  fetchJson("https://lamovie.org/wp-api/v1/play/" + cid + (sid ? "/series/" + sid : ""), {}, function (err, data) {
    if (err) return cb(err);
    cb(null, data);
  });
}

function browse(opts, cb, httpFallback) {
  var o = opts || {};
  var page = Math.max(1, parseInt(o.page || 1, 10) || 1);
  var perPage = Math.max(1, Math.min(100, parseInt(o.perPage || 36, 10) || 36));
  var key = "browse:" + (o.root || o.category || "all") + ":" + page + ":" + perPage;
  var cached = getCache(key);
  if (cached) return cb(null, { items: cached, page: page, cached: true });
  var specs = specsForRoot(o.root || "movies", Math.ceil(page / 3));
  fetchListingBatch(specs, function (err, items) {
    if (err) return cb(err);
    var startIdx = ((page - 1) * perPage);
    var pageItems = items.slice(startIdx, startIdx + perPage);
    setCache(key, pageItems);
    cb(null, { items: pageItems, page: page, cached: false });
  }, httpFallback);
}

function episodes(contentId, seasonNum, cb) {
  var cid = parseId(contentId);
  fetchJson("https://lamovie.org/wp-api/v1/episodes/" + cid + "/" + (seasonNum || 1), {}, function (err, data) {
    if (err) return cb(err);
    cb(null, (data && data.data && data.data.episodes) || []);
  });
}

function normalizeVodItem(raw, category, row) {
  if (!raw) return null;
  var item = toCatalogItem(raw, category, row);
  if (!item) return null;
  item.streamUrl = raw.streamUrl || "";
  return item;
}

function tryFallback(cb) { cb(null, { items: [], source: "fallback" }); }

function tryPublicDomain(cb) { cb(null, { items: getPublicDomainMovies(), source: "public-domain" }); }

function getPublicDomainMovies() {
  return [
    { id: "big-buck-bunny", title: "Big Buck Bunny", year: 2008, duration: "9 min", url: "https://media.w3.org/2010/05/bunny/movie.mp4", source: "public-domain" },
    { id: "sintel", title: "Sintel", year: 2010, duration: "15 min", url: "https://archive.org/download/Sintel/sintel-2048-stereo_512kb.mp4", source: "public-domain" },
    { id: "elephants-dream", title: "Elephants Dream", year: 2006, duration: "11 min", url: "https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4", source: "public-domain" },
    { id: "tears-of-steel", title: "Tears of Steel", year: 2012, duration: "12 min", url: "https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4", source: "public-domain" },
    { id: "the-general", title: "El maquinista de la General", year: 1926, duration: "78 min", url: "https://archive.org/download/TheGeneral1926/The_General_1926_720p_512kb.mp4", source: "public-domain" },
    { id: "his-girl-friday", title: "Luna nueva", year: 1940, duration: "92 min", url: "https://archive.org/download/HisGirlFriday1940/seqhisgirlfridayfull1d_512kb.mp4", source: "public-domain" }
  ];
}

function loadVodCatalog(cb) {
  tryFallback(function (err, data) {
    if (!err && data && data.items && data.items.length) return cb(null, data);
    tryPublicDomain(function (err2, data2) {
      if (!err2 && data2 && data2.items && data2.items.length) return cb(null, data2);
      cb(err || new Error("no se pudo cargar el catálogo VOD"));
    });
  });
}
function home(rootName, pageNum, cb) {
  var root = String(rootName || "movies").toLowerCase();
  var page = Math.max(1, parseInt(pageNum, 10) || 1);
  var key = "home:" + root + ":" + page;
  var cached = getCache(key);
  if (cached) return cb(null, { root: root, pageNum: page, items: cached, cached: true });

  loadVodCatalog(function (err, data) {
    if (err) return cb(err);
    var items = data.items || [];
    var startIdx = ((page - 1) * 30);
    var endIdx = startIdx + 30;
    var pageItems = items.slice(startIdx, endIdx);
    setCache(key, { items: pageItems, source: data.source, page: page, total: items.length });
    cb(null, { root: root, pageNum: page, items: pageItems, cached: false, source: data.source });
  });
}

module.exports = {
  home: home,
  search: search,
  browse: browse,
  episodes: episodes,
  detail: detail,
  resolve: resolve,
  isMovieZoneId: function (id) { return typeof id === "string" && id.indexOf("mz_") === 0; },
  getPublicDomainMovies: getPublicDomainMovies,
  loadVodCatalog: loadVodCatalog,
  normalizeVodItem: normalizeVodItem
};
