"use strict";

var https = require("https");
var http = require("http");
var url = require("url");
var dnsx = null;
try {
  dnsx = require("./dnsx");
} catch (e) {
  dnsx = null;
}

var API_URL = "https://service-channels.clusters.pluto.tv/v2/channels?deviceType=web&deviceMake=web&deviceModel=web&appName=web&appVersion=5.0.0&clientID=portuguesa-tv";
var PLUTO_HOME = "https://pluto.tv/";
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
var REQUEST_TIMEOUT = 12000;
var MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
var CACHE_TTL = 5 * 60 * 1000;
var PUBLIC_CATALOG_TTL = 15 * 60 * 1000;
var VOD_SEARCH_QUERY = [
  "query GetVODContent($query: String, $extraParams: JSON, $googleMediaSearchEnabled: Boolean) {",
  "  searchVODContent(input: { query: $query, extraParams: $extraParams, googleMediaSearchEnabled: $googleMediaSearchEnabled }) {",
  "    data {",
  "      contentType href id thumb",
  "      ... on ShowCarouselItem {",
  "        castNames description genre title showTitle",
  "      }",
  "      ... on MovieCarouselItem {",
  "        castNames description genre title movieId",
  "      }",
  "    }",
  "  }",
  "}"
].join("\n");
var cachedChannels = null;
var cachedAt = 0;
var loading = false;
var waiters = [];
var publicCatalogCache = {};
var publicCatalogWaiters = {};
var publicShowCache = {};
var publicSeasonCache = {};

function finishOnce(state, cb, err, value) {
  if (state.done) return;
  state.done = true;
  cb(err, value);
}

function requestJson(targetUrl, redirects, cb) {
  var parsed;
  try {
    parsed = url.parse(targetUrl);
  } catch (e) {
    return cb(e);
  }
  if (!parsed.hostname || parsed.protocol !== "https:") {
    return cb(new Error("URL HTTPS de Pluto TV inválida"));
  }

  var mod = parsed.protocol === "https:" ? https : http;
  var opts = {
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    port: parsed.port || 443,
    path: parsed.path || "/",
    method: "GET",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
      Referer: PLUTO_HOME
    }
  };

  function send(requestOptions) {
    var state = { done: false };
    var req;
    try {
      req = mod.request(requestOptions, function (res) {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (redirects >= 4) return finishOnce(state, cb, new Error("Demasiadas redirecciones de Pluto TV"));
          var nextUrl = url.resolve(targetUrl, res.headers.location);
          return requestJson(nextUrl, redirects + 1, cb);
        }

        var chunks = [];
        var size = 0;
        res.on("data", function (chunk) {
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) {
            res.destroy();
            return finishOnce(state, cb, new Error("Respuesta de Pluto TV demasiado grande"));
          }
          chunks.push(chunk);
        });
        res.on("error", function (err) {
          finishOnce(state, cb, err);
        });
        res.on("end", function () {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return finishOnce(state, cb, new Error("Pluto TV respondió HTTP " + res.statusCode));
          }
          try {
            finishOnce(state, cb, null, JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch (err) {
            finishOnce(state, cb, new Error("Respuesta JSON inválida de Pluto TV: " + err.message));
          }
        });
      });
    } catch (err) {
      return finishOnce(state, cb, err);
    }

    req.on("error", function (err) {
      finishOnce(state, cb, err);
    });
    req.setTimeout(REQUEST_TIMEOUT, function () {
      try { req.abort(); } catch (_) {}
      finishOnce(state, cb, new Error("Tiempo de espera agotado al conectar con Pluto TV"));
    });
    req.end();
  }

  if (dnsx && typeof dnsx.prepare === "function") {
    dnsx.prepare(opts, function (err, prepared) {
      send(!err && prepared ? prepared : opts);
    });
  } else {
    send(opts);
  }
}

