(function () {
  'use strict';

  var key = 'fauna-ai-quest:progress:v1';
  var missionScreens = [
    'teach', 'thanks', 'check', 'recap', 'predictIntro', 'predict', 'results',
    'screen-reward', 'screen-reward-details'
  ];

  function load() {
    try {
      return JSON.parse(window.sessionStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function save(progress) {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(progress));
    } catch {
      // Permainan tetap berjalan bila penyimpanan tidak tersedia.
    }
  }

  function clear() {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Penyimpanan bisa dinonaktifkan oleh browser.
    }
  }

  function saveMission(mode, screen, state, changes) {
    changes = changes || {};
    save({
      mode: mode,
      screen: changes.screen || screen,
      targetClassId: state.targetClassId,
      samples: state.sessionSamples.map(function (item) { return item.id; }),
      tests: state.sessionTests.map(function (item) { return item.id; }),
      labels: state.labels,
      teachIndex: changes.teachIndex ?? state.teachIndex,
      scanIndex: state.scanIndex,
      recapTab: state.recapTab,
      page: state.page,
      rewardPage: changes.rewardPage
    });
  }

  function restoreOrder(ids, items) {
    if (!Array.isArray(ids)) return null;
    if (!ids.length) return [];
    if (ids.length !== items.length || new Set(ids).size !== ids.length) return null;
    var byId = new Map(items.map(function (item) { return [item.id, item]; }));
    var restored = ids.map(function (id) { return byId.get(id); });
    return restored.every(Boolean) ? restored : null;
  }

  function index(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }

  function restoreMission(saved, firstScreen, validLabels) {
    var screen = saved.screen;
    if (screen !== firstScreen && !missionScreens.includes(screen)) return null;

    var dataset = window.FaunaDataset;
    var training = window.FaunaTraining;
    var samples = restoreOrder(saved.samples, dataset.getSampleImages(false));
    var tests = restoreOrder(saved.tests, dataset.getTestImages(false));
    if (!samples || !tests || (!samples.length && screen !== firstScreen)) return null;
    if (!saved.labels || typeof saved.labels !== 'object' || Array.isArray(saved.labels)) return null;

    var labels = {};
    samples.forEach(function (item) {
      var label = saved.labels[item.id];
      if (validLabels.includes(label)) labels[item.id] = label;
    });

    var teachIndex = Math.min(index(saved.teachIndex), samples.length);
    if (screen !== firstScreen && screen !== 'teach' && !training.canAnalyze(Object.keys(labels).length)) {
      screen = 'teach';
    }
    if (screen === 'teach' && teachIndex === samples.length) {
      teachIndex = samples.findIndex(function (item) { return !Object.hasOwn(labels, item.id); });
      if (teachIndex === -1) screen = 'thanks';
    }

    return {
      screen: screen,
      rewardPage: index(saved.rewardPage),
      state: {
        sessionSamples: samples,
        sessionTests: tests,
        labels: labels,
        teachIndex: Math.max(0, teachIndex),
        scanIndex: screen === saved.screen ? index(saved.scanIndex) : 0,
        recapTab: saved.recapTab,
        page: index(saved.page)
      }
    };
  }

  window.FaunaProgress = {
    load: load,
    save: save,
    clear: clear,
    saveMission: saveMission,
    restoreMission: restoreMission
  };
})();
