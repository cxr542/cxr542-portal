(function (global) {
  "use strict";

  var EXPORT_FORMAT_VERSION = 1;

  var CONTENT_TYPES = ["movie", "series", "book", "webtoon", "other"];

  function getStorageMode() { return Promise.resolve("supabase"); }

  function slugFromTitle(title, existingIds) {
    var base = String(title)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9\uac00-\ud7a3-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    if (!base) base = "item";
    var id = base;
    var n = 2;
    while (existingIds[id]) {
      id = base + "-" + n;
      n += 1;
    }
    return id;
  }

  function normalizeRating(raw) {
    var n = Number(raw);
    if (!isFinite(n) || n <= 0) return null;
    if (n > 5) n = 5;
    n = Math.round(n * 2) / 2;
    return Math.max(0.5, Math.min(5, n));
  }

  var seoulDateFormatter = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  function seoulDate(instant) {
    var parts = Object.fromEntries(seoulDateFormatter.formatToParts(instant).map(function (part) {
      return [part.type, part.value];
    }));
    return parts.year.padStart(4, "0") + "-" + parts.month + "-" + parts.day;
  }

  function ratingDate(item) {
    if (Object.hasOwn(item, "ratedOn")) {
      var date = item.ratedOn;
      if (typeof date !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date) || date.startsWith("0000")) return null;
      var parsed = new Date(date);
      return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
    }
    if (!item.rating || item.source === "watcha" || item.externalId || item.watchaId) return null;
    var created = Date.parse(item.createdAt);
    return Number.isFinite(created) ? seoulDate(created) : null;
  }

  function normalizeItem(raw, existingIds) {
    var now = new Date().toISOString();
    var type = String(raw.contentType || raw.type || "other").toLowerCase();
    if (type === "tv" || type === "tv_seasons") type = "series";
    if (type === "movie" || type === "movies") type = "movie";
    if (CONTENT_TYPES.indexOf(type) < 0) type = "other";

    var id =
      raw.id ||
      (raw.externalId ? "watcha-" + raw.externalId : null) ||
      slugFromTitle(raw.title || "제목 없음", existingIds || {});

    if (existingIds && existingIds[id] && raw._mergeId) {
      id = raw._mergeId;
    }

    return {
      id: id,
      contentType: type,
      title: String(raw.title || "제목 없음").trim(),
      titleAlt: raw.titleAlt ? String(raw.titleAlt).trim() : "",
      year: raw.year ? Number(raw.year) || null : null,
      directors: raw.directors ? String(raw.directors).trim() : "",
      posterUrl: raw.posterUrl ? String(raw.posterUrl).trim() : "",
      rating: normalizeRating(raw.rating),
      ratedOn: ratingDate(raw),
      review: raw.review ? String(raw.review) : "",
      watchedAt: raw.watchedAt || raw.watched_at || null,
      sourceUrl: raw.sourceUrl || raw.url || "",
      externalId: raw.externalId || raw.watchaId || "",
      source: raw.source || (raw.externalId || raw.watchaId ? "watcha" : "manual"),
      createdAt: raw.createdAt || now,
      updatedAt: raw.updatedAt || now,
    };
  }

  function listRatings() {
    return Promise.resolve(global.PortalCloud.list("how-many-points"));
  }

  function getRating(id) {
    return Promise.resolve(global.PortalCloud.read("how-many-points", id));
  }

  function putRating(item) {

    return global.PortalCloud.write("how-many-points", item.id, item);
  }

  function deleteRating(id) {
    return global.PortalCloud.write("how-many-points", id, null);
  }

  function prepareImport(items, existing) {
    var ratings = new Map(existing.map(function (item) { return [item.id, item]; }));
    var ids = Object.create(null);
    var watchaIds = new Map();
    existing.forEach(function (item) {
      ids[item.id] = true;
      if (item.externalId) watchaIds.set(item.externalId, item.id);
    });
    var imported = items.map(function (raw) {
      var externalId = raw.externalId || raw.watchaId;
      var existingId = (externalId && watchaIds.get(externalId)) || raw.id;
      var item = normalizeItem(Object.assign({}, raw, { id: existingId, _mergeId: undefined }), ids);
      if (typeof item.id !== "string" || !item.id.trim()) {
        throw new TypeError("Invalid rating ID");
      }
      var previous = ratings.get(item.id);
      if (previous && !Object.hasOwn(raw, "ratedOn") && !item.ratedOn) {
        item.ratedOn = ratingDate(previous);
      }
      if (previous && externalId) {
        item.createdAt = previous.createdAt;
        item.posterUrl = item.posterUrl || previous.posterUrl;
      }
      item.updatedAt = new Date().toISOString();
      ratings.set(item.id, item);
      ids[item.id] = true;
      if (externalId) watchaIds.set(externalId, item.id);
      return item;
    });
    return imported;
  }

  async function finishWrites(writes) {
    var results = await Promise.allSettled(writes);
    var failed = results.find(function (result) { return result.status === "rejected"; });
    if (failed) throw failed.reason;
  }

  async function importItems(items, replace) {
    if (!Array.isArray(items)) throw new TypeError("Invalid ratings");
    var existing = await listRatings();
    var imported = prepareImport(items, replace ? [] : existing);
    var byId = new Map(imported.map(function (item) { return [item.id, item]; }));
    await finishWrites(Array.from(byId.values(), putRating));
    if (replace) {
      var obsolete = existing.filter(function (item) { return !byId.has(item.id); });
      await finishWrites(obsolete.map(function (item) { return deleteRating(item.id); }));
    }
  }

  function exportPayload(ratings) {
    return {
      version: EXPORT_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      ratings: ratings.map(function (r) {
        return Object.assign({}, r);
      }),
    };
  }

  function importPayload(data, replace) {
    var ratings = (data && data.ratings) || [];
    return importItems(ratings, replace);
  }

  function seedIfEmpty() { return listRatings(); }

  global.HowManyPointsDb = {
    CONTENT_TYPES: CONTENT_TYPES,
    listRatings: listRatings,
    getRating: getRating,
    putRating: putRating,
    deleteRating: deleteRating,
    importItems: importItems,
    exportPayload: exportPayload,
    importPayload: importPayload,
    seedIfEmpty: seedIfEmpty,
    slugFromTitle: slugFromTitle,
    normalizeRating: normalizeRating,
    normalizeItem: normalizeItem,
    ratingDate: ratingDate,
    today: function () { return seoulDate(Date.now()); },
    getStorageMode: getStorageMode,
  };
})(window);