function requestPublicPage(targetUrl, redirects, cb) {
  var parsed;
  try {
    parsed = url.parse(targetUrl);
  } catch (e) {
    return cb(e);
  }
  if (!parsed.hostname || parsed.protocol !== "https:" ||
      (parsed.hostname !== "pluto.tv" && parsed.hostname !== "www.pluto.tv")) {
    return cb(new Error("URL pública de Pluto TV inválida"));
  }

  var opts = {
    protocol: "https:",
    hostname: parsed.hostname,
    port: parsed.port || 443,
    path: parsed.path || "/",
    method: "GET",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html",
      Referer: PLUTO_HOME
    }
  };
  var state = { done: false };
  var req;
  try {
    req = https.request(opts, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirects >= 3) return finishOnce(state, cb, new Error("Demasiadas redirecciones de Pluto TV"));
        var nextUrl = url.resolve(targetUrl, res.headers.location);
        return requestPublicPage(nextUrl, redirects + 1, cb);
      }

      var chunks = [];
      var size = 0;
      res.on("data", function (chunk) {
        size += chunk.length;
        if (size > MAX_RESPONSE_BYTES) {
          res.destroy();
          return finishOnce(state, cb, new Error("Página pública de Pluto TV demasiado grande"));
        }
        chunks.push(chunk);
      });
      res.on("error", function (err) {
        finishOnce(state, cb, err);
      });
      res.on("end", function () {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return finishOnce(state, cb, new Error("Pluto TV respondió HTTP " + res.statusCode));
        }
        finishOnce(state, cb, null, Buffer.concat(chunks).toString("utf8"));
      });
    });
  } catch (err) {
    return finishOnce(state, cb, err);
  }

  req.on("error", function (err) {
    finishOnce(state, cb, err);
  });
  req.setTimeout(REQUEST_TIMEOUT, function () {
    try { req.abort(); } catch (_) {}
    finishOnce(state, cb, new Error("Tiempo de espera agotado al cargar el catálogo público de Pluto TV"));
  });
  req.end();
}

function requestVODSearch(query, cb) {
  var targetUrl = "https://pluto.tv/api/tn/app-shell/graphql/";
  var parsed = url.parse(targetUrl);
  var body = JSON.stringify({
    operationName: "GetVODContent",
    query: VOD_SEARCH_QUERY,
    variables: {
      query: query,
      googleMediaSearchEnabled: false
    }
  });
  var state = { done: false };
  var req;
  try {
    req = https.request({
      protocol: "https:",
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.path || "/",
      method: "POST",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        "Origin": PLUTO_HOME.replace(/\/$/, ""),
        Referer: PLUTO_HOME + "latam/search/",
        "apollo-require-preflight": "true",
        "x-apollo-operation-name": "GetVODContent",
        "request-source": "hubs"
      }
    }, function (res) {
      var chunks = [];
      var size = 0;
      res.on("data", function (chunk) {
        size += chunk.length;
        if (size > MAX_RESPONSE_BYTES) {
          res.destroy();
          return finishOnce(state, cb, new Error("Respuesta de búsqueda de Pluto TV demasiado grande"));
        }
        chunks.push(chunk);
      });
      res.on("error", function (err) {
        finishOnce(state, cb, err);
      });
      res.on("end", function () {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return finishOnce(state, cb, new Error("Pluto TV respondió HTTP " + res.statusCode + " en la búsqueda"));
        }
        var response;
        try {
          response = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch (err) {
          return finishOnce(state, cb, new Error("Respuesta JSON inválida en la búsqueda de Pluto TV: " + err.message));
        }
        if (response.errors && response.errors.length) {
          return finishOnce(state, cb, new Error("Búsqueda de Pluto TV: " + String(response.errors[0].message || "error GraphQL")));
        }
        finishOnce(state, cb, null, response.data && response.data.searchVODContent);
      });
    });
  } catch (err) {
    return finishOnce(state, cb, err);
  }

  req.on("error", function (err) {
    finishOnce(state, cb, err);
  });
  req.setTimeout(REQUEST_TIMEOUT, function () {
    try { req.abort(); } catch (_) {}
    finishOnce(state, cb, new Error("Tiempo de espera agotado al buscar en Pluto TV"));
  });
  req.write(body);
  req.end();
}

