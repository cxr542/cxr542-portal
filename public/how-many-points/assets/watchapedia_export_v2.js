/**
 * watchapedia export v2 — 왓챠피디아 평가 CSV 추출
 * 원본: erinyskim/watchapedia-export (API 경로)
 *
 * 2026-12 갱신
 *  - 구 헤더(x-watcha-client: watcha-WebApp)는 403 not_allowed_client 로 막혀
 *    현재 웹앱이 쓰는 x-frograms-* 헤더로 교체
 *  - 영화·시리즈 + 책·웹툰 평점까지 수집 (Type: MOVIE / TV / BOOK / WEBTOON)
 *  - 요청 간 1.2초 간격, 429·5xx 재시도 (연속 호출 시 too_many_requests)
 *  - 코멘트(리뷰·감독·본 날짜 보충)도 함께 수집
 *  - API가 다시 막히면(403) 화면 카드만 모으는 fallback 유지
 */
(async function () {
  "use strict";

  var API_BASE = "https://api-pedia.watcha.com";
  var PAGE_SIZE = 30;
  var REQUEST_GAP_MS = 1200;
  var MAX_GAP_MS = 4000;
  var MAX_ATTEMPTS = 5;
  var MAX_PAGES = 500;
  var TYPES = [
    { path: "movies", type: "MOVIE", label: "영화" },
    { path: "tv_seasons", type: "TV", label: "시리즈" },
    { path: "books", type: "BOOK", label: "책" },
    { path: "webtoons", type: "WEBTOON", label: "웹툰" },
  ];

  var bar = null;
  var requestGap = REQUEST_GAP_MS;

  function setBar(text) {
    if (bar) bar.textContent = text;
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function userIdFromPage() {
    var m = location.pathname.match(/\/users\/([^/]+)/);
    if (m) return m[1];
    var a = document.querySelector('a[href*="/users/"]');
    if (a) {
      var hm = a.href.match(/\/users\/([^/?#]+)/);
      if (hm) return hm[1];
    }
    return null;
  }

  /** pedia.watcha.com 웹앱이 실제로 쓰는 헤더 (구 x-watcha-* 는 403) */
  function apiHeaders() {
    return {
      accept: "application/vnd.frograms+json;version=2.1.0",
      "x-frograms-app-code": "Galaxy",
      "x-frograms-client": "Galaxy-Web-App",
      "x-frograms-client-version": "2.1.0",
      "x-frograms-version": "2.1.0",
      "x-frograms-galaxy-language": "ko",
      "x-frograms-galaxy-region": "KR",
    };
  }

  async function apiGet(path, label) {
    var url = path.indexOf("http") === 0 ? path : API_BASE + path;
    var last = null;
    for (var attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (attempt > 1) {
        var pause = 5000 * Math.pow(3, attempt - 2); // 5s → 15s → 45s → 135s
        setBar(label + " — 잠시 대기 중… (" + attempt + "/" + MAX_ATTEMPTS + ")");
        await sleep(pause);
      }
      var res;
      try {
        res = await fetch(url, {
          credentials: "include",
          headers: apiHeaders(),
        });
      } catch (e) {
        last = e; // 네트워크 오류는 재시도
        continue;
      }
      if (res.ok) return res.json();
      var err = new Error("HTTP " + res.status);
      err.status = res.status;
      last = err;
      // 429 뒤에는 이후 요청 간격도 조금 넓힌다
      if (res.status === 429) requestGap = Math.min(MAX_GAP_MS, requestGap + 800);
      // 403·401·404 등은 다시 불러도 같으므로 즉시 중단
      if (res.status !== 429 && res.status < 500) throw err;
    }
    throw last || new Error("요청에 실패했습니다.");
  }

  /** next_uri 를 따라가며 30건씩 수집. total_count 에 도달하면 멈춘다 */
  async function fetchPaged(path, label) {
    var items = [];
    var next = path;
    var total = 0;
    for (var page = 1; next && page <= MAX_PAGES; page++) {
      var j = await apiGet(next, label);
      var body = j.result || {};
      var list = Array.isArray(body.result) ? body.result : [];
      var meta = j.metadata || {};
      if (meta.total_count) total = meta.total_count;
      for (var i = 0; i < list.length; i++) items.push(list[i]);
      setBar(label + " " + items.length + "건…");
      if (!list.length || !body.next_uri) break;
      if (total && items.length >= total) break;
      next = body.next_uri;
      await sleep(requestGap);
    }
    return items;
  }

  function formatRating(raw) {
    if (raw === null || raw === undefined || raw === "") return "";
    var v = Number(raw) / 2; // 왓챠 10점 → 5점
    if (!isFinite(v)) return "";
    return v % 1 === 0 ? String(v) : v.toFixed(1);
  }

  function rowFromApi(entry, typeLabel, comments) {
    var content = entry.content || {};
    var action = entry.user_content_action || {};
    var code = content.code || action.content_code || "";
    var comment = comments[code] || null;
    var commentAction = (comment && comment.user_content_action) || {};
    var names =
      (comment && comment.content && comment.content.director_names) ||
      content.director_names ||
      [];
    var watchedAt =
      action.watched_at ||
      commentAction.watched_at ||
      (comment && comment.watched_at) ||
      "";
    return {
      id: code,
      url: "https://pedia.watcha.com/ko-KR/contents/" + code,
      title: content.title || "",
      type: typeLabel,
      year: content.year || "",
      directors: names.filter(Boolean).join(","),
      watchedAt: watchedAt ? String(watchedAt).slice(0, 10) : "",
      rating: formatRating(action.rating),
      review: comment ? String(comment.text || "").trim() : "",
      spoiler: comment ? (comment.spoiler ? "true" : "false") : "",
    };
  }

  async function collectType(userId, t) {
    var base = "/api/users/" + userId + "/contents/" + t.path;
    var ratings = await fetchPaged(
      base + "/ratings?order=recent&page=1&size=" + PAGE_SIZE,
      t.label + " 평가"
    );
    var comments = {};
    try {
      var list = await fetchPaged(
        base + "/comments?order=recent&page=1&size=" + PAGE_SIZE,
        t.label + " 리뷰"
      );
      list.forEach(function (c) {
        var code = c.content_code || (c.content && c.content.code);
        if (code) comments[code] = c;
      });
    } catch (e) {
      // 리뷰를 못 받아도 평점 CSV 는 만든다
      console.warn("watchapedia comments failed: " + t.path, e);
    }
    return ratings.map(function (entry) {
      return rowFromApi(entry, t.type, comments);
    });
  }

  function parseRatingText(text) {
    if (!text) return null;
    var m = text.match(/(\d+(?:\.\d+)?)\s*\/\s*5/);
    if (m) return Math.min(5, +m[1]);
    m = text.match(/(\d+(?:\.\d+)?)\s*점/);
    if (m) return Math.min(5, +m[1]);
    m = text.match(/별점\s*(\d+(?:\.\d+)?)/);
    if (m) return Math.min(5, +m[1]);
    return null;
  }

  async function scrollCollect(maxRounds) {
    var seen = {};
    var items = [];
    var prevH = 0;
    for (var round = 0; round < maxRounds; round++) {
      document.querySelectorAll('a[href*="/contents/"]').forEach(function (a) {
        var hm = a.href.match(/\/contents\/([^/?#]+)/);
        if (!hm || seen[hm[1]]) return;
        var card =
          a.closest("article") ||
          a.closest("li") ||
          a.closest('[class*="card" i]') ||
          a.closest('[class*="Card"]') ||
          (a.parentElement && a.parentElement.parentElement);
        var title = (a.getAttribute("title") || a.textContent || "").trim();
        if (!title || title.length < 2) return;
        var blob = card ? card.innerText || "" : "";
        var rating = parseRatingText(blob);
        seen[hm[1]] = true;
        items.push({
          id: hm[1],
          url: "https://pedia.watcha.com/ko-KR/contents/" + hm[1],
          title: title.split("\n")[0].slice(0, 200),
          type: "MOVIE",
          year: "",
          directors: "",
          watchedAt: "",
          rating: rating || "",
          review: "",
          spoiler: "",
        });
      });
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(800);
      if (document.body.scrollHeight === prevH) break;
      prevH = document.body.scrollHeight;
    }
    return items;
  }

  function csvCell(value) {
    return '"' + String(value === null || value === undefined ? "" : value).replace(/"/g, '""') + '"';
  }

  function downloadCsv(filename, rows) {
    var header =
      "ID,URL,Title,Type,Year,Directors,WatchedAt,Rating,Review,Spoiler";
    var body = rows
      .map(function (r) {
        return [
          r.id,
          r.url,
          r.title,
          r.type,
          r.year,
          r.directors,
          r.watchedAt,
          r.rating,
          r.review,
          r.spoiler,
        ]
          .map(csvCell)
          .join(",");
      })
      .join("\n");
    var blob = new Blob(["\ufeff" + header + "\n" + body + "\n"], {
      type: "text/csv;charset=utf-8",
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  var userId = userIdFromPage();
  if (!userId) {
    alert(
      "프로필 URL이 아닙니다.\n예: pedia.watcha.com/…/users/내아이디 평가 탭에서 다시 실행하세요."
    );
    return;
  }

  bar = document.createElement("div");
  bar.style.cssText =
    "position:fixed;top:0;left:0;right:0;z-index:99999;padding:12px 16px;background:#1a1a2e;color:#fff;font:14px sans-serif;";
  bar.textContent = "왓챠보내기 v2…";
  document.body.appendChild(bar);

  var rows = [];
  try {
    for (var ti = 0; ti < TYPES.length; ti++) {
      var part = await collectType(userId, TYPES[ti]);
      rows = rows.concat(part);
    }
  } catch (err) {
    console.warn("API export failed", err);
    if (err.status === 403) {
      setBar("API 403 → 페이지에서 보이는 평가만 수집합니다 (스크롤 중)…");
      alert(
        "왓챠 API가 403으로 막혀 있습니다.\n" +
          "지금 보이는 평가 카드만 모읍니다. 목록 끝까지 스크롤한 뒤 기다려 주세요.\n" +
          "(전체 평가는 일부만 들어갈 수 있습니다)"
      );
      rows = await scrollCollect(40);
    } else {
      document.body.removeChild(bar);
      alert("보내기 실패: " + (err.message || err));
      return;
    }
  }

  document.body.removeChild(bar);

  var seen = {};
  rows = rows.filter(function (r) {
    if (!r.id || seen[r.id]) return false;
    seen[r.id] = true;
    return true;
  });

  if (!rows.length) {
    alert("가져올 평가를 찾지 못했습니다. 평가 탭에서 스크롤 후 다시 시도하세요.");
    return;
  }

  var count = {};
  rows.forEach(function (r) {
    count[r.type] = (count[r.type] || 0) + 1;
  });
  var summary = TYPES.map(function (t) {
    return t.label + " " + (count[t.type] || 0);
  }).join(" · ");

  downloadCsv(userId + "-watcha.csv", rows);
  alert(
    rows.length +
      "건 CSV 저장했습니다. (" +
      summary +
      ")\n너는몇점? → 가져오기 → 왓챠 CSV 가져오기"
  );
})();
