const { test, expect } = require('playwright/test');
const dataset = require('../../public/assets/js/dataset.js');

const sampleClasses = new Map(dataset.getSampleImages(true).map((image) => [image.src, image.classId]));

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
  await page.locator('#btnStart').click();
  await expect(page.getByRole('heading', { name: 'Pilih Mode Permainanmu!' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Binary', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Kelompokkan', exact: true })).toBeVisible();
  await page.locator('[data-mode="binary"]').click();
  await expect(page.locator('#group-grid .group-card')).toHaveCount(5);
  await page.locator('#group-grid [data-group="aves"]').click();

  const teach = page.locator('#s-teach');
  const counter = teach.locator('#learn-count');
  await expect(counter).toHaveText('0/50');
  await expect(teach.getByRole('button', { name: 'Bukan Aves', exact: true })).toBeVisible();
  await teach.getByRole('button', { name: 'Aves', exact: true }).click();
  await expect(counter).toHaveText('1/50');
  await attachScreenshot(page, testInfo, 'UI-01 Binary setelah satu label');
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
  await startPrediction(page);

  const predict = page.locator('#mc-predict');
  await expect(predict.locator('.scan-card')).toHaveCount(25);
  await predict.locator('[data-mc-go="results"]').click();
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