function allowedPublicImage(value) {
  var imageUrl = String(value || "").trim();
  if (!imageUrl) return "";
  try {
    var parsedImage = new URL(imageUrl);
    if (parsedImage.protocol !== "https:" || !/(^|\.)plutostatic\.tv$|(^|\.)cbsig\.net$/i.test(parsedImage.hostname)) return "";
    return imageUrl;
  } catch (e) {
    return "";
  }
}

function parsePublicCatalog(html, kind) {
  var marker = '<script id="__NEXT_DATA__"';
  var markerAt = html.indexOf(marker);
  if (markerAt < 0) throw new Error("Pluto TV no incluyó los datos públicos del catálogo");
  var jsonStart = html.indexOf(">", markerAt);
  var jsonEnd = html.indexOf("</script>", jsonStart);
  if (jsonStart < 0 || jsonEnd < 0) throw new Error("Datos públicos de Pluto TV incompletos");

  var pageData;
  try {
    pageData = JSON.parse(html.slice(jsonStart + 1, jsonEnd));
  } catch (err) {
    throw new Error("JSON público de Pluto TV inválido: " + err.message);
  }
  var queries = pageData && pageData.props && pageData.props.pageProps &&
    pageData.props.pageProps.dehydratedState && pageData.props.pageProps.dehydratedState.queries;
  if (!Array.isArray(queries)) throw new Error("Formato de catálogo público de Pluto TV inesperado");

  var itemsById = Object.create(null);
  var categories = [];
  var categorySet = Object.create(null);
  for (var i = 0; i < queries.length; i++) {
    var data = queries[i] && queries[i].state && queries[i].state.data;
    var result = data && data.carouselData && data.carouselData.result;
    if (!result || !Array.isArray(result.data)) continue;
    var collection = String(result.title || result.displayId || "").trim().replace(/\+/g, " ");
    if (collection && !categorySet[collection.toLowerCase()]) {
      categorySet[collection.toLowerCase()] = true;
      categories.push(collection);
    }

    for (var j = 0; j < result.data.length; j++) {
      var raw = result.data[j];
      if (!raw || typeof raw !== "object") continue;
      var href = String(raw.href || raw.ctaUrl || "").trim();
      if (!/^\/(?:latam\/)?(?:movies|shows)\/[^/?#]+\/?$/i.test(href)) continue;
      if (href.indexOf("/latam/") !== 0) href = "/latam" + href;

      var title = String(raw.title || raw.movieTitle || raw.seriesTitle || "").trim();
      var id = String(raw.movieId || raw.contentId || raw.id || raw.cmsId || href).trim();
      if (!title || !id) continue;

      var image = allowedPublicImage(raw.thumb) || allowedPublicImage(raw.thumbLandscape) || allowedPublicImage(raw.heroCompact);
      var genres = Array.isArray(raw.genre) ? raw.genre : String(raw.genre || "").split(/[;,]/);
      genres = genres.map(function (value) { return String(value || "").trim(); }).filter(Boolean);
      var cast = Array.isArray(raw.castNames) ? raw.castNames.map(function (value) {
        return String(value || "").trim();
      }).filter(Boolean) : [];
      var key = id.toLowerCase();
      var item = itemsById[key];
      if (!item) {
        var airDate = Date.parse(raw.airDate || "");
        var rating = raw.regionalRating && raw.regionalRating.rating;
        item = itemsById[key] = {
          id: "pluto-public-" + id,
          title: title,
          type: kind,
          description: String(raw.description || ""),
          image: image,
          heroImage: allowedPublicImage(raw.thumbLandscape) || image,
          officialUrl: "https://pluto.tv" + href,
          collections: [],
          genres: genres,
          cast: cast,
          runtimeSeconds: Number(raw.movieDuration || raw.runtime) || 0,
          year: isNaN(airDate) ? 0 : new Date(airDate).getUTCFullYear(),
          rating: String(rating || ""),
          source: "pluto-public"
        };
      }
      if (collection && item.collections.indexOf(collection) === -1) item.collections.push(collection);
      if (!item.image && image) item.image = image;
      if (!item.description && raw.description) item.description = String(raw.description);
    }
  }

  var items = Object.keys(itemsById).map(function (key) { return itemsById[key]; });
  if (!items.length) throw new Error("Pluto TV no publicó títulos en esta página");
  return { items: items, categories: categories, source: "pluto-public", kind: kind };
}

function getPublicCatalog(kind, cb) {
  var type = String(kind || "").toLowerCase();
  if (type.indexOf("search:") === 0) {
    var searchQuery;
    try {
      searchQuery = decodeURIComponent(type.slice("search:".length)).trim();
    } catch (err) {
      return cb(new Error("Texto de búsqueda de Pluto TV inválido"));
    }
    return searchPublicCatalog(searchQuery, cb);
  }
  if (type.indexOf("series:") === 0) {
    var showSlug;
    try {
      showSlug = decodeURIComponent(type.slice("series:".length));
    } catch (err) {
      return cb(new Error("Identificador de serie Pluto TV inválido"));
    }
    return getPublicShowDetail(showSlug, cb);
  }
  if (type.indexOf("season:") === 0) {
    var seasonParts = type.slice("season:".length).split(":");
    var seasonSlug;
    try {
      seasonSlug = decodeURIComponent(seasonParts[0] || "");
    } catch (err) {
      return cb(new Error("Identificador de serie Pluto TV inválido"));
    }
    return getPublicSeasonEpisodes(seasonSlug, seasonParts[1], cb);
  }
  if (type !== "movies" && type !== "shows") {
    return cb(new Error("Tipo de catálogo público de Pluto TV inválido"));
  }
  var cached = publicCatalogCache[type];
  if (cached && Date.now() - cached.at < PUBLIC_CATALOG_TTL) {
    return setTimeout(function () { cb(null, cached.value); }, 0);
  }

  if (!publicCatalogWaiters[type]) publicCatalogWaiters[type] = [];
  publicCatalogWaiters[type].push(cb);
  if (publicCatalogWaiters[type].length > 1) return;

  requestPublicPage("https://pluto.tv/latam/" + type + "/", 0, function (err, html) {
    var result = null;
    if (!err) {
      try {
        result = parsePublicCatalog(html, type);
      } catch (parseError) {
        err = parseError;
      }
    }
    if (!err) publicCatalogCache[type] = { at: Date.now(), value: result };
    var pending = publicCatalogWaiters[type] || [];
    delete publicCatalogWaiters[type];
    for (var i = 0; i < pending.length; i++) pending[i](err, result);
  });
}

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, function (_match, code) {
      return String.fromCharCode(parseInt(code, 16));
    })
    .replace(/&#(\d+);/g, function (_match, code) {
      return String.fromCharCode(parseInt(code, 10));
    })
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function publicAnchorText(markup) {
  var imageAlt = "";
  var imageMatch = String(markup || "").match(/<img\b[^>]*\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  if (imageMatch) imageAlt = imageMatch[1] || imageMatch[2] || "";
  var text = String(markup || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<(?:br|\/(?:p|div|h[1-6]|li|span|button|a))\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  text = decodeHtmlEntities(text).replace(/[ \t\f\r]+/g, " ").replace(/ *\n */g, "\n");
  var lines = text.split("\n").map(function (line) { return line.trim(); }).filter(Boolean);
  if (imageAlt && lines.indexOf(imageAlt) === -1) lines.unshift(imageAlt);
  return lines;
}

function episodeFromAnchor(href, markup, seasonHint) {
  var match = String(href || "").match(/^\/latam\/shows\/[^/?#]+\/episode\/([^/?#]+)\/?$/i);
  if (!match) return null;
  var lines = publicAnchorText(markup);
  var text = lines.join(" ");
  var episodeMatch = text.match(/\bT\s*(\d+)\s*E\s*(\d+)\b/i);
  var seasonNumber = episodeMatch ? Number(episodeMatch[1]) : Number(seasonHint) || 0;
  var episodeNumber = episodeMatch ? Number(episodeMatch[2]) : 0;
  var title = "";
  var labelPattern = /\bT\s*\d+\s*E\s*\d+\b/i;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(labelPattern, "").trim();
    if (!line || /^(?:reproducir|ver episodio)\b/i.test(line) ||
        /^(?:TV-(?:MA|14|PG|G|Y)|\d+\s*m(?:in)?|\d{4})\b/i.test(line)) continue;
    title = line;
    break;
  }
  if (!title) title = episodeMatch ? "Episodio " + episodeNumber : "Episodio";
  var description = lines.filter(function (line) {
    return line !== title && !labelPattern.test(line) &&
      !/^(?:reproducir|ver episodio|TV-(?:MA|14|PG|G|Y)|\d+\s*m(?:in)?|\d{4})\b/i.test(line);
  }).join(" ").trim();
  return {
    id: match[1],
    seasonNumber: seasonNumber,
    episodeNumber: episodeNumber,
    label: episodeMatch ? "T" + seasonNumber + " E" + episodeNumber : "Temporada " + (seasonNumber || seasonHint || ""),
    title: title,
    description: description,
    officialUrl: "https://pluto.tv" + href
  };
}

function parsePublicShowPage(html, slug, seasonHint) {
  var seasonsByNumber = Object.create(null);
  var episodesByUrl = Object.create(null);
  var anchorPattern = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi;
  var anchor;
  while ((anchor = anchorPattern.exec(String(html || ""))) !== null) {
    var href = decodeHtmlEntities(anchor[1] || anchor[2] || "").trim();
    var seasonMatch = href.match(/^\/latam\/shows\/([a-z0-9-]+)\/season\/(\d+)\/?$/i);
    if (seasonMatch && seasonMatch[1].toLowerCase() === String(slug).toLowerCase()) {
      var number = Number(seasonMatch[2]);
      seasonsByNumber[number] = { number: number, label: "Temporada " + number };
      continue;
    }
    var episode = episodeFromAnchor(href, anchor[3], seasonHint);
    if (!episode) continue;
    if (seasonHint && episode.seasonNumber && episode.seasonNumber !== Number(seasonHint)) continue;
    episodesByUrl[episode.officialUrl] = episode;
    if (episode.seasonNumber && !seasonsByNumber[episode.seasonNumber]) {
      seasonsByNumber[episode.seasonNumber] = {
        number: episode.seasonNumber,
        label: "Temporada " + episode.seasonNumber
      };
    }
  }
  var seasons = Object.keys(seasonsByNumber).map(function (number) { return seasonsByNumber[number]; });
  seasons.sort(function (a, b) { return a.number - b.number; });
  var episodes = Object.keys(episodesByUrl).map(function (href) { return episodesByUrl[href]; });
  episodes.sort(function (a, b) {
    return a.episodeNumber && b.episodeNumber ? a.episodeNumber - b.episodeNumber : 0;
  });
  return {
    seasons: seasons,
    episodes: episodes,
    selectedSeason: Number(seasonHint) || (episodes[0] && episodes[0].seasonNumber) || (seasons[0] && seasons[0].number) || 0
  };
}

function validShowSlug(value) {
  var slug = String(value || "").trim();
  return /^[a-z0-9-]+$/i.test(slug) ? slug : "";
}

function getPublicShowDetail(slug, cb) {
  var safeSlug = validShowSlug(slug);
  if (!safeSlug) return cb(new Error("Identificador de serie Pluto TV inválido"));
  var cacheKey = safeSlug.toLowerCase();
  var cached = publicShowCache[cacheKey];
  if (cached && Date.now() - cached.at < PUBLIC_CATALOG_TTL) {
    return setTimeout(function () { cb(null, cached.value); }, 0);
  }
  requestPublicPage("https://pluto.tv/latam/shows/" + encodeURIComponent(safeSlug) + "/", 0, function (err, html) {
    if (err) return cb(err);
    var result = parsePublicShowPage(html, safeSlug, 0);
    if (!result.seasons.length) return cb(new Error("No se encontraron temporadas en la página oficial de Pluto TV"));
    result.source = "pluto-public";
    result.kind = "series";
    publicShowCache[cacheKey] = { at: Date.now(), value: result };
    cb(null, result);
  });
}

function getPublicSeasonEpisodes(slug, seasonNumber, cb) {
  var safeSlug = validShowSlug(slug);
  var season = Math.max(1, parseInt(seasonNumber, 10) || 0);
  if (!safeSlug || !season || season > 999) return cb(new Error("Temporada Pluto TV inválida"));
  var cacheKey = safeSlug.toLowerCase() + ":" + season;
  var cached = publicSeasonCache[cacheKey];
  if (cached && Date.now() - cached.at < PUBLIC_CATALOG_TTL) {
    return setTimeout(function () { cb(null, cached.value); }, 0);
  }
  requestPublicPage(
    "https://pluto.tv/latam/shows/" + encodeURIComponent(safeSlug) + "/season/" + season + "/",
    0,
    function (err, html) {
      if (err) return cb(err);
      var parsed = parsePublicShowPage(html, safeSlug, season);
      var result = { episodes: parsed.episodes, season: season, source: "pluto-public" };
      publicSeasonCache[cacheKey] = { at: Date.now(), value: result };
      cb(null, result);
    }
  );
}

function normalizeSearchItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  var href = String(raw.href || "").trim();
  if (/^\/(?:movies|shows)\//i.test(href)) href = "/latam" + href;
  if (!/^\/latam\/(?:movies|shows)\/[^/?#]+\/?$/i.test(href)) return null;

  var kind = /^\/latam\/shows\//i.test(href) ? "shows" : "movies";
  var title = String(raw.title || raw.showTitle || raw.movieTitle || "").trim();
  var id = String(raw.movieId || raw.cmsId || raw.contentId || raw.id || href).trim();
  if (!title || !id) return null;

  var thumb = typeof raw.thumb === "string" ? raw.thumb : raw.thumb && raw.thumb.path;
  var landscape = typeof raw.thumbLandscape === "string" ? raw.thumbLandscape : raw.thumbLandscape && raw.thumbLandscape.path;
  var hero = typeof raw.heroCompact === "string" ? raw.heroCompact : raw.heroCompact && raw.heroCompact.path;
  var image = allowedPublicImage(thumb) || allowedPublicImage(landscape) || allowedPublicImage(hero);
  var genres = Array.isArray(raw.genre) ? raw.genre : String(raw.genre || "").split(/[;,]/);
  genres = genres.map(function (value) { return String(value || "").trim(); }).filter(Boolean);
  var cast = Array.isArray(raw.castNames) ? raw.castNames.map(function (value) {
    return String(value || "").trim();
  }).filter(Boolean) : [];
  var airDate = Date.parse(raw.airDate || raw.premiereDate || "");
  var rating = raw.regionalRating && raw.regionalRating.rating;

  return {
    id: "pluto-public-" + id,
    title: title,
    type: kind,
    description: String(raw.description || ""),
    image: image,
    heroImage: allowedPublicImage(landscape) || image,
    officialUrl: "https://pluto.tv" + href,
    collections: genres,
    genres: genres,
    cast: cast,
    runtimeSeconds: Number(raw.movieDuration || raw.runtime) || 0,
    year: isNaN(airDate) ? 0 : new Date(airDate).getUTCFullYear(),
    rating: String(rating || ""),
    source: "pluto-public"
  };
}

function searchPublicCatalog(query, cb) {
  var term = String(query || "").trim();
  if (term.length < 2) {
    return setTimeout(function () {
      cb(null, { items: [], categories: [], source: "pluto-search", kind: "search" });
    }, 0);
  }

  requestVODSearch(term, function (err, result) {
    if (err) return cb(err);
    if (!result || !Array.isArray(result.data)) {
      return cb(new Error("La búsqueda de Pluto TV devolvió un formato inesperado"));
    }

    var byUrl = Object.create(null);
    var categories = [];
    var categorySet = Object.create(null);
    for (var i = 0; i < result.data.length; i++) {
      var item = normalizeSearchItem(result.data[i]);
      if (!item) continue;
      byUrl[item.officialUrl] = item;
      for (var j = 0; j < item.genres.length; j++) {
        var genre = item.genres[j];
        var key = genre.toLowerCase();
        if (genre && !categorySet[key]) {
          categorySet[key] = true;
          categories.push(genre);
        }
      }
    }
    cb(null, {
      items: Object.keys(byUrl).map(function (key) { return byUrl[key]; }),
      categories: categories,
      source: "pluto-search",
      kind: "search",
      total: Number(result.total) || 0
    });
  });
}

function loadChannels(cb) {
  if (cachedChannels && Date.now() - cachedAt < CACHE_TTL) {
    return setTimeout(function () { cb(null, cachedChannels); }, 0);
  }

  waiters.push(cb);
  if (loading) return;
  loading = true;
  requestJson(API_URL, 0, function (err, data) {
    if (!err && !Array.isArray(data)) {
      err = new Error("Formato de canales inesperado de Pluto TV");
    }
    if (!err) {
      cachedChannels = data;
      cachedAt = Date.now();
    }
    loading = false;
    var pending = waiters.slice();
    waiters.length = 0;
    for (var i = 0; i < pending.length; i++) pending[i](err, cachedChannels || []);
  });
}

function streamUrlOf(channel) {
  var urls = channel && channel.stitched && channel.stitched.urls;
  if (!Array.isArray(urls)) return "";
  for (var i = 0; i < urls.length; i++) {
    var entry = urls[i];
    if (entry && /^https:\/\//i.test(String(entry.url || "")) &&
        (String(entry.type || "").toLowerCase() === "hls" || /\.m3u8(?:$|[?#])/i.test(entry.url))) {
      return entry.url;
    }
  }
  return "";
}

function imageUrl(value) {
  if (typeof value === "string") return value;
  return value && typeof value.path === "string" ? value.path : "";
}

function normalizePlutoItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  var id = String(raw._id || raw.id || "").trim();
  var name = String(raw.name || raw.title || "").trim();
  var streamUrl = streamUrlOf(raw);
  if (!id || !name || !streamUrl || raw.visibility === "hidden" || raw.plutoOfficeOnly) return null;

  var category = String(raw.category || "Pluto TV").trim();
  return {
    id: "pluto_" + id,
    channelCode: "pluto:" + id,
    name: name,
    title: name,
    index: Number(raw.number) || 0,
    channelNumber: Number(raw.number) || 0,
    category: category,
    group: category,
    logo: imageUrl(raw.logo) || imageUrl(raw.colorLogoPNG) || imageUrl(raw.tile),
    synopsis: String(raw.summary || ""),
    description: String(raw.summary || ""),
    streamUrl: streamUrl,
    url: streamUrl,
    headers: { "User-Agent": USER_AGENT, Referer: PLUTO_HOME },
    isHls: true,
    now: "En vivo",
    next: "",
    time: "",
    fav: false,
    portal: "pluto-tv",
    source: "pluto-tv"
  };
}

function decodeCategory(value) {
  var category = String(value || "");
  if (category.indexOf("pluto:") === 0) category = category.slice(6);
  try {
    return decodeURIComponent(category);
  } catch (e) {
    return category;
  }
}

function playableChannels(rawChannels) {
  var out = [];
  for (var i = 0; i < rawChannels.length; i++) {
    var channel = normalizePlutoItem(rawChannels[i]);
    if (channel) out.push(channel);
  }
  return out;
}

function getPlutoCategories(cb) {
  loadChannels(function (err, rawChannels) {
    if (err) return cb(err);
    var seen = {};
    var categories = [];
    var channels = playableChannels(rawChannels);
    for (var i = 0; i < channels.length; i++) {
      var name = channels[i].category;
      var key = name.toLowerCase();
      if (!name || seen[key]) continue;
      seen[key] = true;
      categories.push({
        id: "pluto:" + encodeURIComponent(name),
        name: name + " · Pluto TV",
        code: "pluto:" + encodeURIComponent(name),
        source: "pluto-tv"
      });
    }
    cb(null, categories);
  });
}

function getPlutoChannels(category, pageNum, pageSize, cb) {
  if (typeof category === "function") {
    cb = category;
    category = "";
    pageNum = 1;
    pageSize = 60;
  } else if (typeof pageNum === "function") {
    cb = pageNum;
    pageNum = 1;
    pageSize = 60;
  } else if (typeof pageSize === "function") {
    cb = pageSize;
    pageSize = 60;
  }
  cb = typeof cb === "function" ? cb : function () {};

  var wantedCategory = decodeCategory(category).toLowerCase();
  var page = Math.max(1, parseInt(pageNum, 10) || 1);
  var perPage = Math.max(1, Math.min(100, parseInt(pageSize, 10) || 60));
  loadChannels(function (err, rawChannels) {
    if (err) return cb(err);
    var channels = playableChannels(rawChannels).filter(function (channel) {
      return !wantedCategory || channel.category.toLowerCase() === wantedCategory;
    });
    var start = (page - 1) * perPage;
    cb(null, channels.slice(start, start + perPage), start + perPage < channels.length);
  });
}

function searchPluto(query, cb) {
  var needle = String(query || "").trim().toLowerCase();
  loadChannels(function (err, rawChannels) {
    if (err) return cb(err);
    if (!needle) return cb(null, []);
    var results = playableChannels(rawChannels).filter(function (channel) {
      return channel.name.toLowerCase().indexOf(needle) !== -1 ||
        channel.category.toLowerCase().indexOf(needle) !== -1 ||
        channel.synopsis.toLowerCase().indexOf(needle) !== -1;
    });
    cb(null, results);
  });
}

function getPlutoMovies(cb) {
  getPlutoChannels(function (err, channels) {
    if (err) return cb(err);
    cb(null, channels.filter(function (channel) {
      return /pel[ií]culas?|cine|movies/i.test(channel.category);
    }));
  });
}

function clearCache() {
  cachedChannels = null;
  cachedAt = 0;
  publicCatalogCache = {};
  publicShowCache = {};
  publicSeasonCache = {};
}

module.exports = {
  getPlutoChannels: getPlutoChannels,
  getPlutoCategories: getPlutoCategories,
  searchPluto: searchPluto,
  getPlutoMovies: getPlutoMovies,
  getPublicCatalog: getPublicCatalog,
  getPublicShowDetail: getPublicShowDetail,
  getPublicSeasonEpisodes: getPublicSeasonEpisodes,
  parsePublicShowPage: parsePublicShowPage,
  searchPublicCatalog: searchPublicCatalog,
  parsePublicCatalog: parsePublicCatalog,
  normalizePlutoItem: normalizePlutoItem,
  clearCache: clearCache,
  PLUTO_BASE: "https://service-channels.clusters.pluto.tv",
  PLUTO_API_CHANNELS: API_URL
};
