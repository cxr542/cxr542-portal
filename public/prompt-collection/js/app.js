(function () {
  "use strict";

  var SIDEBAR_COLLAPSED_KEY = "prompt-collection-sidebar-collapsed";
  var BACKUP_REMINDER_KEY = "prompt-collection-last-export-at";
  var BACKUP_NUDGE_DAYS = 14;
  var renderSeq = 0;
  var state = {
    view: "list",
    search: "",
    tag: "",
    sort: "recent",
    editId: null,
    isNew: false,
    draft: null,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function previewBody(body) {
    var t = (body || "").replace(/\s+/g, " ").trim();
    return t.length > 140 ? t.slice(0, 140) + "…" : t;
  }

  function filterPrompts(prompts) {
    return prompts.filter(function (p) {
      if (state.tag && !PromptCollectionDb.normalizeTags(p.tags).includes(state.tag)) return false;
      if (state.search) {
        var q = state.search.toLowerCase();
        return (
          (p.title || "").toLowerCase().indexOf(q) >= 0 ||
          (p.body || "").toLowerCase().indexOf(q) >= 0
        );
      }
      return true;
    });
  }

  function resetListFilters() {
    state.search = "";
    state.tag = "";
    var searchEl = $("search");
    if (searchEl) searchEl.value = "";
  }

  function updateNavCounts(prompts) {
    var pinned = 0;
    prompts.forEach(function (p) {
      if (p.pinned) pinned += 1;
    });
    var allEl = $("nav-count-all");
    var pinnedEl = $("nav-count-pinned");
    if (allEl) {
      allEl.textContent = String(prompts.length);
      allEl.title = prompts.length ? "전체 " + prompts.length + "건" : "저장된 프롬프트 없음";
    }
    if (pinnedEl) pinnedEl.textContent = String(pinned);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        document.body.removeChild(ta);
        resolve();
      } catch (e) {
        document.body.removeChild(ta);
        reject(e);
      }
    });
  }

  function renderTagFilters(prompts) {
    var filters = $("tag-filters");
    var tags = Array.from(new Set(prompts.flatMap(function (prompt) {
      return PromptCollectionDb.normalizeTags(prompt.tags);
    }))).sort(function (a, b) {
      return a.localeCompare(b, "ko");
    });

    if (!tags.includes(state.tag)) state.tag = "";
    var items = tags.length ? [""].concat(tags) : [];
    var previousItems = Array.from(filters.children, function (button) {
      return button.dataset.tag;
    });
    if (JSON.stringify(items) !== JSON.stringify(previousItems)) {
      filters.replaceChildren(...items.map(function (tag) {
        var button = document.createElement("button");
        button.type = "button";
        button.dataset.tag = tag;
        button.textContent = tag || "전체";
        return button;
      }));
    }
    filters.hidden = !items.length;
    Array.from(filters.children).forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.tag === state.tag));
    });
  }

  function cardHtml(p) {
    var id = escapeHtml(p.id);
    var title = escapeHtml(p.title);
    var tags = PromptCollectionDb.normalizeTags(p.tags).map(function (tag) {
      return '<span class="prompt-card__tag">' + escapeHtml(tag) + '</span>';
    }).join("");
    return (
      '<article class="prompt-card" data-id="' + id + '">' +
      '<header class="prompt-card__head"><h3>' +
      '<button type="button" class="prompt-card__title" title="프롬프트 편집">' + title + '</button>' +
      '</h3>' + (p.pinned ? '<span class="prompt-card__pin">고정</span>' : '') + '</header>' +
      '<p class="prompt-card__preview">' + escapeHtml(previewBody(p.body)) + '</p>' +
      '<footer class="prompt-card__footer"><div class="prompt-card__tags">' + tags + '</div>' +
      '<button type="button" class="btn-copy-inline" data-copy-id="' + id +
      '" aria-label="복사 ' + title + '">복사</button></footer></article>'
    );
  }

  function renderList(prompts) {
    var candidates = state.view === "pinned"
      ? prompts.filter(function (prompt) { return prompt.pinned; })
      : prompts;
    renderTagFilters(candidates);
    var filtered = filterPrompts(candidates).sort(function (a, b) {
      return state.sort === "title"
        ? a.title.localeCompare(b.title, "ko")
        : (b.updatedAt || "").localeCompare(a.updatedAt || "");
    });
    var pins = state.view === "list" && !state.search && !state.tag
      ? filtered.filter(function (prompt) { return prompt.pinned; }).slice(0, 2)
      : [];

    $("pinned-section").hidden = !pins.length;
    $("pinned-cards").innerHTML = pins.map(cardHtml).join("");
    $("list-heading").textContent = state.view === "pinned" ? "고정함" : "전체 프롬프트";
    $("list-status").textContent = filtered.length
      ? filtered.length + "개"
      : state.search || state.tag
        ? "검색 조건에 맞는 프롬프트가 없어요."
        : state.view === "pinned"
          ? "고정한 프롬프트가 없어요."
          : "저장한 프롬프트가 없어요. 새 프롬프트를 추가해 보세요.";
    $("prompt-cards").innerHTML = filtered.map(cardHtml).join("");

    $("library").querySelectorAll(".prompt-card").forEach(function (card) {
      card.onclick = function (event) {
        if (event.target.closest(".btn-copy-inline")) return;
        state.editId = card.dataset.id;
        state.isNew = false;
        state.draft = null;
        state.view = "edit";
        render();
      };
    });

    $("library").querySelectorAll(".btn-copy-inline").forEach(function (btn) {
      btn.onclick = function (e) {
        e.stopPropagation();
        var id = btn.getAttribute("data-copy-id");
        PromptCollectionDb.getPrompt(id).then(function (p) {
          if (!p || !p.body) {
            window.alert("복사할 본문이 없습니다.");
            return;
          }
          copyText(p.body).then(
            function () {
              btn.textContent = "복사됨";
              setTimeout(function () {
                btn.textContent = "복사";
              }, 1500);
            },
            function () {
              window.alert("복사에 실패했습니다. 편집 화면에서 직접 선택해 복사하세요.");
            }
          );
        });
      };
    });
  }

  function renderEditForm() {
    var d = state.draft;
    if (!d) {
      $("content").innerHTML = '<p class="empty">편집할 프롬프트를 찾을 수 없습니다.</p>';
      return;
    }
    $("content").innerHTML =
      '<div class="sketch-form">' +
      "<h2>" +
      (state.isNew ? "✨ 새 프롬프트" : escapeHtml(d.title)) +
      "</h2>" +
      '<label class="field-label" for="f-title">제목</label>' +
      '<input class="field-input" id="f-title" type="text" value="' +
      escapeHtml(d.title || "") +
      '" placeholder="예: 코드 리뷰 요청" />' +
      '<label class="field-label" for="f-body">프롬프트 본문</label>' +
      '<textarea class="sketch-body" id="f-body" placeholder="AI·업무에 붙여 넣을 전체 문구">' +
      escapeHtml(d.body || "") +
      "</textarea>" +
      '<label class="field-label" for="f-tags">태그</label>' +
      '<input class="field-input" id="f-tags" type="text" value="' +
      escapeHtml(PromptCollectionDb.normalizeTags(d.tags).join(", ")) +
      '" placeholder="예: 업무, 글쓰기" />' +
      '<label class="field-label"><input type="checkbox" id="f-pinned"' +
      (d.pinned ? " checked" : "") +
      " /> 고정</label>" +
      '<div class="form-actions">' +
      '<button type="button" class="btn btn--primary" id="btn-save">저장</button>' +
      '<button type="button" class="btn" id="btn-copy-body">본문 복사</button>' +
      '<button type="button" class="btn" id="btn-back">목록</button>' +
      (!state.isNew
        ? '<button type="button" class="btn btn--danger" id="btn-delete">삭제</button>'
        : "") +
      "</div></div>";

    $("btn-save").onclick = function () {
      if (this.disabled) return; this.disabled = true;
      Promise.resolve(saveEdit()).catch(function(err){window.alert(err.message);}).finally(function(){var b=$("btn-save");if(b)b.disabled=false;});
    };
    $("btn-back").onclick = function () {
      state.view = "list";
      render();
    };
    var copyBtn = $("btn-copy-body");
    if (copyBtn) {
      copyBtn.onclick = function () {
        syncDraftFromForm();
        var body = (state.draft.body || "").trim();
        if (!body) {
          window.alert("복사할 본문을 입력하세요.");
          return;
        }
        copyText(body).then(
          function () {
            copyBtn.textContent = "복사됨";
            setTimeout(function () {
              copyBtn.textContent = "본문 복사";
            }, 1500);
          },
          function () {
            window.alert("복사에 실패했습니다.");
          }
        );
      };
    }
    var del = $("btn-delete");
    if (del) {
      del.onclick = function () {
        if (!window.confirm("이 프롬프트를 삭제할까요?")) return;
        PromptCollectionDb.deletePrompt(state.editId, state.draft.version).then(function () {
          state.view = "list";
          render();
        }).catch(function(err){window.alert(err.message);});
      };
    }
  }

  function syncDraftFromForm() {
    var t = $("f-title");
    var b = $("f-body");
    var p = $("f-pinned");
    var tags = $("f-tags");
    if (t) state.draft.title = t.value;
    if (b) state.draft.body = b.value;
    if (p) state.draft.pinned = p.checked;
    if (tags && tags.value !== PromptCollectionDb.normalizeTags(state.draft.tags).join(", ")) {
      state.draft.tags = PromptCollectionDb.normalizeTags(tags.value.split(","));
    }
  }

  function saveEdit() {
    syncDraftFromForm();
    if (!state.draft.title.trim()) {
      window.alert("제목을 입력하세요.");
      return;
    }
    var now = new Date().toISOString();
    if (state.isNew && !state.draft.request_id) state.draft.request_id = crypto.randomUUID();
    var save = function (id) {
      var item = Object.assign({}, state.draft, {
        id: id,
        title: state.draft.title.trim(),
        body: state.draft.body || "",
        updatedAt: now,
      });
      if (state.isNew) item.createdAt = now;
      return PromptCollectionDb.putPrompt(item).then(function () {
        state.editId = item.id;
        state.isNew = false;
        state.view = "list";
        render();
        if (window.ProjectShell && typeof ProjectShell.notifyTaskDone === "function") {
          ProjectShell.notifyTaskDone({
            module: "프롬프트 모음",
            action: "프롬프트 저장 완료",
            title: item.title,
          });
        }
      });
    };
    if (state.isNew) {
      return PromptCollectionDb.listPrompts().then(function (list) {
        var ids = {};
        list.forEach(function (p) {
          ids[p.id] = true;
        });
        return save(PromptCollectionDb.slugFromTitle(state.draft.title, ids));
      });
    }
    return save(state.draft.id);
  }

  function loadEdit(seq) {
    if (state.isNew) {
      state.draft = { id: "", title: "", body: "", pinned: false };
      renderEditForm();
      return;
    }
    PromptCollectionDb.getPrompt(state.editId)
      .then(function (p) {
        if (seq !== renderSeq) return;
        if (!p) {
          $("content").innerHTML =
            '<p class="empty">프롬프트를 찾을 수 없습니다. 목록으로 돌아갑니다.</p>';
          state.view = "list";
          state.editId = null;
          setTimeout(render, 1200);
          return;
        }
        state.draft = Object.assign({}, p);
        renderEditForm();
      })
      .catch(function (err) {
        if (seq !== renderSeq) return;
        console.error(err);
        $("content").innerHTML =
          '<p class="empty">불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.</p>';
      });
  }

  function render() {
    var seq = ++renderSeq;
    if (window.ProjectShell) {
      ProjectShell.setActiveView(state.view);
    }
    PromptCollectionDb.listPrompts()
      .then(function (prompts) {
        if (seq !== renderSeq) return;
        try {
          updateNavCounts(prompts);
          $("library").hidden = state.view === "edit";
          $("content").hidden = state.view !== "edit";
          if (state.view === "edit") {
            if (!state.draft && !state.isNew) loadEdit(seq);
            else renderEditForm();
            return;
          }
          renderList(prompts);
        } catch (err) {
          console.error(err);
          $("library").hidden = true;
          $("content").hidden = false;
          $("content").innerHTML =
            '<p class="empty">목록을 표시하는 중 오류가 났습니다.</p>';
        }
      })
      .catch(function (err) {
        if (seq !== renderSeq) return;
        console.error(err);
        $("library").hidden = true;
        $("content").hidden = false;
        $("content").innerHTML =
          '<p class="empty">저장소에서 목록을 읽지 못했습니다. 다른 탭을 닫고 새로고침해 주세요.</p>';
      });
  }

  function exportJson() {
    PromptCollectionDb.listPrompts().then(function (prompts) {
      var payload = PromptCollectionDb.exportPayload(prompts);
      var blob = new Blob([JSON.stringify(payload, null, 2) + "\n"], {
        type: "application/json",
      });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download =
        "prompt-collection-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      URL.revokeObjectURL(url);
      recordExportBackup();
    });
  }

  function importJson(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!Array.isArray(data.prompts)) throw new Error('invalid');
        if (!window.confirm(data.prompts.length + '건을 가져올까요? 원본 JSON을 보관하세요. 기존 항목은 삭제하거나 덮어쓰지 않습니다.')) return;
        PromptCollectionDb.importPayload(data, false).then(function () {
          resetListFilters();
          state.view = "list";
          render();
        }).catch(function(err){window.alert(err.message);});
      } catch (err) {
        window.alert("JSON 형식이 올바르지 않습니다.");
      }
    };
    reader.readAsText(file);
  }

  function newPrompt() {
    state.isNew = true;
    state.editId = null;
    state.draft = { id: "", title: "", body: "", pinned: false };
    state.view = "edit";
    render();
  }

  function bindUi() {
    window.addEventListener("focus", function () {
      if (state.view !== "edit") render();
    });
    if (window.ProjectShell) {
      ProjectShell.init({
        storageKey: SIDEBAR_COLLAPSED_KEY,
        shellId: "app-shell",
        railToggleId: "sidebar-toggle",
        toolbarToggleId: "sidebar-toggle-toolbar",
      });
      ProjectShell.initBranding({
        storageKey: "prompt-collection-branding",
        defaults: {
          title: "프롬프트 모음",
          tagline: "Keep에 두던 프롬프트를 제목·본문으로 정리",
        },
        titleSuffix: "",
      });
    }
    document.querySelectorAll(".nav-item[data-view]").forEach(function (btn) {
      btn.onclick = function () {
        var next = btn.getAttribute("data-view");
        if (next === "edit") {
          newPrompt();
          return;
        }
        resetListFilters();
        state.view = next;
        render();
      };
    });
    var searchEl = $("search");
    if (searchEl) {
      searchEl.oninput = function (e) {
        state.search = e.target.value.trim();
        if (state.view === "list" || state.view === "pinned") render();
      };
    }
    $("tag-filters").onclick = function (event) {
      var button = event.target.closest("button[data-tag]");
      if (!button) return;
      state.tag = button.dataset.tag;
      render();
    };
    $("sort").onchange = function (event) {
      state.sort = event.target.value;
      render();
    };
    $("btn-pinned").onclick = function () {
      resetListFilters();
      state.view = "pinned";
      render();
      $("search").focus();
    };
    $("btn-import").onclick = function () {
      $("import-file").click();
    };
    $("btn-new").onclick = newPrompt;
    $("btn-export").onclick = exportJson;
    $("import-file").onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) importJson(f);
      e.target.value = "";
    };
  }

  function recordExportBackup() {
    try {
      globalThis.PortalStorage.setItem(BACKUP_REMINDER_KEY, new Date().toISOString());
    } catch (e) {}
    updateStorageBanner();
  }

  function isProdHost() {
    return (
      location.protocol !== "file:" &&
      (location.hostname === "cxr542.github.io" ||
        location.hostname.endsWith(".github.io") ||
        location.hostname.endsWith(".vercel.app"))
    );
  }

  function backupNudgeText() {
    if (!isProdHost()) return "";
    try {
      var raw = globalThis.PortalStorage.getItem(BACKUP_REMINDER_KEY);
      if (!raw) return " · 💾 JSON 백업 권장";
      var days = (Date.now() - new Date(raw).getTime()) / 86400000;
      if (days >= BACKUP_NUDGE_DAYS) {
        return " · 💾 백업 " + Math.floor(days) + "일 경과";
      }
    } catch (e) {}
    return "";
  }

  function updateStorageBanner() {
    var meta = document.querySelector(".app-banner__meta, .app-banner .storage-hint");
    if (meta) meta.textContent = "Supabase · 계정별 저장 · JSON 백업 가능";
  }

  function showInitError(err) {
    console.error(err);
    var msg = (err && err.message) || String(err);
    var hint =
      "데이터를 저장할 수 없습니다. Supabase 로그인과 네트워크 연결을 확인해 주세요.";
    if (location.protocol === "file:") {
      hint = "npm run dev 또는 배포 URL로 열어 주세요.";
    }
    $("content").innerHTML =
      '<p class="empty">' +
      escapeHtml(hint) +
      (msg ? "<br><small>" + escapeHtml(msg) + "</small>" : "") +
      "</p>";
  }

  PromptCollectionDb.getStorageMode()
    .then(function (mode) {
      updateStorageBanner(mode);
      return PromptCollectionDb.seedIfEmpty();
    })
    .then(function () {
      bindUi();
      render();
    })
    .catch(showInitError);
})();
