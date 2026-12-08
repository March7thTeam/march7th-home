import { launch } from './cdp.mjs';
const [file, out, w = '1440', h = '520'] = process.argv.slice(2);
const b = await launch();
const p = await b.newPage({ width: +w, height: +h, deviceScaleFactor: 1, mobile: false });
await p.goto('file://' + file); await p.sleep(800);
await p.screenshot(out); await b.close();
