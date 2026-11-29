import http from "node:http";
import {createReadStream, existsSync} from "node:fs";
import {realpath, stat} from "node:fs/promises";
import {spawn} from "node:child_process";
import {once} from "node:events";
import path from "node:path";
import puppeteer from "puppeteer-core";

const [sceneDir, rigDir, outputDir] = process.argv.slice(2);
const scene = await realpath(sceneDir), rig = await realpath(rigDir);
const types = {".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8",
  ".png":"image/png", ".webp":"image/webp", ".ttf":"font/ttf"};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1").pathname;
    const isRig = /^\/rig\/\d{4}\.png$/.test(url);
    const root = isRig ? rig : scene;
    const file = await realpath(path.join(root, url.slice(isRig ? 5 : 1) || "index.html"));
    const type = types[path.extname(file)];
    if (!file.startsWith(root + path.sep) || !type || !(await stat(file)).isFile()) throw Error("Missing asset");
    res.setHeader("Content-Type", type);
    const stream = createReadStream(file);
    stream.on("error", () => res.destroy());
    res.on("close", () => stream.destroy());
    stream.pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});

const browsers = [process.env.CHROME_PATH,
  path.join(process.env.ProgramFiles ?? "", "Google/Chrome/Application/chrome.exe"),
  path.join(process.env["ProgramFiles(x86)"] ?? "", "Microsoft/Edge/Application/msedge.exe"),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const executablePath = browsers.find(file => file && existsSync(file));
if (!executablePath) throw Error("Set CHROME_PATH to a Chrome, Chromium or Edge executable.");

let browser;
async function render(name, start, end) {
  const page = await browser.newPage();
  let encoder;
  try {
    await page.goto("http://127.0.0.1:" + server.address().port + "/?seal=crown", {waitUntil:"domcontentloaded"});
    encoder = spawn("ffmpeg", ["-hide_banner","-loglevel","error","-y",
      "-f","image2pipe","-framerate","60","-c:v","png","-i","pipe:0",
      "-vf","scale=1080:1920:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1",
      "-c:v","libx264","-preset","fast","-threads","5","-crf","15","-color_primaries","bt709",
      "-color_trc","bt709","-colorspace","bt709","-video_track_timescale","15360","-an",
      path.join(outputDir, name + ".mp4")], {windowsHide:true,stdio:["pipe","ignore","inherit"]});
    const finished = once(encoder, "close");
    finished.catch(() => {});
    encoder.stdin.on("error", () => {});
    for (let frame = start; frame < end; frame++) {
      const image = await page.evaluate(async number => {
        await window.renderFrame(number, "/rig/" + String(number).padStart(4, "0") + ".png");
        return document.querySelector("#screen").toDataURL("image/png").split(",")[1];
      }, frame);
      await new Promise((resolve, reject) => encoder.stdin.write(Buffer.from(image, "base64"),
        error => error ? reject(error) : resolve()));
      if ((frame-start)%90===0) console.log(name + " " + (frame-start) + "/" + (end-start));
    }
    encoder.stdin.end();
    if ((await finished)[0] !== 0) throw Error("FFmpeg could not encode " + name);
  } finally {
    if (encoder?.exitCode === null) encoder.kill();
    await page.close();
  }
}

try {
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  browser = await puppeteer.launch({executablePath, headless:true, pipe:true,
    defaultViewport:{width:1080,height:1920,deviceScaleFactor:1},
    args:["--disable-background-timer-throttling","--disable-renderer-backgrounding","--disable-extensions"]});
  const segments = await Promise.allSettled([render("front", 0, 386), render("reveal", 386, 554)]);
  for (const result of segments) if (result.status === "rejected") throw result.reason;
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
