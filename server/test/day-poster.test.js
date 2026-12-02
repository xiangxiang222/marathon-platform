const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { renderDayPoster, posterFacts, raceLine } = require("../../miniprogram/utils/day-poster");

test("a day poster names the weekday and keeps the race on one line", () => {
  const facts = posterFacts("2026-10-25");
  assert.equal(facts.month, "十月");
  assert.equal(facts.day, "25");
  assert.equal(facts.weekday, "星期日");
  assert.equal(
    raceLine({ city: "普洱市", distanceLabels: ["半程马拉松"], regStatus: "报名时间未公布" }),
    "普洱市  ·  半程马拉松"
  );
  assert.equal(raceLine({ city: "杭州", kindLabels: ["越野"], regStatus: "待开赛" }), "杭州  ·  越野");
});

// Record the type painted into the bitmap without requiring a native Canvas dependency in CI.
function renderTexts(races, lunar) {
  const texts = [];
  const gradient = () => ({ addColorStop() {} });
  const context = new Proxy({
    font: "10px sans-serif",
    measureText(text) {
      const size = Number(this.font.match(/([\d.]+)px/)[1]);
      return { width: Array.from(String(text)).length * size };
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, size: Number(this.font.match(/([\d.]+)px/)[1]) });
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient
  }, { get: (canvas, key) => key in canvas ? canvas[key] : () => {} });
  const canvas = { getContext: () => context };
  const size = renderDayPoster(canvas, { date: "2026-12-06", races, lunar });
  assert.equal(canvas.width, size.width);
  assert.equal(canvas.height, size.height);
  return { ...size, texts };
}

test("the exported bitmap leads with a visible Tongpao wordmark, even for a single race", () => {
  const { width, texts } = renderTexts([{ name: "深圳马拉松" }], "廿八");
  const brand = texts.find(line => line.text === "同跑");
  const event = texts.find(line => line.text === "深圳马拉松");
  assert.ok(brand && event && texts.indexOf(brand) < texts.indexOf(event));
  assert.ok(brand.size >= width * 0.045 && brand.size > event.size, "brand must read at phone share size");
  assert.ok(texts.some(line => line.text.includes("廿八")));
});

test("a dense race day keeps wrapped titles and its last race inside the exported image", () => {
  const races = Array.from({ length: 24 }, (_, index) => ({ name: "场次" + String(index + 1).padStart(2, "0") + "山地马拉松" }));
  races[9].name += "暨环湖国际山径挑战赛青年公开组和成年公开组与跨区域山野接力团体赛冬季总决赛";
  races[9].city = "杭州";
  races[9].distanceLabels = ["全程马拉松", "半程马拉松", "青少年山径接力", "亲子体验组", "轮椅马拉松"];
  const one = renderTexts([races[0]]);
  const many = renderTexts(races);
  assert.ok(many.height > one.height && many.width === one.width);
  const titles = many.texts.filter(line => line.text.startsWith("场次"));
  assert.deepEqual(titles.map(line => line.text.slice(0, 4)), races.map(race => race.name.slice(0, 4)));
  assert.ok(titles.every((line, index) => !index || line.y > titles[index - 1].y));
  const printed = many.texts.map(line => line.text).join("");
  assert.ok(printed.includes(races[9].name));
  assert.ok(printed.includes(raceLine(races[9])));
  assert.ok(titles.at(-1).y + titles.at(-1).size < many.height);
  assert.ok(many.texts.every(line => !/undefined|null/.test(line.text)));
});

test("the website ships the same calendar poster and artwork as the mini program", () => {
  const script = path.resolve(__dirname, "../../scripts/sync-day-poster.cjs");
  execFileSync(process.execPath, [script, "--check"], { stdio: "pipe" });
});
