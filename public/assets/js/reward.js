(function () {
  'use strict';

  var TIERS = [
    { minimum: 90, stars: 5, xp: 150 },
    { minimum: 75, stars: 4, xp: 120 },
    { minimum: 60, stars: 3, xp: 90 },
    { minimum: 40, stars: 2, xp: 50 },
    { minimum: 0, stars: 1, xp: 20 }
  ];
  var PER_PAGE = 5;
  var accuracyFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  var mission = null;
  var page = 0;

  function byId(id) { return document.getElementById(id); }
  function setText(id, text) { byId(id).textContent = text; }

  var list = byId('reward-list');
  var pager = byId('reward-pager');
  var rowTemplate = byId('reward-row');

  function saveProgress(id) {
    if (mission.onNavigate) mission.onNavigate(id, page);
  }

  function showScreen(id, focusId) {
    window.showFaunaScreen(id);
    byId(focusId).focus({ preventScroll: true });
    saveProgress(id);
  }

  function renderPage() {
    var start = page * PER_PAGE;
    var end = Math.min(start + PER_PAGE, mission.details.length);
    var rows = mission.details.slice(start, end).map(function (item, index) {
      var row = rowTemplate.content.firstElementChild.cloneNode(true);
      var classified = item.status === 'classified';
      var status = row.querySelector('.reward-row-status');
      var photo = row.querySelector('img');

      row.querySelector('.reward-row-number').textContent = String(start + index + 1).padStart(2, '0');
      photo.src = item.src;
      photo.alt = item.displayName;
      row.querySelector('.reward-predicted-label').textContent = classified
        ? mission.predictedLabel(item) : 'Belum cukup info';
      row.querySelector('.reward-true-label').textContent = mission.trueLabel(item);
      status.textContent = item.correct ? 'Benar' : 'Salah';
      status.classList.toggle('is-correct', item.correct);
      return row;
    });

    list.start = start + 1;
    list.replaceChildren.apply(list, rows);
    setText('reward-page-status', 'Gambar ' + (start + 1) + '–' + end + ' dari ' + mission.details.length);

    pager.querySelectorAll('[data-page]').forEach(function (button) {
      var isCurrent = Number(button.dataset.page) === page;
      button.classList.toggle('cur', isCurrent);
      if (isCurrent) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    pager.firstElementChild.disabled = page === 0;
    pager.lastElementChild.disabled = end === mission.details.length;
  }

  function setupPager() {
    var pages = Math.ceil(mission.details.length / PER_PAGE);
    var items = Array.from({ length: pages + 2 }, function (_, index) {
      var button = document.createElement('button');
      button.type = 'button';
      if (index === 0 || index === pages + 1) {
        var previous = index === 0;
        button.className = 'arrow';
        button.dataset.direction = previous ? '-1' : '1';
        button.textContent = previous ? '‹' : '›';
        button.setAttribute('aria-label', previous ? 'Halaman sebelumnya' : 'Halaman berikutnya');
      } else {
        button.dataset.page = String(index - 1);
        button.textContent = index;
        button.setAttribute('aria-label', 'Halaman ' + index);
      }
      return button;
    });
    pager.replaceChildren.apply(pager, items);
  }

  function show(result, screen, savedPage) {
    if (result.details.length === 0) return;
    mission = result;
    var tier = TIERS.find(function (entry) { return result.accuracy >= entry.minimum; });
    var accuracy = accuracyFormat.format(result.accuracy) + '%';
    var xp = '+' + tier.xp + ' XP';
    var starCount = tier.stars + ' dari ' + TIERS.length;
    var total = result.details.length;
    var correct = result.details.filter(function (item) { return item.correct; }).length;
    var stars = byId('reward-stars');

    setText('reward-accuracy', accuracy);
    setText('reward-xp', xp);
    stars.style.setProperty('--stars-earned', (tier.stars / TIERS.length) * 100 + '%');
    stars.setAttribute('aria-label', 'Bintang ' + starCount);
    setText('reward-correct', correct + ' dari ' + total);
    setText('reward-mode', result.mode);
    setText('reward-training-count', result.trainingCount);

    setText('reward-test-count', total);
    setText('reward-details-accuracy', accuracy);
    setText('reward-details-xp', xp);
    setText('reward-details-mode', result.mode);
    setText('reward-details-training-count', result.trainingCount);
    setText('reward-tally-correct', correct + ' Benar');
    setText('reward-tally-wrong', (total - correct) + ' Salah');
    setupPager();
    page = Math.min(savedPage || 0, Math.ceil(total / PER_PAGE) - 1);
    if (screen === 'screen-reward-details') {
      renderPage();
      showScreen('screen-reward-details', 'reward-details-title');
    } else {
      showScreen('screen-reward', 'reward-title');
    }
  }

  pager.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (!mission || !button || button.disabled) return;
    page = button.dataset.page === undefined
      ? page + Number(button.dataset.direction) : Number(button.dataset.page);
    renderPage();
    saveProgress('screen-reward-details');
    if (button.disabled) pager.querySelector('[aria-current="page"]').focus();
  });

  byId('reward-show-details').addEventListener('click', function () {
    if (!mission) return;
    renderPage();
    showScreen('screen-reward-details', 'reward-details-title');
  });

  byId('reward-back').addEventListener('click', function () {
    showScreen('screen-reward', 'reward-show-details');
  });

  function finishMission() {
    document.dispatchEvent(new CustomEvent('fauna:exit'));
    window.showFaunaScreen('mode');
    document.querySelector('[data-mode]').focus({ preventScroll: true });
  }

  document.querySelectorAll('[data-reward-finish]').forEach(function (button) {
    button.addEventListener('click', finishMission);
  });

  document.addEventListener('fauna:exit', function () {
    mission = null;
    list.replaceChildren();
    pager.replaceChildren();
  });

  window.FaunaReward = { show: show };
})();
