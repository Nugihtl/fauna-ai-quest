/* ==========================================================
   Fauna AI Quest — Mode Binary (Class Prototype Similarity)
   - 5 kelas target aktif (Mamalia, Aves, Reptil, Amfibi, Pisces)
   - 25–50 foto contoh diberi label Termasuk / Bukan [Target]
   - 2 prototipe (target & not_target) dibentuk dari label siswa
   - 25 foto uji (foto 3) diprediksi & dievaluasi terpisah
   ========================================================== */
(function () {
  'use strict';

  var FD = window.FaunaDataset;
  var FF = window.FaunaFeatures;
  var FS = window.FaunaSimilarity;
  var Training = window.FaunaTraining;
  var Progress = window.FaunaProgress;

  if (!FD || !FF || !FS) {
    console.error('FaunaDataset, FaunaFeatures, atau FaunaSimilarity belum dimuat.');
    return;
  }

  var CLASS_MAP = FD.getClassMap();
  var MASTER_TESTS = FD.getTestImages(false);
  var BINARY_LABELS = ['target', 'not_target'];

  var state = {
    targetClassId: 'mamalia',
    sessionSamples: [],
    sessionTests: [],
    labels: {},         // imageId -> 'target' | 'not_target'
    teachIndex: 0,
    scanIndex: 0,
    recapTab: 'yes',
    evaluation: null,   // hasil evaluasi lengkap setelah prediksi selesai
    page: 0,
    busy: false,
    incomingPhoto: null,
    active: false
  };

  function resetTrainingLabels() {
    state.labels = {};
    state.teachIndex = 0;
    state.evaluation = null;
  }

  function resetSessionData() {
    state.sessionSamples = [];
    state.sessionTests = [];
    resetTrainingLabels();
    state.scanIndex = 0;
    state.recapTab = 'yes';
    state.page = 0;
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

  function toast(msg, durationMs = 2800) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on', 'show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      t.classList.remove('is-on', 'show');
    }, durationMs);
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
  function saveProgress(changes) {
    Progress.saveMission('binary', currentScreen, state, changes);
  }

  function go(name, restoring) {
    scanToken++;
    if (!restoring) state.scanIndex = 0;
    currentScreen = name;
    window.showFaunaScreen('s-' + name);

    var initMap = {
      pick: initPick,
      teach: initTeach,
      check: initCheck,
      recap: initRecap,
      predict: initPredict,
      results: initResults
    };
    if (initMap[name]) initMap[name](restoring);
    if (currentScreen === name) saveProgress();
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

      resetSessionData();
      state.sessionSamples = Training.getSamples();
      state.busy = true;
      saveProgress({ screen: 'teach' });

      var token = scanToken;
      await wait(400);
      if (token !== scanToken) return;
      go('teach');
    });
  }

  /* ---------- Layar 3: Mengajari Fauna ---------- */
  function updateTeachCounter(animate) {
    Training.updateProgress($('#s-teach'), Object.keys(state.labels).length);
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

    state.labels[item.id] = isTarget ? 'target' : 'not_target';
    state.evaluation = null;
    saveProgress({ teachIndex: state.teachIndex + 1 });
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
        saveProgress();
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
  async function runScan(screenId, nextScreen, items, isTargetFn, captionFn, stepDelayMs) {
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
    place(Math.min(state.scanIndex, items.length) - 1);
    void track.offsetWidth;
    cards.forEach(function (c) { c.style.transition = ''; });
    await wait(280);

    for (var i = state.scanIndex; i < items.length; i++) {
      if (token !== scanToken) return;
      place(i);
      await wait(450);
      if (token !== scanToken) return;

      var isTarget = isTargetFn(items[i]);
      var scanColorClass = isTarget === null ? 'neutral' : isTarget ? 'ok' : 'bad';
      if (beam) beam.classList.add(scanColorClass);
      await wait(180);
      if (token !== scanToken) return;
      if (frame) frame.classList.add(scanColorClass);
      if (icon && isTarget !== null) {
        icon.classList.add(scanColorClass);
        icon.innerHTML = isTarget ? ICON_OK : ICON_BAD;
      }
      if (captionFn && cap) {
        cap.textContent = captionFn(items[i]);
        cap.classList.add('show');
      }
      await wait(dwell);
      if (token !== scanToken) return;
      state.scanIndex = i + 1;
      saveProgress();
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
    var samples = Training.getLabeledSamples(state.sessionSamples, state.labels);
    runScan(
      's-check',
      'recap',
      samples,
      function (it) { return state.labels[it.id] === 'target'; },
      function (it) {
        var lbl = state.labels[it.id] === 'target' ? name : 'Bukan ' + name;
        return it.displayName + ': ' + lbl;
      },
      750
    );
  }

  /* ---------- Layar 5: Rekap Data Pelabelan ---------- */
  function getEmptyLabelClasses() {
    var assigned = new Set(Object.values(state.labels));
    return BINARY_LABELS.filter(function (label) { return !assigned.has(label); });
  }

  function showMissingClassWarning(emptyClasses) {
    var name = targetName();
    var missingNames = emptyClasses.map(function (label) {
      return label === 'target' ? name : 'Bukan ' + name;
    });
    toast('Kelompok berikut belum memiliki contoh berlabel: ' + missingNames.join(', ') + '.', 5000);
  }

  function initRecap(restoring) {
    var emptyClasses = getEmptyLabelClasses();
    $('#s-recap-next').hidden = emptyClasses.length > 0;
    $('#s-recap-retrain').hidden = emptyClasses.length === 0;
    if (emptyClasses.length) showMissingClassWarning(emptyClasses);
    updateTargetLabelsUI();
    setTab(restoring && state.recapTab === 'no' ? 'no' : 'yes');
  }

  function setTab(tab) {
    state.recapTab = tab;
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
    var samples = Training.getLabeledSamples(state.sessionSamples, state.labels);
    if (!Training.canAnalyze(samples.length)) return false;

    var built = FS.buildClassPrototypes(
      samples,
      state.labels,
      BINARY_LABELS,
      function (id) { return FF.get(id); }
    );

    if (built.emptyClasses.length > 0) {
      resetTrainingLabels();
      showMissingClassWarning(built.emptyClasses);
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
      Training.getSampleTruth(samples),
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
      state.teachIndex = 0;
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
      function (it) { return byId[it.id].predictedIsTarget; },
      function (it) {
        var d = byId[it.id];
        if (d.status !== 'classified') {
          return it.displayName + ': ' + (d.message || 'Belum cukup informasi visual');
        }
        var labelText = d.predictedIsTarget ? name : 'Bukan ' + name;
        var simText = d.similarity !== null ? ' (Kecocokan fitur: ' + Math.round(d.similarity) + '%)' : '';
        return it.displayName + ': ' + labelText + simText;
      },
      1100
    );
  }

  /* ---------- Layar 8: Hasil Analisis & Evaluasi Terpisah ---------- */
  var PER_PAGE = 5;

  function fmtPct(v) {
    return v.toFixed(1).replace('.', ',').replace(',0', '') + '%';
  }

  function initResults(restoring) {
    if (!state.evaluation && !runBinaryPrediction()) {
      go('teach');
      return;
    }

    var ev = state.evaluation;
    var correct = ev.tp + ev.tn;
    var wrong = ev.totalTest - correct;
    state.page = restoring ? Math.min(state.page, Math.ceil(ev.totalTest / PER_PAGE) - 1) : 0;

    var btnRetrain = $('#btn-retrain');
    if (btnRetrain) btnRetrain.hidden = ev.accuracy === 100;

    var sub = $('#result-sub');
    if (sub) {
      sub.textContent = 'Fauna AI sudah menyelesaikan ' + ev.totalTest + ' prediksi.';
    }

    var sv = $('#score-value');
    if (sv) {
      sv.textContent = fmtPct(ev.accuracy);
      sv.className = 'score-value ' + (ev.accuracy >= 75 ? '' : ev.accuracy >= 50 ? 'mid' : 'low');
    }

    $('#chip-ok').textContent = correct + ' Benar';
    $('#chip-bad').textContent = wrong + ' Salah';
    Training.updateLearningNote($('#reasons'), wrong, ev);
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
  function finishTraining() {
    if (currentScreen === 'teach' && Training.canAnalyze(Object.keys(state.labels).length)) go('thanks');
  }

  function offerFinish() {
    return currentScreen === 'teach' && Training.offerFinish(Object.keys(state.labels).length, finishTraining);
  }

  function showReward(screen, page) {
    var name = targetName();
    function label(isTarget) { return isTarget ? name : 'Bukan ' + name; }

    window.FaunaReward.show({
      accuracy: state.evaluation.accuracy,
      mode: 'Binary',
      trainingCount: state.evaluation.totalSamples,
      details: state.evaluation.details,
      predictedLabel: function (row) { return label(row.predictedIsTarget); },
      trueLabel: function (row) { return label(row.actualIsTarget); },
      onNavigate: function (view, rewardPage) {
        saveProgress({ screen: view, rewardPage: rewardPage });
      }
    }, screen, page);
  }

  function setupEvents() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#s-pick [data-go], #s-teach [data-go], #s-thanks [data-go], #s-check [data-go], #s-recap [data-go], #s-predictIntro [data-go], #s-predict [data-go], #s-results [data-go]');
      if (!b || !state.active) return;
      var target = b.dataset.go;
      if (target === 'pick' && offerFinish()) return;
      if (target === 'mode') {
        document.dispatchEvent(new CustomEvent('fauna:exit'));
        window.showFaunaScreen('mode');
        return;
      }
      if (target === 'teach') resetTrainingLabels();
      go(target);
    });

    var bYes = $('#btn-yes'), bNo = $('#btn-no');
    if (bYes) bYes.addEventListener('click', function () { labelCurrent(true); });
    if (bNo) bNo.addEventListener('click', function () { labelCurrent(false); });
    $('#s-finish-training').addEventListener('click', finishTraining);

    document.addEventListener('keydown', function (e) {
      if (!state.active || currentScreen !== 'teach' || e.repeat || $('.fauna-modal:not([hidden])')) return;
      if (e.key === 'ArrowLeft') labelCurrent(true);
      if (e.key === 'ArrowRight') labelCurrent(false);
    });

    $$('#s-recap .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        setTab(t.dataset.tab);
        saveProgress();
      });
    });

    var pager = $('#pager');
    if (pager) {
      pager.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b || b.disabled || !state.evaluation) return;
        if (b.dataset.page !== undefined) state.page = parseInt(b.dataset.page, 10);
        if (b.dataset.dir !== undefined) state.page += parseInt(b.dataset.dir, 10);
        renderPage();
        saveProgress();
      });
    }

    var btnRetrain = $('#btn-retrain');
    if (btnRetrain) {
      btnRetrain.addEventListener('click', function () {
        resetTrainingLabels();
        go('teach');
      });
    }

    $('#btn-binary-reward').addEventListener('click', function () {
      if (!state.active || currentScreen !== 'results' || !state.evaluation) return;
      showReward();
    });

    document.addEventListener('fauna:mode', function (e) {
      if (e.detail && e.detail.mode === 'binary') {
        state.active = true;
        resetSessionData();
        renderRobots();
        go('pick');
      }
    });

    document.addEventListener('fauna:resume', function (e) {
      var saved = e.detail;
      if (saved.mode !== 'binary' || !Object.hasOwn(CLASS_MAP, saved.targetClassId)) return;
      var restored = Progress.restoreMission(saved, 'pick', BINARY_LABELS);
      if (!restored) return;
      e.preventDefault();

      Object.assign(state, restored.state, { targetClassId: saved.targetClassId, active: true });
      renderRobots();
      if (restored.screen === 'teach' && state.teachIndex === 0 &&
          Training.canAnalyze(Object.keys(state.labels).length) && getEmptyLabelClasses().length) {
        resetTrainingLabels();
      }
      if (restored.screen.startsWith('screen-reward')) {
        currentScreen = 'results';
        if (runBinaryPrediction()) {
          showReward(restored.screen, restored.rewardPage);
          return;
        }
        state.teachIndex = 0;
        go('teach');
        return;
      }
      go(restored.screen, true);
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
