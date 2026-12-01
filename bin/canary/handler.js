// Loads puppeteer-core from this layer and Chromium from the chrome-aws-lambda
// layer, then renders a page to PNG and PDF. This is the same pairing
// sidecar-browsershot runs in production.
//
// Lambda starts Node with --no-experimental-require-module and both packages
// are ESM-only, so require() fails. ESM resolution also ignores NODE_PATH, so
// import the layer files by absolute path.
const PUPPETEER_ENTRY = '/opt/nodejs/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const CHROMIUM_ENTRY = '/opt/nodejs/node_modules/@sparticuz/chromium/build/index.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

exports.handler = async () => {
    let browser;

    try {
        const { default: puppeteer } = await import(PUPPETEER_ENTRY);
        const { default: chromium } = await import(CHROMIUM_ENTRY);
        const pkg = require('puppeteer-core/package.json');

        // Same settings as resources/lambda/browsershot.js in sidecar-browsershot.
        chromium.setHeadlessMode = true;
        chromium.setGraphicsMode = false;

        browser = await puppeteer.launch({
            args: chromium.args,
            executablePath: await chromium.executablePath(),
            headless: 'shell',
        });

        const page = await browser.newPage();
        await page.setViewport({ width: 800, height: 600 });
        await page.setContent('<h1 style="font-family: sans-serif">sidecar-browsershot-layer canary</h1>');

        const heading = await page.$eval('h1', (el) => el.textContent);
        if (heading !== 'sidecar-browsershot-layer canary') {
            throw new Error(`Unexpected page content: ${heading}`);
        }

        const screenshot = Buffer.from(await page.screenshot({ type: 'png' }));
        if (!screenshot.subarray(0, 8).equals(PNG_SIGNATURE)) {
            throw new Error('Screenshot is not a PNG');
        }

        const pdf = Buffer.from(await page.pdf({ format: 'A4' }));
        if (pdf.subarray(0, 5).toString() !== '%PDF-') {
            throw new Error('PDF output does not start with %PDF-');
        }

        return {
            ok: true,
            puppeteerCoreVersion: pkg.version,
            browserVersion: await browser.version(),
            screenshotBytes: screenshot.length,
            pdfBytes: pdf.length,
        };
    } catch (e) {
        return {
            ok: false,
            error: e.stack || e.message,
        };
    } finally {
        if (browser) {
            await browser.close();
        }
    }
};
