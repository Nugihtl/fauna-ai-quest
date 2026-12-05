const assert = require('node:assert/strict');
const test = require('node:test');
const dataset = require('../../public/assets/js/dataset.js');
const {
  buildClassPrototypes,
  predictImage,
  evaluateMulticlass,
} = require('../../public/assets/js/similarity.js');

test('IT-01: dataset dan mesin klasifikasi menghasilkan baseline Kelompokkan', (context) => {
  const classIds = ['mamalia', 'aves', 'reptil', 'amfibi', 'pisces'];
  const samples = dataset.getSampleImages(true);
  const photos = dataset.getTestImages(true);
  assert.equal(samples.length, 50);
  assert.equal(photos.length, 25);
  assert.equal(new Set([...samples, ...photos].map((image) => image.id)).size, 75);
  assert.ok([...samples, ...photos].every((image) => image.features));

  const labels = Object.fromEntries(samples.map((sample) => [sample.id, sample.classId]));
  const { prototypes, emptyClasses } = buildClassPrototypes(dataset.getSampleImages(false), labels, classIds);
  assert.deepEqual(emptyClasses, []);

  const predictions = Object.fromEntries(photos.map((photo) => [
    photo.id,
    predictImage(photo.features, prototypes),
  ]));
  const result = evaluateMulticlass(samples, labels, photos, predictions, classIds);

  assert.equal(result.labelAccuracy, 100);
  assert.equal(result.predictionAccuracy, 92);
  assert.equal(result.correctPredictions, 23);
  assert.equal(result.wrongPredictions, 2);
  assert.equal(result.unclassifiedCount, 0);
  const errors = result.details.filter((photo) => !photo.correct);
  assert.deepEqual(errors.map(({ id, trueClass, predictedClass }) => [id, trueClass, predictedClass]), [
    ['lumba-lumba-3', 'mamalia', 'pisces'],
    ['paus-3', 'mamalia', 'pisces'],
  ]);
  for (const photo of errors) {
    const { pisces, mamalia } = predictions[photo.id].distances;
    context.diagnostic(`${photo.id}: mamalia -> pisces (jarak: ${pisces.toFixed(4)} vs ${mamalia.toFixed(4)})`);
  }
});
