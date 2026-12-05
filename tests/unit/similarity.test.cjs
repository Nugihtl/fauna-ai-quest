const assert = require('node:assert/strict');
const test = require('node:test');
const {
  buildClassPrototypes,
  predictImage,
  evaluateBinary,
} = require('../../public/assets/js/similarity.js');

test('UT-01: prototipe mengikuti label siswa dan mengabaikan fitur null', () => {
  const samples = [
    { id: 'a', classId: 'mamalia', features: { fur: 1, feathers: null } },
    { id: 'b', classId: 'aves', features: { fur: 0, feathers: 1 } },
  ];
  const labels = { a: 'aves', b: 'aves' };

  const result = buildClassPrototypes(samples, labels, ['aves', 'mamalia']);

  assert.deepEqual(result.imageCounts, { aves: 2, mamalia: 0 });
  assert.deepEqual(result.emptyClasses, ['mamalia']);
  assert.equal(result.prototypes.mamalia, null);
  assert.equal(result.prototypes.aves.fur, 0.5);
  assert.equal(result.prototypes.aves.feathers, 1);
  assert.equal(result.prototypes.aves.hard_shell, null);
});

test('UT-02: kurang dari tiga fitur bersama menghasilkan insufficient_features', () => {
  const image = { feathers: 1, fur: 0, bird_beak: 1 };
  const prototypes = {
    aves: image,
    mamalia: { feathers: 0, fur: null, bird_beak: 0 },
  };

  const result = predictImage(image, prototypes);

  assert.equal(result.comparableFeatureCount, 2);
  assert.equal(result.comparableGroupCount, 2);
  assert.equal(result.status, 'unclassified');
  assert.equal(result.reason, 'insufficient_features');
  assert.equal(result.predictedClass, null);
});

test('UT-03: tiga fitur dalam satu kelompok belum memenuhi syarat', () => {
  const image = { feathers: 1, fur: 0, hard_shell: 0 };

  const result = predictImage(image, { aves: image });

  assert.equal(result.comparableFeatureCount, 3);
  assert.equal(result.comparableGroupCount, 1);
  assert.equal(result.status, 'unclassified');
  assert.equal(result.reason, 'insufficient_features');
});

test('UT-04: tepat tiga fitur dan dua kelompok memilih prototipe terdekat', () => {
  const image = { feathers: 1, fur: 0, bird_beak: 1 };
  const prototypes = {
    mamalia: { feathers: 0, fur: 1, bird_beak: 0 },
    aves: image,
  };

  const result = predictImage(image, prototypes);

  assert.equal(result.status, 'classified');
  assert.equal(result.predictedClass, 'aves');
  assert.equal(result.similarity, 100);
  assert.deepEqual(result.distances, { mamalia: 1, aves: 0 });
});

test('UT-05: jarak sama menghasilkan ambiguous_tie', () => {
  const image = { feathers: 1, fur: 0, bird_beak: 1 };

  const result = predictImage(image, { aves: image, mamalia: { ...image } });

  assert.equal(result.status, 'unclassified');
  assert.equal(result.reason, 'ambiguous_tie');
  assert.equal(result.predictedClass, null);
  assert.deepEqual(result.distances, { aves: 0, mamalia: 0 });
});

test('UT-06: evaluasi Binary menghitung TP, TN, FP, FN, dan foto tanpa prediksi', () => {
  const target = 'aves';
  const samples = [
    { id: 'a', classId: target },
    { id: 'b', classId: 'mamalia' },
  ];
  const labels = { a: 'target', b: 'target' };
  const photos = [
    { id: 'tp', classId: target },
    { id: 'tn', classId: 'pisces' },
    { id: 'fp', classId: 'mamalia' },
    { id: 'fn', classId: target },
    { id: 'unknown', classId: target },
  ];
  const predictions = {
    tp: { status: 'classified', predictedClass: 'target' },
    tn: { status: 'classified', predictedClass: 'not_target' },
    fp: { status: 'classified', predictedClass: 'target' },
    fn: { status: 'classified', predictedClass: 'not_target' },
    unknown: { status: 'unclassified', predictedClass: null },
  };

  const result = evaluateBinary(samples, labels, photos, predictions, target);

  assert.equal(result.labelAccuracy, 50);
  assert.equal(result.totalTest, 5);
  assert.deepEqual([result.tp, result.tn, result.fp, result.fn, result.unclassifiedCount], [1, 1, 1, 1, 1]);
  assert.equal(result.accuracy, 40);
  assert.equal(result.recallTarget, 50);
  assert.equal(result.specificity, 50);
  assert.equal(result.balancedAccuracy, 50);
});
