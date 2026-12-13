/* ==========================================================
   Fauna AI Quest — Mode Binary (Class Prototype Similarity)
   - 5 kelas target aktif (Mamalia, Aves, Reptil, Amfibi, Pisces)
   - 25 atau 50 foto contoh diberi label Termasuk / Bukan [Target]
   - 2 prototipe (target & not_target) dibentuk dari label siswa
   - 25 foto uji (foto 3) diprediksi & dievaluasi terpisah
   ========================================================== */
(function () {
  'use strict';

  var FD = window.FaunaDataset;
  var FF = window.FaunaFeatures;
  var FS = window.FaunaSimilarity;
  var Training = window.FaunaTraining;

  if (!FD || !FF || !FS) {
    console.error('FaunaDataset, FaunaFeatures, atau FaunaSimilarity belum dimuat.');
    return;
  }

  var CLASS_MAP = FD.getClassMap();
  var MASTER_TESTS = FD.getTestImages(false);

  var state = {
    targetClassId: 'mamalia',
    level: null,
    sessionSamples: [],
    sessionTests: [],
    labels: {},         // imageId -> 'target' | 'not_target'
    teachIndex: 0,
    evaluation: null,   // hasil evaluasi lengkap setelah prediksi selesai
    page: 0,
    busy: false,
    incomingPhoto: null,
    active: false
  };

  function resetSessionData() {
    state.level = null;
    state.sessionSamples = [];
    state.sessionTests = [];
    state.labels = {};
    state.teachIndex = 0;
    state.evaluation = null;
    state.incomingPhoto = null;
  }

  var TEACH_PHOTO_FLIGHT_MS = 500;
  var TEACH_PHOTO_HANDOFF_MS = 220;
  var TEACH_PHOTO_ENTER_MS = 750;
  var scanToken = 0;
  var currentScreen = '';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on', 'show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      t.classList.remove('is-on', 'show');
    }, 2800);
  }

  function targetName() {
    var cls = CLASS_MAP[state.targetClassId];
    return cls ? cls.name : 'Mamalia';
  }

  function updateTargetLabelsUI() {
    var name = targetName();
    var bYes = $('#btn-yes');
    var bNo = $('#btn-no');
    if (bYes) bYes.textContent = name;
    if (bNo) bNo.textContent = 'Bukan ' + name;

    var tYes = $('#s-recap .tab.is-yes');
    var tNo = $('#s-recap .tab.is-no');
    if (tYes) tYes.textContent = name;
    if (tNo) tNo.textContent = 'Bukan ' + name;
  }

  /* ---------- Robot Fauna AI (SVG Beranimasi) ---------- */
  function robotSVG(scale) {
    scale = scale || 1;
    return (
      '<svg class="robot" viewBox="0 0 320 310" width="' + (320 * scale) + '" height="' + (310 * scale) + '" aria-label="Fauna AI">' +
      '<ellipse cx="160" cy="288" rx="82" ry="22" fill="#f2f6f9" stroke="#d3dce4" stroke-width="1.5"/>' +
      '<circle cx="36" cy="152" r="22" fill="#6fd3ea"/><circle cx="284" cy="152" r="22" fill="#6fd3ea"/>' +
      '<rect x="26" y="128" width="16" height="50" rx="8" fill="#052540"/>' +
      '<rect x="278" y="128" width="16" height="50" rx="8" fill="#052540"/>' +
      '<path d="M27 92 L31 131" stroke="#9aa9b8" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M293 92 L289 131" stroke="#9aa9b8" stroke-width="5" stroke-linecap="round"/>' +
      '<circle cx="25" cy="86" r="6" fill="#6fd3ea"/><circle cx="295" cy="86" r="6" fill="#6fd3ea"/>' +
      '<path data-head-opening d="M41 89 H279 V255 a20 20 0 0 1 -20 20 H61 a20 20 0 0 1 -20 -20 Z" fill="#e6ebef" stroke="#b3bfcb" stroke-width="1.5"/>' +
      '<rect x="60" y="112" width="201" height="96" rx="48" fill="#052540"/>' +
      '<circle cx="126" cy="150" r="11" fill="#6fd3ea"/><circle cx="192" cy="150" r="11" fill="#6fd3ea"/>' +
      '<path d="M144 171 Q160 190 177 171" stroke="#6fd3ea" stroke-width="6" stroke-linecap="round" fill="none"/>' +
      '<text x="160" y="248" text-anchor="middle" font-family="Nunito,system-ui,sans-serif" font-weight="800" font-size="17" fill="#0b2f4e">Fauna.AI</text>' +
      '<g class="dome"><path d="M41 89 A119 64 0 0 1 279 89 Z" fill="#e6ebef" stroke="#b3bfcb" stroke-width="1.5"/></g>' +
      '</svg>'
    );
  }

  function renderRobots() {
    $$('[data-robot]').forEach(function (el) {
      el.innerHTML = robotSVG(parseFloat(el.dataset.scale || 1));
    });
    var teachRobot = $('#teach-robot');
    if (teachRobot) {
      teachRobot.innerHTML = robotSVG(1.2);
    }
  }

  /* ---------- Navigasi Antar Layar Binary ---------- */
  function go(name) {
    scanToken++;
    currentScreen = name;
    window.showFaunaScreen('s-' + name);

    var initMap = {
      pick: initPick,
      teach: initTeach,
      thanks: function () { Training.updateProgress($('#s-thanks'), state.sessionSamples.length, state.level); },
      check: initCheck,
      recap: initRecap,
      predict: initPredict,
      results: initResults
    };
    if (initMap[name]) initMap[name]();
  }

  /* ---------- Layar 2: Pilih Kelas Target (5 Kelas Aktif) ---------- */
  function initPick() {
    state.busy = false;
    state.incomingPhoto = null;
    $$('#group-grid .group-card').forEach(function (c) { c.classList.remove('selected'); });
  }

  function setupPickGrid() {
    var grid = $('#group-grid');
    if (!grid) return;
    grid.innerHTML = FD.CLASSES.map(function (g) {
      return (
        '<button type="button" class="group-card" data-group="' + g.id + '">' +
        '<img src="' + g.img + '" alt="' + g.name + '">' +
        '<h3>' + g.name + '</h3>' +
        '<p>' + g.desc + '</p>' +
        '<div class="ex">' + g.ex + '</div>' +
        '</button>'
      );
    }).join('');

    grid.addEventListener('click', async function (e) {
      var card = e.target.closest('.group-card');
      if (!card || state.busy) return;
      var clsId = card.dataset.group;
      if (!CLASS_MAP[clsId]) return;

      $$('#group-grid .group-card').forEach(function (c) { c.classList.remove('selected'); });
      card.classList.add('selected');

      state.targetClassId = clsId;
      updateTargetLabelsUI();

      state.busy = true;
      var token = scanToken;
      await wait(400);
      if (token !== scanToken) return;
      resetSessionData();
      state.level = 'basic';
      state.sessionSamples = Training.getSamples();
      go('teach');
    });
  }

  /* ---------- Layar 3: Mengajari Fauna ---------- */
  function updateTeachCounter(animate) {
    Training.updateProgress($('#s-teach'), Object.keys(state.labels).length, state.level);
    var cnt = $('#learn-count');
    if (cnt && animate) {
      cnt.classList.remove('bump');
      void cnt.offsetWidth;
      cnt.classList.add('bump');
    }
  }

  function initTeach() {
    if (state.teachIndex >= state.sessionSamples.length) {
      state.teachIndex = state.sessionSamples.length - 1;
    }
    state.busy = false;
    state.incomingPhoto = null;
    state.sessionSamples = Training.restoreSecondRound(state.sessionSamples);
    updateTargetLabelsUI();
    updateTeachCounter();

    var robot = $('#teach-robot .robot');
    if (robot) robot.classList.remove('open');

    var track = $('#teach-track');
    if (track) {
      track.innerHTML = state.sessionSamples.map(function (item) {
        return (
          '<div class="t-card">' +
          '<img src="' + item.src + '" alt="' + item.displayName + '">' +
          '<h3>' + item.displayName + '</h3>' +
          '</div>'
        );
      }).join('');
    }
    layoutTeach();

  }

  function layoutTeach() {
    $$('#teach-track .t-card').forEach(function (c, i) {
      var offset = state.teachIndex - i;
      c.style.setProperty('--card-offset', offset);
      c.classList.toggle('hidden', offset < -1 || offset > 0);
      c.setAttribute('aria-hidden', offset !== 0);
    });
    updateTeachSelection();
  }

  function updateTeachSelection() {
    var currentItem = state.sessionSamples[state.teachIndex];
    var currentLbl = currentItem ? state.labels[currentItem.id] : undefined;
    var bYes = $('#btn-yes'), bNo = $('#btn-no');
    if (bYes) bYes.classList.toggle('is-selected', currentLbl === 'target');
    if (bNo) bNo.classList.toggle('is-selected', currentLbl === 'not_target');
  }

  function labelCurrent(isTarget) {
    if (currentScreen !== 'teach') return;
    var incoming = state.incomingPhoto;
    if (state.busy && (!incoming || incoming.labeled)) return;
    var item = state.sessionSamples[state.teachIndex];
    if (!item) return;

    if (item.order === 2 && state.level === 'basic') {
      state.level = 'complete';
      state.evaluation = null;
    }
    state.labels[item.id] = isTarget ? 'target' : 'not_target';
    updateTeachSelection();
    updateTeachCounter(true);

    if (incoming) {
      incoming.labeled = true;
      return;
    }
    advanceTeach();
  }

  function flyTeachPhoto(card, opening) {
    var photo = card.getBoundingClientRect();
    var head = opening.getBoundingClientRect();
    var start = getComputedStyle(card).transform;
    var matrix = new DOMMatrix(start);
    var x = matrix.e + head.left + head.width / 2 - (photo.left + photo.width / 2);
    var y = matrix.f + head.top - (photo.top + photo.height / 2);

    card.classList.add('fly');
    card.animate([
      { transform: start, opacity: 1 },
      { opacity: 1, offset: 0.65 },
      { transform: 'translate(' + x + 'px, ' + y + 'px) scale(0.12)', opacity: 0 }
    ], { duration: TEACH_PHOTO_FLIGHT_MS, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });
  }

  async function advanceTeach() {
    var token = scanToken;
    state.busy = true;

    var cards = $$('#teach-track .t-card');
    var card = cards[state.teachIndex];
    var robot = $('#teach-robot .robot');
    var opening = $('#teach-robot [data-head-opening]');
    var animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (robot) robot.classList.add('open');
    if (animate && card && opening) flyTeachPhoto(card, opening);

    // Mulai menggeser foto berikutnya sebelum foto yang dilabeli selesai bergerak.
    if (animate) await wait(TEACH_PHOTO_HANDOFF_MS);
    if (token !== scanToken) return;

    var nextCard = cards[state.teachIndex + 1];
    var incoming = nextCard ? { labeled: false } : null;
    if (nextCard) nextCard.classList.add('is-entering');
    state.teachIndex++;
    state.incomingPhoto = incoming;
    layoutTeach();

    if (animate) await wait(nextCard ? TEACH_PHOTO_ENTER_MS : TEACH_PHOTO_FLIGHT_MS - TEACH_PHOTO_HANDOFF_MS);
    if (token !== scanToken) return;
    if (card) card.classList.remove('fly');
    state.incomingPhoto = null;
    if (nextCard) nextCard.classList.remove('is-entering');
    if (incoming && incoming.labeled) {
      advanceTeach();
      return;
    }
    if (robot) robot.classList.remove('open');

    if (state.teachIndex >= state.sessionSamples.length) {
      if (!Training.isComplete(state.sessionSamples, state.labels)) {
        state.teachIndex = state.sessionSamples.findIndex(function (s) { return !state.labels[s.id]; });
        layoutTeach();
        state.busy = false;
        return;
      }
      await wait(300);
      if (token !== scanToken) return;
      state.busy = false;
      go('thanks');
      return;
    }
    state.busy = false;
  }

  /* ---------- Pemindai / Scanner (Layar 4 & 6) ---------- */
  var ICON_OK = '<svg viewBox="0 0 24 24" width="50" height="50" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var ICON_BAD = '<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="#fff" stroke-width="3.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  async function runScan(screenId, nextScreen, items, verdictFn, captionFn, stepDelayMs, isTargetFn) {
    var root = $('#' + screenId);
    if (!root) return;
    var track = $('.scan-track', root);
    var beam = $('.beam', root);
    var frame = $('.verdict-frame', root);
    var icon = $('.verdict-icon', root);
    var cap = $('.verdict-cap', root);
    var token = ++scanToken;
    var dwell = stepDelayMs || 1100;

    if (!track) return;
    track.innerHTML = items.map(function (it) {
      return '<div class="scan-card"><img src="' + it.src + '" alt="' + it.displayName + '"></div>';
    }).join('');
    var cards = $$('.scan-card', track);

    var place = function (cur) {
      cards.forEach(function (c, k) {
        var offset = cur - k;
        c.style.setProperty('--scan-offset', offset);
        c.classList.toggle('is-active', offset === 0);
        c.classList.toggle('hidden', offset < -1 || offset > 1);
      });
    };

    var clear = function () {
      if (beam) beam.className = 'beam';
      if (frame) frame.className = 'verdict-frame';
      if (icon) { icon.className = 'verdict-icon'; icon.innerHTML = ''; }
      if (cap) cap.className = 'verdict-cap';
    };

    clear();
    cards.forEach(function (c) { c.style.transition = 'none'; });
    place(-1);
    void track.offsetWidth;
    cards.forEach(function (c) { c.style.transition = ''; });
    await wait(280);

    for (var i = 0; i < items.length; i++) {
      if (token !== scanToken) return;
      place(i);
      await wait(450);
      if (token !== scanToken) return;

      var ok = verdictFn(items[i]);
      var isTarget = isTargetFn(items[i]);
      var scanColorClass = 'neutral';
      if (isTarget !== null) scanColorClass = isTarget ? 'ok' : 'bad';
      if (beam) beam.classList.add(scanColorClass);
      await wait(180);
      if (token !== scanToken) return;
      if (frame) frame.classList.add(scanColorClass);
      if (icon) {
        icon.classList.add(ok ? 'ok' : 'bad');
        icon.innerHTML = ok ? ICON_OK : ICON_BAD;
      }
      if (captionFn && cap) {
        cap.textContent = captionFn(items[i]);
        cap.classList.add('show');
      }
      await wait(dwell);
      if (token !== scanToken) return;
      clear();
      await wait(100);
    }

    if (token !== scanToken) return;
    place(items.length);
    await wait(450);
    if (token === scanToken) go(nextScreen);
  }

  /* ---------- Layar 4: Fauna Memeriksa Foto Contoh ---------- */
  function initCheck() {
    var name = targetName();
    var classBySampleId = new Map(FD.getSampleImages(true, state.level).map(function (it) {
      return [it.id, it.classId];
    }));
    runScan(
      's-check',
      'recap',
      state.sessionSamples,
      function (it) {
        var expected = classBySampleId.get(it.id) === state.targetClassId ? 'target' : 'not_target';
        return state.labels[it.id] === expected;
      },
      function (it) {
        var lbl = state.labels[it.id] === 'target' ? name : 'Bukan ' + name;
        return it.displayName + ': ' + lbl;
      },
      750,
      function (it) { return state.labels[it.id] === 'target'; }
    );
  }

  /* ---------- Layar 5: Rekap Data Pelabelan ---------- */
  function initRecap() {
    updateTargetLabelsUI();
    setTab('yes');
  }

  function setTab(tab) {
    $$('#s-recap .tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.tab === tab);
    });
    var want = tab === 'yes' ? 'target' : 'not_target';
    var items = state.sessionSamples.filter(function (it) {
      return state.labels[it.id] === want;
    });
    var grid = $('#thumb-grid');
    if (!grid) return;

    if (!items.length) {
      grid.innerHTML = '<div class="empty-msg">Belum ada contoh di kelompok ini.</div>';
      return;
    }
    grid.innerHTML = items.map(function (it, i) {
      return (
        '<div class="thumb" style="animation-delay:' + Math.min(i * 20, 400) + 'ms" title="' + it.displayName + '">' +
        '<img src="' + it.src + '" alt="' + it.displayName + '">' +
        '</div>'
      );
    }).join('');
  }

  /* ---------- Prototipe & Prediksi (Tanpa trueClass) ---------- */
  function runBinaryPrediction() {
    if (!Training.isComplete(state.sessionSamples, state.labels)) {
      toast('Labeli semua ' + state.sessionSamples.length + ' gambar contoh terlebih dahulu.');
      return false;
    }

    var built = FS.buildClassPrototypes(
      state.sessionSamples,
      state.labels,
      ['target', 'not_target'],
      function (id) { return FF.get(id); }
    );

    if (built.emptyClasses.length > 0) {
      var name = targetName();
      var missingNames = built.emptyClasses.map(function (c) {
        return c === 'target' ? name : 'Bukan ' + name;
      });
      toast('Kelompok belum punya contoh: ' + missingNames.join(', ') + '. Perbaiki label dulu.');
      return false;
    }

    if (!state.sessionTests.length) {
      state.sessionTests = FD.shuffleCopy(MASTER_TESTS);
    }

    // Prediksi pada 25 foto uji (hanya fitur uji + prototipe, tanpa trueClass)
    var predictionsByTestId = {};
    for (var i = 0; i < state.sessionTests.length; i++) {
      var t = state.sessionTests[i];
      predictionsByTestId[t.id] = FS.predictImage(t.features, built.prototypes);
    }

    // Evaluasi terpisah setelah prediksi selesai
    var testTruthById = new Map(FD.getTestImages(true).map(function (it) {
      return [it.id, it];
    }));
    var testWithTruth = state.sessionTests.map(function (it) { return testTruthById.get(it.id); });
    state.evaluation = FS.evaluateBinary(
      FD.getSampleImages(true, state.level),
      state.labels,
      testWithTruth,
      predictionsByTestId,
      state.targetClassId
    );
    return true;
  }

  /* ---------- Layar 7: Fauna Menebak 25 Foto Uji ---------- */
  function initPredict() {
    if (!runBinaryPrediction()) {
      go('teach');
      return;
    }

    var name = targetName();
    var byId = {};
    state.evaluation.details.forEach(function (d) { byId[d.id] = d; });

    runScan(
      's-predict',
      'results',
      state.sessionTests,
      function (it) { return byId[it.id].correct; },
      function (it) {
        var d = byId[it.id];
        if (d.status !== 'classified') {
          return it.displayName + ': ' + (d.message || 'Belum cukup informasi visual');
        }
        var labelText = d.predictedIsTarget ? name : 'Bukan ' + name;
        var simText = d.similarity !== null ? ' (Kecocokan fitur: ' + Math.round(d.similarity) + '%)' : '';
        return it.displayName + ': ' + labelText + simText;
      },
      1100,
      function (it) { return byId[it.id].predictedIsTarget; }
    );
  }

  /* ---------- Layar 8: Hasil Analisis & Evaluasi Terpisah ---------- */
  var PER_PAGE = 5;

  function fmtPct(v) {
    return v.toFixed(1).replace('.', ',').replace(',0', '') + '%';
  }

  function initResults() {
    if (!state.evaluation && !runBinaryPrediction()) {
      go('teach');
      return;
    }

    var ev = state.evaluation;
    var name = targetName();
    state.page = 0;

    var btnRetrain = $('#btn-retrain');
    if (btnRetrain) btnRetrain.hidden = ev.accuracy === 100;

    var sub = $('#result-sub');
    if (sub) {
      sub.textContent = Training.describe(state.level) + ' • Target: ' + name + ' • ' + ev.totalTest + ' foto uji.';
    }

    var sv = $('#score-value');
    if (sv) {
      sv.textContent = fmtPct(ev.accuracy);
      sv.className = 'score-value ' + (ev.accuracy >= 75 ? '' : ev.accuracy >= 50 ? 'mid' : 'low');
    }

    var sl = $('#s-results .score-label');
    if (sl) {
      sl.textContent = 'Akurasi Prediksi Fauna • Ketepatan Label Siswa: ' + fmtPct(ev.labelAccuracy) + ' (' + ev.correctSampleLabels + '/' + ev.totalSamples + ')';
    }

    var cOk = $('#chip-ok');
    var cBad = $('#chip-bad');
    if (cOk) cOk.textContent = (ev.tp + ev.tn) + ' Prediksi Benar (TP:' + ev.tp + ', TN:' + ev.tn + ')';
    if (cBad) cBad.textContent = (ev.fp + ev.fn) + ' Salah (FP:' + ev.fp + ', FN:' + ev.fn + ')' + (ev.unclassifiedCount ? ' • ' + ev.unclassifiedCount + ' Unclassified' : '');

    var reasons = $('#reasons');
    if (reasons) {
      reasons.innerHTML =
        '<h4>Evaluasi Mode Binary (' + name + ')</h4>' +
        '<ul>' +
        '<li>Recall Target: <b>' + fmtPct(ev.recallTarget) + '</b> • Specificity: <b>' + fmtPct(ev.specificity) + '</b> • Balanced Accuracy: <b>' + fmtPct(ev.balancedAccuracy) + '</b></li>' +
        '<li>Prototipe "Bukan ' + name + '" menggabungkan 4 kelas berbeda, sehingga fitur non-target saling dirata-ratakan.</li>' +
        '</ul>';
    }

    var targetTotal = ev.details.filter(function (item) { return item.actualIsTarget; }).length;
    var otherTotal = ev.totalTest - targetTotal;
    var targetRate = (100 * ev.tp) / targetTotal;
    var otherRate = (100 * ev.tn) / otherTotal;
    var imbalance = Math.abs(targetRate - otherRate) >= 20
      ? 'Ketepatan Target (' + fmtPct(targetRate) + ') dan Bukan Target (' + fmtPct(otherRate) + ') terpaut setidaknya 20 poin persentase.'
      : '';
    Training.updateLearningNote($('#s-learning-note'), state.level, ev.accuracy, imbalance);
    renderPage();
  }

  function renderPage() {
    var ev = state.evaluation;
    if (!ev) return;
    var name = targetName();
    var pages = Math.ceil(ev.details.length / PER_PAGE);
    var slice = ev.details.slice(state.page * PER_PAGE, state.page * PER_PAGE + PER_PAGE);

    var row = $('#result-row');
    if (row) {
      row.innerHTML = slice.map(function (r) {
        var predLabel = r.status !== 'classified'
          ? 'Unclassified'
          : (r.predictedIsTarget ? name : 'Bukan ' + name);
        var simStr = r.similarity !== null ? ' • ' + Math.round(r.similarity) + '%' : '';
        var tagCls = r.status !== 'classified' ? 'bad' : (r.correct ? 'ok' : 'bad');
        var tagTxt = r.status !== 'classified' ? 'Belum Cukup Info' : (r.correct ? 'Benar' : 'Salah');
        var warn = r.lowMargin ? ' title="Selisih jarak antar prototipe tipis"' : '';

        return (
          '<div class="r-card"' + warn + '>' +
          '<img src="' + r.src + '" alt="' + r.displayName + '">' +
          '<div class="nm">' + r.displayName + '</div>' +
          '<div class="pred-meta">' + predLabel + simStr + '</div>' +
          '<span class="tag ' + tagCls + '">' + tagTxt + '</span>' +
          '</div>'
        );
      }).join('');
    }

    var pager = $('#pager');
    if (pager) {
      var nums = Array.from({ length: pages }, function (_, i) {
        return '<button type="button" data-page="' + i + '" class="' + (i === state.page ? 'cur' : '') + '">' + (i + 1) + '</button>';
      }).join('');
      pager.innerHTML =
        '<button type="button" class="arrow" data-dir="-1" ' + (state.page === 0 ? 'disabled' : '') + ' aria-label="Sebelumnya">‹</button>' +
        nums +
        '<button type="button" class="arrow" data-dir="1" ' + (state.page >= pages - 1 ? 'disabled' : '') + ' aria-label="Berikutnya">›</button>';
    }
  }

  /* ---------- Event Handlers ---------- */
  function finishBasic() {
    if (currentScreen === 'teach' && Training.finishBasic(state)) go('check');
  }

  function offerBasicFinish() {
    return currentScreen === 'teach' && Training.offerBasicFinish(state, finishBasic);
  }

  function setupEvents() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#s-pick [data-go], #s-teach [data-go], #s-thanks [data-go], #s-check [data-go], #s-recap [data-go], #s-predictIntro [data-go], #s-predict [data-go], #s-results [data-go]');
      if (!b || !state.active) return;
      var target = b.dataset.go;
      if (target === 'pick' && offerBasicFinish()) return;
      if (target === 'mode') {
        document.dispatchEvent(new CustomEvent('fauna:exit'));
        window.showFaunaScreen('mode');
        return;
      }
      if (target === 'predict') {
        if (!runBinaryPrediction()) return;
      }
      go(target);
    });

    var bYes = $('#btn-yes'), bNo = $('#btn-no');
    if (bYes) bYes.addEventListener('click', function () { labelCurrent(true); });
    if (bNo) bNo.addEventListener('click', function () { labelCurrent(false); });
    $('#s-finish-basic').addEventListener('click', finishBasic);
    document.addEventListener('fauna:beforeExit', function (event) {
      if (offerBasicFinish()) event.preventDefault();
    });

    document.addEventListener('keydown', function (e) {
      if (!state.active || currentScreen !== 'teach' || e.repeat || $('.fauna-modal:not([hidden])')) return;
      if (e.key === 'ArrowLeft') labelCurrent(true);
      if (e.key === 'ArrowRight') labelCurrent(false);
    });

    $$('#s-recap .tab').forEach(function (t) {
      t.addEventListener('click', function () { setTab(t.dataset.tab); });
    });

    var pager = $('#pager');
    if (pager) {
      pager.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b || b.disabled || !state.evaluation) return;
        if (b.dataset.page !== undefined) state.page = parseInt(b.dataset.page, 10);
        if (b.dataset.dir !== undefined) state.page += parseInt(b.dataset.dir, 10);
        renderPage();
      });
    }

    var btnRetrain = $('#btn-retrain');
    if (btnRetrain) {
      btnRetrain.addEventListener('click', function () {
        state.teachIndex = 0;
        go('teach');
      });
    }

    $('#btn-binary-reward').addEventListener('click', function () {
      if (!state.active || currentScreen !== 'results' || !state.evaluation) return;
      var name = targetName();
      function label(isTarget) { return isTarget ? name : 'Bukan ' + name; }

      window.FaunaReward.show({
        accuracy: state.evaluation.accuracy,
        mode: 'Binary',
        trainingLevel: Training.describe(state.level),
        details: state.evaluation.details,
        predictedLabel: function (row) { return label(row.predictedIsTarget); },
        trueLabel: function (row) { return label(row.actualIsTarget); }
      });
    });

    document.addEventListener('fauna:mode', function (e) {
      if (e.detail && e.detail.mode === 'binary') {
        state.active = true;
        resetSessionData();
        renderRobots();
        go('pick');
      }
    });

    document.addEventListener('fauna:exit', function () {
      scanToken++;
      resetSessionData();
      state.busy = false;
      state.active = false;
      currentScreen = '';
    });
  }

  setupPickGrid();
  setupEvents();
})();
