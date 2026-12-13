/* ==========================================================
   Fauna AI Quest — Mode Kelompokkan (Class Prototype Similarity)
   - 5 kelas vertebrata: Mamalia, Aves, Reptil, Amfibi, Pisces
   - 25 atau 50 foto contoh diberi label ke salah satu dari 5 kelas
   - 5 prototipe kelas dibentuk dari label siswa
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

  var CLASS_IDS = FD.CLASSES.map(function (c) { return c.id; });
  var CLASS_MAP = FD.getClassMap();
  var MASTER_TESTS = FD.getTestImages(false);     // tanpa classId, tidak dimutasi

  var state = {
    level: null,
    sessionSamples: [],
    sessionTests: [],   // urutan acak 25 foto uji untuk sesi aktif
    labels: {},         // imageId -> classId ('mamalia'|'aves'|'reptil'|'amfibi'|'pisces')
    teachIndex: 0,
    teachReady: false,
    evaluation: null,
    page: 0,
    active: false
  };

  function resetSessionData() {
    state.level = null;
    state.sessionSamples = [];
    state.sessionTests = [];
    state.labels = {};
    state.teachIndex = 0;
    state.teachReady = false;
    state.evaluation = null;
  }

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

  function className(cid) {
    return CLASS_MAP[cid] ? CLASS_MAP[cid].name : 'Tidak Diketahui';
  }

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
      '<path d="M41 89 H279 V255 a20 20 0 0 1 -20 20 H61 a20 20 0 0 1 -20 -20 Z" fill="#e6ebef" stroke="#b3bfcb" stroke-width="1.5"/>' +
      '<rect x="60" y="112" width="201" height="96" rx="48" fill="#052540"/>' +
      '<circle cx="126" cy="150" r="11" fill="#6fd3ea"/><circle cx="192" cy="150" r="11" fill="#6fd3ea"/>' +
      '<path d="M144 171 Q160 190 177 171" stroke="#6fd3ea" stroke-width="6" stroke-linecap="round" fill="none"/>' +
      '<text x="160" y="248" text-anchor="middle" font-family="Nunito,system-ui,sans-serif" font-weight="800" font-size="17" fill="#0b2f4e">Fauna.AI</text>' +
      '<g class="dome"><path d="M41 89 A119 64 0 0 1 279 89 Z" fill="#e6ebef" stroke="#b3bfcb" stroke-width="1.5"/></g>' +
      '</svg>'
    );
  }

  function renderRobots() {
    $$('#mc-intro [data-robot], #mc-teach [data-robot], #mc-check [data-robot], #mc-recap [data-robot], #mc-predict [data-robot], .reward-screen [data-robot]').forEach(function (el) {
      el.innerHTML = robotSVG(parseFloat(el.dataset.scale || 1));
    });
  }

  /* ---------- Navigasi Layar Kelompokkan ---------- */
  function go(name) {
    if (!state.active) return;
    scanToken++;
    currentScreen = name;
    window.showFaunaScreen('mc-' + name);

    var initMap = {
      intro: initIntro,
      teach: initTeach,
      thanks: function () { Training.updateProgress($('#mc-thanks'), state.sessionSamples.length, state.level); },
      check: initCheck,
      recap: initRecap,
      predict: initPredict,
      results: initResults
    };
    if (initMap[name]) initMap[name]();
  }

  /* ---------- Layar 2: Intro (Kenali 5 Kelompok) ---------- */
  function initIntro() {
    var grid = $('#mc-group-grid');
    if (!grid || grid.children.length > 0) return;
    grid.innerHTML = FD.CLASSES.map(function (g) {
      return (
        '<div class="group-card">' +
        '<img src="' + g.img + '" alt="' + g.name + '">' +
        '<h3>' + g.name + '</h3>' +
        '<p>' + g.desc + '</p>' +
        '<div class="ex">' + g.ex + '</div>' +
        '</div>'
      );
    }).join('');
  }

  /* ---------- Layar 3: Mengajari Fauna ---------- */
  function nextQuestion() {
    var item = state.sessionSamples[state.teachIndex];
    if (!item || state.labels[item.id] === undefined) {
      toast('Pilih kelompok hewannya dulu ya!');
      return;
    }
    if (state.teachIndex >= state.sessionSamples.length - 1) {
      if (!Training.isComplete(state.sessionSamples, state.labels)) {
        state.teachIndex = state.sessionSamples.findIndex(function (s) { return !state.labels[s.id]; });
        showQuestion(false);
        toast('Masih ada contoh yang belum dilabeli.');
        return;
      }
      go('thanks');
      return;
    }
    state.teachIndex++;
    showQuestion(false);
  }

  function setupChoices() {
    var choices = $('#mc-choices');
    if (!choices || choices.children.length > 0) return;
    choices.innerHTML = FD.CLASSES.map(function (c) {
      return '<button type="button" class="choice" data-c="' + c.id + '">' + c.name + '</button>';
    }).join('');

    choices.addEventListener('click', function (e) {
      var b = e.target.closest('.choice');
      if (!b || currentScreen !== 'teach' || !state.teachReady) return;
      var cid = b.dataset.c;
      var item = state.sessionSamples[state.teachIndex];
      if (!item) return;
      state.teachReady = false;
      if (item.order === 2 && state.level === 'basic') {
        state.level = 'complete';
        state.evaluation = null;
      }
      state.labels[item.id] = cid;
      Training.updateProgress($('#mc-teach'), Object.keys(state.labels).length, state.level);

      $$('#mc-choices .choice').forEach(function (x) { x.classList.toggle('sel', x === b); });

      var token = scanToken;
      setTimeout(function () {
        if (token === scanToken) nextQuestion();
      }, 150);
    });
  }

  function initTeach() {
    if (state.teachIndex >= state.sessionSamples.length) {
      state.teachIndex = state.sessionSamples.length - 1;
    }
    state.sessionSamples = Training.restoreSecondRound(state.sessionSamples);
    setupChoices();
    Training.updateProgress($('#mc-teach'), Object.keys(state.labels).length, state.level);
    showQuestion(true);
  }

  function showQuestion(instant) {
    var item = state.sessionSamples[state.teachIndex];
    var img = $('#mc-q-img');

    var apply = function () {
      if (img && item) {
        img.src = item.src;
        img.alt = item.displayName;
        img.classList.remove('swap');
      }
      $$('#mc-choices .choice').forEach(function (b) {
        b.classList.toggle('sel', Boolean(item && state.labels[item.id] === b.dataset.c));
      });
      state.teachReady = true;
    };

    if (instant) return apply();
    if (img) img.classList.add('swap');
    var token = scanToken;
    setTimeout(function () {
      if (token === scanToken) apply();
    }, 220);
  }

  /* ---------- Pemindai Animasi (Layar 4 & 6) ---------- */
  async function runScan(screenId, nextScreen, items, labelFn, captionFn, dwellMs) {
    var root = $('#' + screenId);
    if (!root) return;
    var track = $('.scan-track', root);
    var chip = $('.class-chip', root);
    var cap = $('.class-cap', root);
    var token = ++scanToken;
    var dwell = dwellMs || 1200;

    if (!track) return;
    track.innerHTML = items.map(function (it) {
      return '<div class="scan-card"><img src="' + it.src + '" alt="' + it.displayName + '"></div>';
    }).join('');

    var cards = $$('.scan-card', track);
    var place = function (cur) {
      cards.forEach(function (c, k) {
        var rel = k - cur;
        c.style.setProperty('--scan-offset', rel);
        c.classList.toggle('is-active', rel === 0);
        c.classList.toggle('hidden', rel > 1 || rel < -2);
      });
    };

    var clear = function () {
      if (chip) chip.classList.remove('show');
      if (cap) cap.classList.remove('show');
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
      await wait(550);
      if (token !== scanToken) return;

      var cText = labelFn(items[i]);
      if (chip) {
        chip.textContent = cText;
        chip.classList.add('show');
      }
      if (cap && captionFn) {
        cap.textContent = captionFn(items[i], cText);
        cap.classList.add('show');
      }

      await wait(dwell);
      if (token !== scanToken) return;
      clear();
      await wait(150);
    }

    if (token === scanToken) go(nextScreen);
  }

  /* ---------- Layar 4: Fauna Memeriksa Foto Contoh ---------- */
  function initCheck() {
    runScan(
      'mc-check',
      'recap',
      state.sessionSamples,
      function (it) { return className(state.labels[it.id]); },
      function (it, cText) {
        return it.displayName + ' kamu labeli sebagai ' + cText + '.';
      },
      750
    );
  }

  /* ---------- Layar 5: Rekap Data Dipelajari (5 Tab) ---------- */
  function initRecap() {
    var tabs = $('#mc-tabs');
    if (tabs && tabs.children.length === 0) {
      tabs.innerHTML = FD.CLASSES.map(function (c, i) {
        return '<button type="button" class="tab ' + (i === 0 ? 'active' : '') + '" data-tab="' + c.id + '">' + c.name + '</button>';
      }).join('');
      tabs.addEventListener('click', function (e) {
        var t = e.target.closest('.tab');
        if (t) setTab(t.dataset.tab);
      });
    }
    setTab(CLASS_IDS[0]);
  }

  function setTab(cid) {
    $$('#mc-tabs .tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.tab === cid);
    });
    var items = state.sessionSamples.filter(function (it) { return state.labels[it.id] === cid; });
    var grid = $('#mc-thumb-grid');
    if (!grid) return;

    if (!items.length) {
      grid.innerHTML = '<div class="empty-msg">Belum ada contoh di kelompok ini.</div>';
      return;
    }

    grid.innerHTML = items.map(function (it, i) {
      return (
        '<div class="thumb" style="animation-delay:' + Math.min(i * 25, 400) + 'ms" title="' + it.displayName + '">' +
        '<img src="' + it.src + '" alt="' + it.displayName + '">' +
        '</div>'
      );
    }).join('');
  }

  /* ---------- Prototipe & Prediksi 5 Kelas (Tanpa trueClass) ---------- */
  function runMulticlassPrediction() {
    if (!Training.isComplete(state.sessionSamples, state.labels)) {
      toast('Labeli semua ' + state.sessionSamples.length + ' gambar contoh terlebih dahulu.');
      return false;
    }

    var built = FS.buildClassPrototypes(
      state.sessionSamples,
      state.labels,
      CLASS_IDS,
      function (id) { return FF.get(id); }
    );

    if (built.emptyClasses.length > 0) {
      var missingNames = built.emptyClasses.map(className);
      toast('Kelas berikut belum memiliki contoh berlabel: ' + missingNames.join(', ') + '.');
      return false;
    }

    // Acak urutan 25 foto uji secara terpisah setelah prototipe terbentuk (sekali per sesi)
    if (state.sessionTests.length !== MASTER_TESTS.length) {
      state.sessionTests = FD.shuffleCopy(MASTER_TESTS);
    }

    var predictionsByTestId = {};
    for (var i = 0; i < state.sessionTests.length; i++) {
      var t = state.sessionTests[i];
      predictionsByTestId[t.id] = FS.predictImage(t.features, built.prototypes);
    }

    var sampleWithTruth = FD.getSampleImages(true, state.level);
    var testWithTruth = FD.getTestImages(true);
    state.evaluation = FS.evaluateMulticlass(
      sampleWithTruth,
      state.labels,
      testWithTruth,
      predictionsByTestId,
      CLASS_IDS
    );
    return true;
  }

  /* ---------- Layar 7: Fauna Menebak 25 Foto Uji ---------- */
  function initPredict() {
    if (!runMulticlassPrediction()) {
      go('teach');
      return;
    }

    var byId = {};
    state.evaluation.details.forEach(function (d) { byId[d.id] = d; });

    runScan(
      'mc-predict',
      'results',
      state.sessionTests,
      function (it) {
        var d = byId[it.id];
        return d.status === 'classified' ? className(d.predictedClass) : 'Belum Cukup Info';
      },
      function (it, cText) {
        var d = byId[it.id];
        if (d.status !== 'classified') {
          return it.displayName + ': ' + (d.message || 'Informasi visual belum cukup');
        }
        var simText = d.similarity !== null ? ' (Kecocokan fitur: ' + Math.round(d.similarity) + '%)' : '';
        return it.displayName + ' diprediksi sebagai ' + cText + simText;
      },
      1200
    );
  }

  /* ---------- Layar 8: Hasil Analisis & Akurasi Terpisah ---------- */
  var PER_PAGE = 5;

  function fmtPct(v) {
    return v.toFixed(1).replace('.', ',').replace(',0', '') + '%';
  }

  function initResults() {
    if (!state.evaluation && !runMulticlassPrediction()) {
      go('teach');
      return;
    }

    var ev = state.evaluation;
    state.page = 0;

    var btnRetrain = $('#mc-btn-retrain');
    if (btnRetrain) btnRetrain.hidden = ev.predictionAccuracy === 100;

    var sub = $('#mc-result-sub');
    if (sub) {
      sub.textContent = Training.describe(state.level) + ' • ' + ev.totalTest + ' foto uji.';
    }

    var sv = $('#mc-score-value');
    if (sv) {
      sv.textContent = fmtPct(ev.predictionAccuracy);
      sv.className = 'score-value ' + (ev.predictionAccuracy >= 75 ? '' : ev.predictionAccuracy >= 50 ? 'mid' : 'low');
    }

    var sl = $('#mc-results .score-label');
    if (sl) {
      sl.textContent = 'Akurasi Prediksi Fauna • Ketepatan Label Siswa: ' + fmtPct(ev.labelAccuracy) + ' (' + ev.correctSampleLabels + '/' + ev.totalSamples + ')';
    }

    var chipOk = $('#mc-chip-ok');
    if (chipOk) chipOk.textContent = ev.correctPredictions + ' Prediksi Benar';

    var chipBad = $('#mc-chip-bad');
    if (chipBad) {
      chipBad.textContent = ev.wrongPredictions + ' Salah' + (ev.unclassifiedCount ? ' • ' + ev.unclassifiedCount + ' Unclassified' : '');
    }

    var reasons = $('#mc-reasons');
    if (reasons) {
      var perClassSummary = CLASS_IDS.map(function (cid) {
        var st = ev.perClass[cid];
        return className(cid) + ': <b>' + st.correct + '/' + st.total + '</b>';
      }).join(' • ');

      reasons.innerHTML =
        '<h4>Ketepatan Tiap Kelas (dari 5 foto uji per kelas)</h4>' +
        '<ul>' +
        '<li>' + perClassSummary + '</li>' +
        '<li>Ketepatan label contohmu (' + ev.correctSampleLabels + '/' + ev.totalSamples + ') memengaruhi prototipe setiap kelas.</li>' +
        '</ul>';
    }

    var hardest = CLASS_IDS.reduce(function (lowest, cid) {
      return ev.perClass[cid].correct < ev.perClass[lowest].correct ? cid : lowest;
    });
    var hardestScore = ev.perClass[hardest];
    var hardClass = hardestScore.correct <= 3
      ? 'Kelompok tersulit, ' + className(hardest) + ', hanya benar ' + hardestScore.correct + ' dari ' + hardestScore.total + ' foto.'
      : '';
    Training.updateLearningNote($('#mc-learning-note'), state.level, ev.predictionAccuracy, hardClass);
    renderPage();
  }

  function renderPage() {
    var ev = state.evaluation;
    if (!ev) return;
    var pages = Math.ceil(ev.details.length / PER_PAGE);
    var slice = ev.details.slice(state.page * PER_PAGE, state.page * PER_PAGE + PER_PAGE);
    var row = $('#mc-result-row');
    if (row) {
      row.innerHTML = slice.map(function (r) {
        var predLabel = r.status === 'classified' ? className(r.predictedClass) : 'Unclassified';
        var simStr = r.similarity !== null ? ' • ' + Math.round(r.similarity) + '%' : '';
        var tagCls = r.status !== 'classified' ? 'bad' : (r.correct ? 'ok' : 'bad');
        var tagTxt = r.status !== 'classified' ? 'Belum Cukup Info' : (r.correct ? 'Benar' : 'Salah');
        var warn = r.lowMargin ? ' title="Selisih jarak antar kelas sangat tipis"' : '';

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

    var pager = $('#mc-pager');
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

  /* ---------- Event Bindings ---------- */
  function finishBasic() {
    if (currentScreen === 'teach' && Training.finishBasic(state)) go('check');
  }

  function offerBasicFinish() {
    return currentScreen === 'teach' && Training.offerBasicFinish(state, finishBasic);
  }

  function setupEvents() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#mc-intro [data-mc-go], #mc-teach [data-mc-go], #mc-thanks [data-mc-go], #mc-check [data-mc-go], #mc-recap [data-mc-go], #mc-predictIntro [data-mc-go], #mc-predict [data-mc-go], #mc-results [data-mc-go]');
      if (!b || !state.active) return;
      var target = b.dataset.mcGo;
      if (target === 'intro' && offerBasicFinish()) return;
      if (target === 'mode') {
        document.dispatchEvent(new CustomEvent('fauna:exit'));
        window.showFaunaScreen('mode');
        return;
      }
      if (target === 'predict') {
        if (!runMulticlassPrediction()) return;
      }
      if (target === 'teach') {
        resetSessionData();
        state.level = 'basic';
        state.sessionSamples = Training.getSamples();
      }
      go(target);
    });

    $('#mc-finish-basic').addEventListener('click', finishBasic);
    document.addEventListener('fauna:beforeExit', function (event) {
      if (offerBasicFinish()) event.preventDefault();
    });

    document.addEventListener('keydown', function (e) {
      if (!state.active || currentScreen !== 'teach' || e.repeat || $('.fauna-modal:not([hidden])')) return;
      if (e.key >= '1' && e.key <= '5') {
        var idx = parseInt(e.key, 10) - 1;
        var choices = $$('#mc-choices .choice');
        if (choices[idx]) choices[idx].click();
      }
    });

    var pager = $('#mc-pager');
    if (pager) {
      pager.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b || b.disabled || !state.evaluation) return;
        if (b.dataset.page !== undefined) state.page = parseInt(b.dataset.page, 10);
        if (b.dataset.dir !== undefined) state.page += parseInt(b.dataset.dir, 10);
        renderPage();
      });
    }

    var btnRetrain = $('#mc-btn-retrain');
    if (btnRetrain) {
      btnRetrain.addEventListener('click', function () {
        state.teachIndex = 0;
        go('teach');
      });
    }

    $('#btn-multiclass-reward').addEventListener('click', function () {
      if (!state.active || currentScreen !== 'results' || !state.evaluation) return;

      window.FaunaReward.show({
        accuracy: state.evaluation.predictionAccuracy,
        mode: 'Multiclass',
        trainingLevel: Training.describe(state.level),
        details: state.evaluation.details,
        predictedLabel: function (row) { return className(row.predictedClass); },
        trueLabel: function (row) { return className(row.trueClass); }
      });
    });

    document.addEventListener('fauna:mode', function (e) {
      if (e.detail && (e.detail.mode === 'kelompokkan' || e.detail.mode === 'multi')) {
        state.active = true;
        resetSessionData();
        renderRobots();
        go('intro');
      }
    });

    document.addEventListener('fauna:exit', function () {
      scanToken++;
      resetSessionData();
      state.active = false;
      currentScreen = '';
    });
  }

  setupEvents();
})();
