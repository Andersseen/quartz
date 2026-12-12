import { mkdir, writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { dirname } from 'node:path';
import { screenReaderTest } from '@guidepup/playwright';
import { expect, type Page } from '@playwright/test';

type Observation = { action: string; phrase: string; itemText: string; log: string[] };
type Observe = (action: string, press: () => Promise<void>) => Promise<Observation>;

const test = screenReaderTest.extend<{ observe: Observe }>({
  observe: async ({ screenReader, browser, browserName, page }, use, info) => {
    const observations: Observation[] = [];
    await use(async (action, press) => {
      await screenReader.clearSpokenPhraseLog();
      const { spokenPhrase, itemText } = await screenReader.capture(press, {
        capture: true,
        retries: 0,
      });
      const observation = {
        action,
        phrase: spokenPhrase,
        itemText,
        log: await screenReader.spokenPhraseLog(),
      };
      observations.push(observation);
      return observation;
    });

    const file = info.outputPath('speech.json');
    await mkdir(dirname(file), { recursive: true });
    await writeFile(
      file,
      JSON.stringify(
        {
          sourceSha: process.env.QUARTZ_REVIEW_SHA ?? null,
          scenario: info.title,
          status: info.status,
          platform: process.platform,
          osRelease: release(),
          reader: screenReader.name,
          readerVersion: screenReader.version,
          browser: browserName,
          browserVersion: browser.version(),
          route: new URL(page.url()).pathname,
          observations,
        },
        null,
        2,
      ) + '\n',
    );
    await info.attach('Speech evidence', { path: file, contentType: 'application/json' });
  },
});

function normalizeSpeech(phrase: string): string {
  return phrase.replace(/\s+/g, ' ').trim().toLowerCase();
}

async function openDemo(page: Page, path: string): Promise<void> {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  expect(response?.ok()).toBe(true);
  await expect(page.locator('app-root[ng-version]')).toBeAttached();
  await expect(page.locator('[ngh]')).toHaveCount(0);
}

test('speech capture distinguishes a live announcement from visible text', async ({
  page,
  screenReader,
  observe,
}) => {
  await page.route('**/screen-reader-probe', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><title>Speech probe</title>
        <button id="speak">Announce</button><button id="silent">Update</button>
        <div id="status" role="status"></div><div id="text"></div>
        <script>
          document.querySelector('#speak').onclick = () => {
            document.querySelector('#status').textContent = 'Speech probe complete';
          };
          document.querySelector('#silent').onclick = () => {
            document.querySelector('#text').textContent = 'Unannounced probe complete';
          };
        </script></html>`,
    }),
  );
  await page.goto('/screen-reader-probe');
  await screenReader.navigateToWebContent();
  const speak = page.getByRole('button', { name: 'Announce' });
  await observe('Focus Announce', () => speak.focus());
  await expect(speak).toBeFocused();
  const spoken = await observe('Activate Announce', () => speak.press('Enter'));
  expect(normalizeSpeech(spoken.phrase)).toContain('speech probe complete');
  const silent = page.getByRole('button', { name: 'Update' });
  await observe('Focus Update', () => silent.focus());
  await expect(silent).toBeFocused();
  const speech = await observe('Activate Update', () => silent.press('Enter'));
  await expect(page.getByText('Unannounced probe complete')).toBeVisible();
  expect(normalizeSpeech(speech.phrase)).not.toContain('unannounced probe complete');
});

test('toast announces success without moving focus', async ({ page, screenReader, observe }) => {
  await openDemo(page, '/components/toast');
  const trigger = page.getByRole('button', { name: 'Show Toast with Title' });
  await expect(trigger).toBeVisible();
  await screenReader.navigateToWebContent();
  const focused = await observe('Focus toast trigger', () => trigger.focus());
  expect(normalizeSpeech(focused.phrase)).toContain('show toast with title');
  const phrase = await observe('Activate toast trigger', () => trigger.press('Enter'));
  expect(
    normalizeSpeech(phrase.phrase).match(/your changes have been saved successfully/g),
  ).toHaveLength(1);
  await expect(trigger).toBeFocused();
});

test('tooltip describes the focused Instant button', async ({ page, screenReader, observe }) => {
  await openDemo(page, '/components/tooltip');
  const trigger = page.getByRole('button', { name: 'Instant', exact: true });
  await expect(trigger).toBeVisible();
  await screenReader.navigateToWebContent();
  const phrase = await observe('Focus Instant', () => trigger.focus());
  expect(normalizeSpeech(phrase.phrase)).toContain('instant');
  expect(normalizeSpeech(phrase.phrase)).toContain('fast feedback');
  await expect(trigger).toBeFocused();
});

test('overlay exposes its first action to speech and restores focus', async ({
  page,
  screenReader,
  observe,
}, info) => {
  await openDemo(page, '/components/overlay');
  const trigger = page.getByRole('button', { name: 'Open menu' });
  const action = page
    .getByRole('group', { name: 'Actions' })
    .getByRole('button', { name: /^Edit/ });
  await expect(trigger).toBeVisible();
  await screenReader.navigateToWebContent();
  await observe('Focus overlay trigger', () => trigger.focus());
  await expect(trigger).toBeFocused();

  const opened = await observe('Open the overlay', () => trigger.press('Enter'));
  await expect(action).toBeFocused();
  // VoiceOver sometimes captures a button hint as the caption. In that case the
  // native cursor's item text identifies the control without sending another OS shortcut.
  const exposed =
    info.project.name === 'voiceover' ? [opened.phrase, opened.itemText].join(' ') : opened.phrase;
  expect(normalizeSpeech(exposed)).toMatch(/\bedit\b/);

  await observe('Dismiss the overlay', () => action.press('Escape'));
  await expect(action).toHaveCount(0);
  await expect(trigger).toBeFocused();
});
