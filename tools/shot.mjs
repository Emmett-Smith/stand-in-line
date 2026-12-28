// Pictures of the page from a private headless browser. node tools/shot.mjs URL WxH  "js" waitMs out.png  ["js" waitMs out.png ...]
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const [url, size, ...steps] = process.argv.slice(2),
  [w, h] = size.split("x").map(Number),
  dir = mkdtempSync(tmpdir() + "/shot-");
const chrome = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [
    "--headless=new",
    "--no-first-run",
    "--use-angle=metal",
    "--remote-debugging-pipe",
    "--user-data-dir=" + dir,
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
);
const wait = new Map();
let seq = 0,
  rest = "";
const logs = [];
chrome.stdio[4].setEncoding("utf8");
chrome.stdio[4].on("data", (c) => {
  rest += c;
  const m = rest.split("\0");
  rest = m.pop();
  for (const r of m) {
    if (!r) continue;
    const x = JSON.parse(r);
    if (wait.has(x.id)) {
      wait.get(x.id)(x);
      wait.delete(x.id);
    } else if (x.method === "Runtime.exceptionThrown")
      logs.push(x.params.exceptionDetails.exception?.description || x.params.exceptionDetails.text);
  }
});
const call = (method, params = {}, sessionId) =>
  new Promise((ok, no) => {
    const id = ++seq;
    const t = setTimeout(() => no(Error("timeout " + method)), 90000);
    wait.set(id, (r) => {
      clearTimeout(t);
      r.error ? no(Error(r.error.message)) : ok(r.result);
    });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });
try {
  const { targetInfos } = await call("Target.getTargets"),
    { sessionId } = await call("Target.attachToTarget", {
      targetId: targetInfos.find((t) => t.type === "page").targetId,
      flatten: true,
    }),
    page = (m, p) => call(m, p, sessionId);
  await page("Runtime.enable");
  await page("Page.enable");
  await page("Emulation.setDeviceMetricsOverride", {
    width: w,
    height: h,
    deviceScaleFactor: +(process.env.DPR || 1),
    mobile: w < 600,
  });
  await page("Page.navigate", { url });
  await new Promise((r) => setTimeout(r, 1800));
  for (let i = 0; i < steps.length; i += 3) {
    const r = await page("Runtime.evaluate", {
      expression: steps[i] || "0",
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) logs.push(r.exceptionDetails.exception?.description);
    else if (r.result.value !== undefined) console.log(JSON.stringify(r.result.value));
    await new Promise((r) => setTimeout(r, +steps[i + 1]));
    if (steps[i + 2]) {
      const s = await page("Page.captureScreenshot", {
        format: steps[i + 2].endsWith("jpg") ? "jpeg" : "png",
        ...(steps[i + 2].endsWith("jpg") ? { quality: 88 } : {}),
      });
      writeFileSync(steps[i + 2], Buffer.from(s.data, "base64"));
    }
  }
  if (logs.length) console.log("PAGE ERRORS", logs.join("\n"));
} catch (e) {
  console.log("failed", e.message, logs.join("\n"));
  process.exitCode = 1;
} finally {
  chrome.kill();
  setTimeout(() => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {}
    process.exit();
  }, 400);
}
