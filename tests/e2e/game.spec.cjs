const { test, expect } = require('playwright/test');
const dataset = require('../../public/assets/js/dataset.js');

const sampleClasses = new Map(dataset.getSampleImages(true).map((image) => [image.src, image.classId]));
const sampleSources = [...sampleClasses.keys()];
const shuffledSampleSources = [...sampleSources.slice(1), sampleSources[0]];

function imageSources(images) {
  return images.evaluateAll(nodes => nodes.map(node => node.getAttribute('src')));
}

async function expectScaledScanCard(screen) {
  await expect.poll(() => screen.evaluate(root => {
    const active = root.querySelector('.scan-card.is-active');
    const queued = root.querySelector('.scan-card:not(.is-active):not(.hidden)');
    if (!active || !queued) return 0;
    return active.getBoundingClientRect().width / queued.getBoundingClientRect().width;
  })).toBeCloseTo(1.1, 2);
}

async function chooseMode(page, mode) {
  await page.locator('#btnStart').click();
  await page.locator(`[data-mode="${mode}"]`).click();
}

async function openMulticlass(page) {
  await chooseMode(page, 'kelompokkan');
  await page.locator('#mc-intro [data-mc-go="teach"]').click();
  await expect(page.locator('#mc-q-count')).toHaveText('1/50');
}

async function labelAllSamples(page, chooseClass) {
  const image = page.locator('#mc-q-img');
  for (let number = 1; number <= 50; number++) {
    await expect(page.locator('#mc-q-count')).toHaveText(`${number}/50`);
    const src = await image.getAttribute('src');
    const classId = chooseClass(src);
    expect(classId, `Label uji untuk ${src}`).toBeDefined();
    await page.locator(`#mc-choices [data-c="${classId}"]`).click();
  }
  await expect(page.locator('#mc-thanks')).toBeVisible();
}

async function startPrediction(page) {
  await page.locator('#mc-thanks [data-mc-go="check"]').click();
  await page.locator('#mc-check [data-mc-go="recap"]').click();
  await expect(page.locator('#mc-tabs .tab')).toHaveCount(5);
  await page.locator('#mc-recap [data-mc-go="predictIntro"]').click();
  await page.locator('#mc-predictIntro [data-mc-go="predict"]').click();
}

async function attachScreenshot(page, testInfo, name) {
  const path = testInfo.outputPath(name.slice(0, 5) + '.png');
  await page.screenshot({ path, animations: 'disabled' });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Selamat Datang di Misi Fauna AI!' })).toBeVisible();
});

