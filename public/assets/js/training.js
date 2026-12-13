(function () {
  'use strict';

  var dataset = window.FaunaDataset;
  var basicCount = dataset.ORDERED_ANIMALS.length;
  var completeCount = basicCount * 2;
  function getSamples(firstOrder) {
    var samples = dataset.getSampleImages(false);
    var rounds = firstOrder === 2 ? [2] : [1, 2];
    return rounds.flatMap(function (order) {
      return dataset.shuffleCopy(samples.filter(function (item) { return item.order === order; }));
    });
  }

  function restoreSecondRound(samples) {
    return samples.length === basicCount ? samples.concat(getSamples(2)) : samples;
  }

  function isComplete(samples, labels) {
    return samples.length > 0 && samples.every(function (item) {
      return Object.hasOwn(labels, item.id);
    });
  }

  function describe(level) {
    return level === 'basic' ? 'Dasar (' + basicCount + ' gambar)' : 'Lengkap (' + completeCount + ' gambar)';
  }

  function canFinishBasic(count) {
    return count >= basicCount && count < completeCount;
  }

  function updateProgress(screen, count, level) {
    var counter = screen.querySelector('[data-training-count]');
    var hint = screen.querySelector('[data-training-hint]');
    var finishBasic = screen.querySelector('[data-training-finish-basic]');
    counter.textContent = count + '/' + completeCount;
    counter.dataset.progress = count < basicCount ? 'learning' : count < completeCount ? 'basic' : 'complete';
    if (finishBasic) finishBasic.hidden = !canFinishBasic(count);

    var message = 'Labeli minimal ' + basicCount + ' gambar agar aku bisa belajar.';
    if (count >= completeCount) {
      message = 'Semua ' + completeCount + ' gambar sudah diberi label. Yuk, lihat hasil belajarku!';
    } else if (count >= basicCount) {
      message = level === 'basic'
        ? 'Kamu bisa lanjut ke analisis atau mengajariku hingga ' + completeCount + ' gambar agar aku bisa mengenali hewan dengan lebih baik.'
        : 'Sudah ' + basicCount + ' gambar! Lengkapi hingga ' + completeCount + ' agar aku bisa mengenali hewan dengan lebih baik.';
    }
    if (hint.textContent !== message) hint.textContent = message;
  }

  function finishBasic(state) {
    var firstRound = state.sessionSamples.filter(function (item) { return item.order === 1; });
    if (!canFinishBasic(Object.keys(state.labels).length) || !isComplete(firstRound, state.labels)) return false;

    state.sessionSamples = firstRound;
    state.labels = Object.fromEntries(firstRound.map(function (item) {
      return [item.id, state.labels[item.id]];
    }));
    state.level = 'basic';
    state.teachIndex = firstRound.length;
    state.evaluation = null;
    return true;
  }

  function offerBasicFinish(state, onFinish) {
    if (state.level !== 'complete' || !canFinishBasic(Object.keys(state.labels).length)) return false;
    window.FaunaDialog.open({
      title: 'Akhiri Pelabelan sebagai Dasar?',
      lines: ['Analisis akan memakai 25 gambar pertama. Label pada Foto 2 yang sudah kamu isi akan dihapus.'],
      buttons: [
        { label: 'Tetap Melabeli', ghost: true },
        { label: 'Analisis 25 Gambar', onClick: function () {
          onFinish();
        } }
      ]
    });
    return true;
  }

  function updateLearningNote(note, level, accuracy, modeReason) {
    var reasons = [];
    if (level === 'basic' && accuracy < 75) {
      reasons.push('Akurasi di tingkat Dasar masih di bawah 75%.');
    }
    if (modeReason) reasons.push(modeReason);
    note.hidden = reasons.length === 0;
    note.textContent = reasons.length ? 'AI belum belajar sempurna. ' + reasons.join(' ') : '';
  }

  window.FaunaTraining = {
    getSamples: getSamples,
    restoreSecondRound: restoreSecondRound,
    isComplete: isComplete,
    describe: describe,
    updateProgress: updateProgress,
    offerBasicFinish: offerBasicFinish,
    finishBasic: finishBasic,
    updateLearningNote: updateLearningNote
  };
})();
