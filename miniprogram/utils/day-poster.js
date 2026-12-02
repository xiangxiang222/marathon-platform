const { paintTrackCover } = require("./day-poster-art");

const WIDTH = 1080;
const STACK = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif';
const MONTHS = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const WEEKS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const PAPER = "#fbf9f6";
const INK = "#2d2435";
const MUTED = "#635d66";
const RULE = "#dbd4db";
const PLUM = "#5d427c";
const HEADER = 640;
const LIST_HEADING = 148;
const FOOTER = 130;
const MARGIN = 68;
const TEXT_X = 162;
const NAME_FONT = "600 42px " + STACK;
const META_FONT = "400 31px " + STACK;

function posterFacts(date) {
  const [year, month, day] = String(date || "").split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return {
    year,
    month: MONTHS[month - 1] || "",
    day: String(day || ""),
    weekday: WEEKS[weekday] || ""
  };
}

function raceLine(race) {
  const bits = [];
  if (race && race.city) bits.push(race.city);
  const distances = race && race.distanceLabels && race.distanceLabels.length ? race.distanceLabels : race && race.kindLabels;
  if (distances && distances.length) bits.push(distances.join(" / "));
  return bits.join("  ·  ");
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let current = "";
  for (const character of text) {
    if (current && ctx.measureText(current + character).width > maxWidth) {
      lines.push(current);
      current = "";
    }
    current += character;
  }
  lines.push(current);
  return lines;
}

function measureRows(ctx, races) {
  const textWidth = WIDTH - TEXT_X - MARGIN;
  return (races || []).map((race, index) => {
    ctx.font = NAME_FONT;
    const name = wrapText(ctx, race.name || "", textWidth);
    ctx.font = META_FONT;
    const metadata = raceLine(race);
    const details = metadata ? wrapText(ctx, metadata, textWidth) : [];
    const height = 60 + name.length * 57 + (details.length ? 8 + details.length * 43 : 0);
    return { index, name, details, height };
  });
}

// The wordmark uses the same pair of rounded, -24° sheared bars as BrandWordmark.
function paintBrand(ctx, x, y, size, color) {
  const unit = size / 14;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit, unit);
  ctx.fillStyle = color;
  function slash(left, height) {
    const skew = Math.tan(-24 * Math.PI / 180);
    ctx.save();
    ctx.transform(1, 0, skew, 1, left - skew * height / 2, 1);
    ctx.beginPath();
    ctx.arc(2, 2, 2, Math.PI, 2 * Math.PI);
    ctx.arc(2, height - 2, 2, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  slash(2, 12);
  slash(9, 9);
  ctx.restore();
  ctx.font = "700 " + size + "px " + STACK;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("同跑", x + size + size * 0.24, y + size / 2);
}

function paintHeader(ctx, facts, lunar) {
  paintTrackCover(ctx);
  paintBrand(ctx, MARGIN, 56, 72, "#ffffff");
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#f5e8fa";
  ctx.font = "500 34px " + STACK;
  ctx.fillText("赛事日历", 355, 103);
  ctx.fillStyle = "#c3aecf";
  ctx.fillRect(331, 68, 2, 46);

  ctx.fillStyle = "#f9d4b0";
  ctx.font = "600 42px " + STACK;
  ctx.fillText(facts.year + " 年  /  " + facts.month, MARGIN, 255);
  ctx.fillStyle = "#ffffff";
  ctx.font = '600 244px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(facts.day.padStart(2, "0"), MARGIN - 10, 467);
  ctx.font = "600 38px " + STACK;
  ctx.fillText(facts.weekday, MARGIN, 555);
  if (lunar) {
    const separator = MARGIN + ctx.measureText(facts.weekday).width + 25;
    ctx.fillStyle = "#bda8c8";
    ctx.fillRect(separator, 526, 2, 32);
    ctx.fillStyle = "#f3e8f6";
    ctx.font = "400 34px " + STACK;
    ctx.fillText(lunar, separator + 24, 554);
  }
}

function paintBody(ctx, rows, end) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, HEADER, WIDTH, end - HEADER);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PLUM;
  ctx.fillRect(MARGIN, HEADER + 59, 8, 38);
  ctx.font = "700 46px " + STACK;
  ctx.fillStyle = INK;
  ctx.fillText("当日开赛", MARGIN + 28, HEADER + 96);
  ctx.font = "600 33px " + STACK;
  ctx.textAlign = "right";
  ctx.fillStyle = PLUM;
  ctx.fillText(rows.length + " 场", WIDTH - MARGIN, HEADER + 93);
  ctx.fillStyle = "#bcadbf";
  ctx.fillRect(MARGIN, HEADER + LIST_HEADING - 6, WIDTH - 2 * MARGIN, 2);
  ctx.textAlign = "left";
  let y = HEADER + LIST_HEADING;
  for (const row of rows) {
    ctx.fillStyle = PLUM;
    ctx.font = 'italic 500 36px Georgia, serif';
    ctx.fillText(String(row.index + 1).padStart(2, "0"), MARGIN, y + 65);
    ctx.font = NAME_FONT;
    ctx.fillStyle = INK;
    row.name.forEach((line, index) => ctx.fillText(line, TEXT_X, y + 67 + index * 57));
    ctx.font = META_FONT;
    ctx.fillStyle = MUTED;
    row.details.forEach((line, index) =>
      ctx.fillText(line, TEXT_X, y + 67 + (row.name.length - 1) * 57 + 53 + index * 43)
    );
    y += row.height;
    if (row.index + 1 < rows.length) {
      ctx.fillStyle = RULE;
      ctx.fillRect(MARGIN, y, WIDTH - 2 * MARGIN, 2);
    }
  }
}

function paintFooter(ctx, y, date) {
  ctx.fillStyle = "#302342";
  ctx.fillRect(0, y, WIDTH, FOOTER);
  paintBrand(ctx, MARGIN, y + 42, 43, "#f8f2ff");
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e4d9ea";
  ctx.font = "500 30px " + STACK;
  ctx.fillText(date.replace(/-/g, "."), WIDTH - MARGIN, y + FOOTER / 2);
}

function renderDayPoster(canvas, input) {
  const date = (input && input.date) || "";
  const facts = posterFacts(date);
  canvas.width = WIDTH;
  const rows = measureRows(canvas.getContext("2d"), input && input.races);
  const end = HEADER + LIST_HEADING + rows.reduce((sum, row) => sum + row.height, 0) + 22;
  canvas.height = end + FOOTER;
  const ctx = canvas.getContext("2d");
  paintHeader(ctx, facts, input && input.lunar);
  paintBody(ctx, rows, end);
  paintFooter(ctx, end, date);
  return { width: WIDTH, height: canvas.height };
}

module.exports = { renderDayPoster, posterFacts, raceLine };