test('UI-01: memilih Aves pada Binary dan memberi satu label', async ({ page }, testInfo) => {
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#btnStart').click();
  await expect(page.getByRole('heading', { name: 'Pilih Mode Permainanmu!' })).toBeVisible();
  await page.locator('#screen-mode').getByRole('button', { name: 'Kembali', exact: true }).click();
  await expect(page.locator('#screen-welcome')).toBeVisible();
  await expect(page.locator('#screen-mode')).toBeHidden();
  await page.locator('#btnStart').click();
  await expect(page.getByRole('heading', { name: 'Binary', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Kelompokkan', exact: true })).toBeVisible();
  await page.locator('[data-mode="binary"]').click();
  await expect(page.locator('#group-grid .group-card')).toHaveCount(5);
  await page.locator('#s-pick').getByRole('button', { name: 'Kembali', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pilih Mode Permainanmu!' })).toBeVisible();
  await expect(page.locator('#s-pick')).toBeHidden();
  await page.locator('[data-mode="binary"]').click();
  await page.locator('#group-grid [data-group="aves"]').click();

  const teach = page.locator('#s-teach');
  const counter = teach.locator('#learn-count');
  const cards = teach.locator('.t-card');
  const currentImage = teach.locator('.t-card[aria-hidden="false"] img');
  await expect(counter).toHaveText('0/50');
  expect(await imageSources(cards.locator('img'))).toEqual(shuffledSampleSources);
  await expect(currentImage).toHaveAttribute('src', shuffledSampleSources[0]);
  const active = await cards.first().boundingBox();
  const preview = await cards.nth(1).boundingBox();
  expect(preview.x + preview.width).toBeLessThan(active.x);
  expect(active.width / preview.width).toBeCloseTo(1.1, 2);

  await expect(teach.getByRole('button', { name: 'Bukan Aves', exact: true })).toBeVisible();
  await teach.getByRole('button', { name: 'Aves', exact: true }).click();
  await expect(counter).toHaveText('1/50');
  await expect(currentImage).toHaveAttribute('src', shuffledSampleSources[1]);
  expect((await cards.nth(1).boundingBox()).x).toBeGreaterThan(preview.x);
  await attachScreenshot(page, testInfo, 'UI-01 Binary setelah satu label');

  await teach.getByRole('button', { name: 'Kembali', exact: true }).click();
  await expect(page.locator('#s-pick')).toBeVisible();
  await expect(teach).toBeHidden();
  await page.evaluate(() => { Math.random = () => 0.999999; });
  await page.locator('#group-grid [data-group="aves"]').click();
  await expect(counter).toHaveText('0/50');
  expect(await imageSources(cards.locator('img'))).toEqual(sampleSources);
  await expect(currentImage).toHaveAttribute('src', sampleSources[0]);
  await expect(teach.locator('.label-btn.is-selected')).toHaveCount(0);
});

test('UI-02: Kelompokkan mewajibkan label sebelum maju', async ({ page }, testInfo) => {
  await openMulticlass(page);
  const question = page.locator('#mc-q-count');
  const next = page.locator('#mc-teach-next');
  await expect(page.locator('#mc-choices .choice')).toHaveCount(5);
  await expect(next).toHaveCSS('pointer-events', 'none');

  await page.keyboard.press('Enter');
  const notice = page.getByRole('status');
  await expect(notice).toHaveText('Pilih kelompok hewannya dulu ya!');
  await expect(notice).toHaveClass(/is-on/);
  await expect(question).toHaveText('1/50');
  await attachScreenshot(page, testInfo, 'UI-02 Validasi label kosong');

  await page.getByRole('button', { name: 'Mamalia', exact: true }).click();
  await expect(question).toHaveText('2/50');

  await page.locator('#mc-teach').getByRole('button', { name: 'Kembali', exact: true }).click();
  await expect(page.locator('#mc-intro')).toBeVisible();
  await expect(page.locator('#mc-teach')).toBeHidden();
  await page.locator('#mc-intro [data-mc-go="teach"]').click();
  await expect(question).toHaveText('1/50');
  await expect(page.locator('#mc-choices .sel')).toHaveCount(0);
});

test('UI-03: batal keluar mempertahankan sesi dan konfirmasi meresetnya', async ({ page }, testInfo) => {
  await openMulticlass(page);
  await page.getByRole('button', { name: 'Mamalia', exact: true }).click();
  await expect(page.locator('#mc-q-count')).toHaveText('2/50');

  const dialog = page.getByRole('dialog', { name: 'Keluar dari Misi?' });
  await page.locator('#btnExit').click();
  await expect(dialog).toBeVisible();
  await attachScreenshot(page, testInfo, 'UI-03 Dialog keluar misi');
  await dialog.getByRole('button', { name: 'Lanjut', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#mc-q-count')).toHaveText('2/50');

  await page.locator('#btnExit').click();
  await dialog.getByRole('button', { name: 'Keluar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Selamat Datang di Misi Fauna AI!' })).toBeVisible();
  await openMulticlass(page);
  await expect(page.locator('#mc-choices .sel')).toHaveCount(0);
});

test('UI-04: Kelompokkan menampilkan evaluasi 25 foto setelah 50 label benar', async ({ page }, testInfo) => {
  await openMulticlass(page);
  await labelAllSamples(page, (src) => sampleClasses.get(src));
  await page.clock.install();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 10_000)));
  await page.locator('#mc-thanks [data-mc-go="check"]').evaluate(button => button.click());
  const check = page.locator('#mc-check');
  const recap = page.locator('#mc-recap');
  await expect(check.locator('.scan-card')).toHaveCount(50);
  const lastSample = await check.locator('.scan-card img').last().getAttribute('src');
  await page.clock.runFor(900 + 49 * 1450);
  await expect(check.locator('.scan-card.is-active img')).toHaveAttribute('src', lastSample);
  await expect(recap).toBeHidden();
  await page.clock.runFor(1450);
  await expect(recap).toBeVisible();
  await expect(recap.locator('.tab')).toHaveCount(5);
  await recap.locator('[data-mc-go="predictIntro"]').evaluate(button => button.click());
  await page.locator('#mc-predictIntro [data-mc-go="predict"]').evaluate(button => button.click());

  const predict = page.locator('#mc-predict');
  await expect(predict.locator('.scan-card')).toHaveCount(25);
  await page.clock.runFor(900);
  await expectScaledScanCard(predict);
  const lastTest = await predict.locator('.scan-card img').last().getAttribute('src');
  await page.clock.runFor(24 * 1900);
  await expect(predict.locator('.scan-card.is-active img')).toHaveAttribute('src', lastTest);
  await expect(page.locator('#mc-results')).toBeHidden();
  await page.clock.runFor(1900);
  await page.clock.resume();
  await expect(page.getByRole('heading', { name: 'Hasil Analisis Fauna AI!' })).toBeVisible();
  await expect(page.locator('#mc-result-sub')).toContainText('25 foto baru');
  await expect(page.locator('#mc-score-value')).toHaveText('92%');
  await expect(page.locator('#mc-results .score-label')).toContainText('Ketepatan Label Siswa: 100% (50/50)');
  await expect(page.locator('#mc-chip-ok')).toHaveText('23 Prediksi Benar');
  await expect(page.locator('#mc-chip-bad')).toHaveText('2 Salah');
  await expect(page.locator('#mc-pager [data-page]')).toHaveCount(5);

  const pager = page.locator('#mc-pager');
  await pager.getByRole('button', { name: 'Berikutnya' }).click();
  await expect(pager.getByRole('button', { name: '2', exact: true })).toHaveClass(/cur/);
  const dolphin = page.locator('#mc-result-row .r-card').filter({ has: page.getByText('Lumba-lumba', { exact: true }) });
  await expect(dolphin).toContainText('Pisces');
  await expect(dolphin).toContainText('Salah');
  await attachScreenshot(page, testInfo, 'UI-04 Hasil Kelompokkan 92 persen');
});

test('UI-05: peringatan kelas kosong mengembalikan pemain ke pelabelan', async ({ page }, testInfo) => {
  await openMulticlass(page);
  await labelAllSamples(page, () => 'mamalia');
  await startPrediction(page);

  const notice = page.getByRole('status');
  await expect(notice).toHaveText('Kelas berikut belum memiliki contoh berlabel: Aves, Reptil, Amfibi, Pisces.');
  await expect(notice).toHaveClass(/is-on/);
  await expect(page.locator('#mc-predict')).toBeHidden();
  await attachScreenshot(page, testInfo, 'UI-05 Peringatan kelas kosong');

  if (process.env.FAUNA_STRICT_KNOWN_ISSUES !== '1') {
    test.fail(true, 'Bug terverifikasi: handler berhenti di layar sebelum prediksi.');
  }
  // docs/ALGORITHM.md bagian G mengharuskan kembali dengan label tetap tersimpan.
  await expect(page.locator('#mc-teach')).toBeVisible();
  await expect(page.locator('#mc-choices [data-c="mamalia"]')).toHaveClass(/sel/);
});

test('UI-06: memperkecil layar dan membesarkannya kembali mempertahankan alur misi', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await chooseMode(page, 'kelompokkan');
  const intro = page.locator('#mc-intro');
  await expect(intro.locator('.group-card')).toHaveCount(5);

  await page.setViewportSize({ width: 320, height: 568 });
  await intro.getByRole('button', { name: 'Kembali', exact: true }).click();
  await expect(page.locator('#screen-mode')).toBeVisible();
  await expect(intro).toBeHidden();
  await page.locator('[data-mode="kelompokkan"]').click();
  await intro.locator('[data-mc-go="teach"]').click();
  await expect(page.locator('#mc-q-count')).toHaveText('1/50');
  const image = page.locator('#mc-q-img');
  const firstImage = await image.getAttribute('src');
  const mascot = await page.locator('#mc-teach .robot-slot').boundingBox();
  const question = await page.locator('#mc-teach .q-bubble').boundingBox();
  expect(mascot.y + mascot.height).toBeLessThanOrEqual(question.y);
  const horizontalOverflow = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });
  expect(horizontalOverflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(image).toHaveAttribute('src', firstImage);
  const choice = page.locator('#mc-choices [data-c="mamalia"]');
  expect(Math.round((await choice.boundingBox()).height)).toBeGreaterThanOrEqual(44);
  await choice.click();
  await expect(page.locator('#mc-q-count')).toHaveText('2/50');

  await page.locator('#btnExit').click();
  await page.setViewportSize({ width: 320, height: 400 });
  const dialog = page.getByRole('dialog', { name: 'Keluar dari Misi?' });
  expect((await dialog.boundingBox()).width).toBeLessThan(320);
  const closeButton = dialog.getByRole('button', { name: 'Tutup' });
  expect(Math.round((await closeButton.boundingBox()).width)).toBeGreaterThanOrEqual(44);
  await dialog.getByRole('button', { name: 'Lanjut' }).click();
  await expect(page.locator('#mc-q-count')).toHaveText('2/50');
});

test('UI-07: Binary mempertahankan urutan acak foto contoh dan foto uji dalam satu sesi', async ({ page }) => {
  await chooseMode(page, 'binary');
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#group-grid [data-group="aves"]').click();
  await expect(page.locator('#learn-count')).toHaveText('0/50');
  await page.clock.install();

  // Untuk urutan ini, Elang diberi label Bukan Aves dan Buaya diberi label Aves.
  const targetLabels = new Set(sampleSources.filter(src => sampleClasses.get(src) === 'aves'));
  targetLabels.delete(shuffledSampleSources[0]);
  targetLabels.add(shuffledSampleSources[1]);

  const currentImage = page.locator('#teach-track .t-card[aria-hidden="false"] img');
  for (const src of shuffledSampleSources) {
    await expect(currentImage).toHaveAttribute('src', src);
    const answer = targetLabels.has(src) ? '#btn-yes' : '#btn-no';
    await page.locator(answer).evaluate(button => button.click());
    await page.clock.runFor(650);
  }
  await page.clock.runFor(320);

  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 10_000)));
  await page.locator('#s-thanks [data-go="check"]').evaluate(button => button.click());
  const check = page.locator('#s-check');
  expect(await imageSources(check.locator('.scan-card img'))).toEqual(shuffledSampleSources);
  await page.clock.runFor(960);
  await expectScaledScanCard(check);

  await page.clock.runFor(1480);
  await expect(check.locator('.scan-card.is-active img')).toHaveAttribute('src', shuffledSampleSources[1]);
  await expect(check.locator('.beam')).toHaveClass('beam ok');
  await expect(check.locator('.verdict-frame')).toHaveClass('verdict-frame ok');
  await expect(check.locator('.verdict-icon')).toHaveClass('verdict-icon bad');

  await page.clock.runFor(1480);
  await expect(check.locator('.scan-card.is-active img')).toHaveAttribute('src', shuffledSampleSources[2]);
  await expect(check.locator('.beam')).toHaveClass('beam bad');
  await expect(check.locator('.verdict-frame')).toHaveClass('verdict-frame bad');
  await expect(check.locator('.verdict-icon')).toHaveClass('verdict-icon ok');

  await page.clock.runFor(47 * 1480);
  await expect(check.locator('.scan-card.is-active img')).toHaveAttribute('src', shuffledSampleSources.at(-1));
  await expect(page.locator('#s-recap')).toBeHidden();
  await page.clock.runFor(1480);
  await expect(page.locator('#s-recap')).toBeVisible();
  expect(await imageSources(page.locator('#thumb-grid img')))
    .toEqual(shuffledSampleSources.filter(src => targetLabels.has(src)));
  await page.locator('#s-recap [data-go="predictIntro"]').evaluate(button => button.click());
  await page.locator('#s-predictIntro [data-go="predict"]').evaluate(button => button.click());

  const testSources = dataset.getTestImages(false).map(image => image.src);
  const shuffledTestSources = [...testSources.slice(1), testSources[0]];
  const predict = page.locator('#s-predict');
  const testImages = predict.locator('.scan-card img');
  expect(await imageSources(testImages)).toEqual(shuffledTestSources);
  await page.clock.runFor(960);
  await expectScaledScanCard(predict);
  await expect(predict.locator('.scan-card.is-active img')).toHaveAttribute('src', shuffledTestSources[0]);
  await expect(predict.locator('.beam')).toHaveClass('beam ok');
  await expect(predict.locator('.verdict-frame')).toHaveClass('verdict-frame ok');

  await page.clock.runFor(1830);
  await expect(predict.locator('.scan-card.is-active img')).toHaveAttribute('src', shuffledTestSources[1]);
  await expect(predict.locator('.beam')).toHaveClass('beam bad');
  await expect(predict.locator('.verdict-frame')).toHaveClass('verdict-frame bad');
  await expect(predict.locator('.verdict-icon')).toHaveClass('verdict-icon ok');
  await page.clock.runFor(23 * 1830);
  await expect(predict.locator('.scan-card.is-active img')).toHaveAttribute('src', shuffledTestSources.at(-1));
  await expect(page.locator('#s-results')).toBeHidden();
  await page.clock.runFor(1830);
  await expect(page.locator('#s-results')).toBeVisible();
  await page.clock.resume();

  await expect(page.locator('#score-value')).toHaveText('100%');
  expect(await imageSources(page.locator('#result-row img'))).toEqual(shuffledTestSources.slice(0, 5));

  await page.evaluate(() => { Math.random = () => 0.999999; });
  await page.locator('#s-results [data-go="predict"]').click();
  expect(await imageSources(testImages)).toEqual(shuffledTestSources);
  await page.locator('#s-predict [data-go="results"]').click();
  await page.locator('#btn-retrain').click();
  await page.clock.runFor(50_000);
  await expect(page.locator('#s-teach')).toBeVisible();
  await expect(page.locator('#learn-count')).toHaveText('50/50');
  expect(await imageSources(page.locator('#teach-track .t-card img'))).toEqual(shuffledSampleSources);
});
