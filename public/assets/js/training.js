(function () {
  'use strict';

  var dataset = window.FaunaDataset;
  var minimumCount = dataset.ORDERED_ANIMALS.length;
  var totalCount = minimumCount * 2;

  function getSamples() {
    var samples = dataset.getSampleImages(false);
    return [1, 2].flatMap(function (order) {
      return dataset.shuffleCopy(samples.filter(function (item) { return item.order === order; }));
    });
  }

  function getLabeledSamples(samples, labels) {
    return samples.filter(function (item) { return Object.hasOwn(labels, item.id); });
  }

  function getSampleTruth(samples) {
    var ids = new Set(samples.map(function (item) { return item.id; }));
    return dataset.getSampleImages(true).filter(function (item) { return ids.has(item.id); });
  }

  function isComplete(samples, labels) {
    return samples.length > 0 && samples.every(function (item) {
      return Object.hasOwn(labels, item.id);
    });
  }

  function canAnalyze(count) {
    return count >= minimumCount;
  }

  function updateProgress(screen, count) {
    var counter = screen.querySelector('[data-training-count]');
    var hint = screen.querySelector('[data-training-hint]');
    var finish = screen.querySelector('[data-training-finish]');
    var ready = canAnalyze(count);
    counter.textContent = count + '/' + totalCount;
    counter.dataset.progress = ready ? (count === totalCount ? 'complete' : 'ready') : 'learning';
    if (finish) finish.hidden = !ready;

    var message = 'Labeli minimal ' + minimumCount + ' gambar agar aku bisa belajar.';
    if (count === totalCount) {
      message = 'Semua ' + totalCount + ' gambar sudah diberi label. Yuk, lihat hasil belajarku!';
    } else if (ready) {
      message = 'Lanjut untuk menganalisis ' + count + ' gambar berlabel, atau tambahkan label hingga ' + totalCount + ' gambar.';
    }
    if (count < totalCount && hint.dataset.trainingRequirement) {
      message += ' ' + hint.dataset.trainingRequirement;
    }
    if (hint.textContent !== message) hint.textContent = message;
  }

  function offerFinish(count, onFinish) {
    if (count <= minimumCount || count >= totalCount) return false;
    window.FaunaDialog.open({
      title: 'Lanjut ke Analisis?',
      lines: ['Fauna akan belajar dari semua ' + count + ' gambar yang sudah kamu labeli.'],
      buttons: [
        { label: 'Tetap Melabeli', ghost: true },
        { label: 'Analisis ' + count + ' Gambar', onClick: onFinish }
      ]
    });
    return true;
  }

  function updateLearningNote(note, wrongCount, evaluation) {
    note.hidden = wrongCount === 0;
    note.querySelector('[data-label-errors]').hidden = evaluation.correctSampleLabels === evaluation.totalSamples;
  }

  window.FaunaTraining = {
    getSamples: getSamples,
    getLabeledSamples: getLabeledSamples,
    getSampleTruth: getSampleTruth,
    isComplete: isComplete,
    canAnalyze: canAnalyze,
    updateProgress: updateProgress,
    offerFinish: offerFinish,
    updateLearningNote: updateLearningNote
  };
})();
