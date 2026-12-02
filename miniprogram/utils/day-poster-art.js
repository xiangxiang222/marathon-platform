// Original illustration for the calendar cover, composed at 1080 × 640.
const COVER_WIDTH = 1080;
const COVER_HEIGHT = 640;

function paintSky(ctx) {
  const sky = ctx.createLinearGradient(330, 75, 1100, 355);
  sky.addColorStop(0, "#2d2044");
  sky.addColorStop(0.32, "#46315e");
  sky.addColorStop(0.66, "#a987ae");
  sky.addColorStop(1, "#f0c5a8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);

  // The narrow cloud banks break only the lower rim of the rising sun.
  ctx.fillStyle = "#ffdbaf";
  ctx.beginPath();
  ctx.arc(930, 215, 85, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = "#e8b9aa";
  ctx.beginPath();
  ctx.moveTo(851, 255);
  ctx.bezierCurveTo(910, 253, 986, 251, 1053, 255);
  ctx.bezierCurveTo(980, 256, 918, 259, 851, 255);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(800, 273);
  ctx.bezierCurveTo(872, 269, 938, 270, 1003, 272);
  ctx.bezierCurveTo(943, 275, 849, 276, 800, 273);
  ctx.fill();
}

function paintHills(ctx) {
  // Three ridgelines at different distances share a low horizon.
  ctx.fillStyle = "#af8eab";
  ctx.beginPath();
  ctx.moveTo(0, 475);
  ctx.bezierCurveTo(160, 471, 400, 442, 480, 426);
  ctx.bezierCurveTo(603, 405, 675, 354, 738, 340);
  ctx.bezierCurveTo(774, 333, 795, 315, 830, 308);
  ctx.bezierCurveTo(848, 304, 873, 309, 898, 298);
  ctx.bezierCurveTo(928, 282, 942, 273, 964, 276);
  ctx.bezierCurveTo(1003, 281, 1024, 251, 1080, 235);
  ctx.lineTo(1080, 640);
  ctx.lineTo(0, 640);
  ctx.fill();

  ctx.fillStyle = "#896e96";
  ctx.beginPath();
  ctx.moveTo(0, 483);
  ctx.bezierCurveTo(125, 468, 267, 465, 315, 458);
  ctx.bezierCurveTo(485, 431, 593, 420, 702, 371);
  ctx.bezierCurveTo(765, 342, 812, 351, 868, 333);
  ctx.bezierCurveTo(904, 321, 946, 328, 980, 314);
  ctx.bezierCurveTo(1015, 300, 1056, 297, 1080, 301);
  ctx.lineTo(1080, 640);
  ctx.lineTo(0, 640);
  ctx.fill();

  const field = ctx.createLinearGradient(400, 390, 1040, 535);
  field.addColorStop(0, "#50385e");
  field.addColorStop(1, "#584663");
  ctx.fillStyle = field;
  ctx.beginPath();
  ctx.moveTo(0, 434);
  ctx.bezierCurveTo(287, 440, 425, 461, 592, 402);
  ctx.bezierCurveTo(706, 362, 795, 385, 913, 359);
  ctx.bezierCurveTo(1003, 339, 1042, 356, 1080, 347);
  ctx.lineTo(1080, 640);
  ctx.lineTo(0, 640);
  ctx.fill();
}

// Each lane turns at the same bend. Its width contracts towards the back straight.
function laneBoundary(ctx, across, reverse) {
  const nearX = -230 + 1192 * across;
  if (reverse) {
    // Called while filling the track, immediately after tracing its outer edge.
    ctx.bezierCurveTo(788, 365 - across * 5, 858 + across * 237, 371 + across * 7, 853 + across * 240, 392 + across * 19);
    ctx.bezierCurveTo(857 + across * 236, 464 + across * 8, 210 + across * 1025, 493 + across * 11, nearX, 650);
  } else {
    ctx.moveTo(nearX, 650);
    ctx.bezierCurveTo(210 + across * 1025, 493 + across * 11, 857 + across * 236, 464 + across * 8, 853 + across * 240, 392 + across * 19);
    ctx.bezierCurveTo(858 + across * 237, 371 + across * 7, 788, 365 - across * 5, 565, 384);
  }
}

function paintTrack(ctx) {
  const track = ctx.createLinearGradient(150, 655, 1010, 372);
  track.addColorStop(0, "#4e3968");
  track.addColorStop(0.52, "#86669b");
  track.addColorStop(1, "#c29ab3");
  ctx.fillStyle = track;
  ctx.beginPath();
  // Close the track between the two outer boundaries at the lower edge.
  laneBoundary(ctx, 0, false);
  laneBoundary(ctx, 1, true);
  ctx.closePath();
  ctx.fill();

  const laneInk = ctx.createLinearGradient(0, 630, 1040, 386);
  laneInk.addColorStop(0, "#a58ab8");
  laneInk.addColorStop(0.78, "#e2c6d0");
  laneInk.addColorStop(1, "#f0d5cd");
  ctx.strokeStyle = laneInk;
  for (let lane = 0; lane <= 6; lane += 1) {
    const across = lane / 6;
    ctx.lineWidth = lane === 0 || lane === 6 ? 2.4 : 1.7;
    ctx.beginPath();
    laneBoundary(ctx, across, false);
    ctx.stroke();
  }
}

// A pair of runners in opposite strides provides scale at the turn.
function paintRunner(ctx, x, y, size, singlet, stride) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = "#49314b";
  ctx.strokeStyle = "#49314b";
  ctx.lineWidth = 2.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.arc(3, -24, 2.7, 0, 2 * Math.PI);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1, -10);
  ctx.lineTo(stride * 6, -5);
  ctx.lineTo(stride * 10, -8);
  ctx.moveTo(-1, -10);
  ctx.lineTo(-stride * 5, -5);
  ctx.lineTo(-stride * 10, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.lineTo(-stride * 5, -15);
  ctx.lineTo(-stride * 9, -17);
  ctx.stroke();
  ctx.strokeStyle = singlet;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(1, -20);
  ctx.lineTo(-2, -12);
  ctx.stroke();
  ctx.strokeStyle = "#49314b";
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(2, -19);
  ctx.lineTo(stride * 6, -15);
  ctx.lineTo(stride * 10, -20);
  ctx.stroke();
  ctx.restore();
}

function paintTrackCover(ctx) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, COVER_WIDTH, COVER_HEIGHT);
  ctx.clip();
  paintSky(ctx);
  paintHills(ctx);
  paintTrack(ctx);
  paintRunner(ctx, 855, 463, 0.95, "#f7d8c4", 1);
  paintRunner(ctx, 792, 484, 1.15, "#f6ad85", -1);

  // A continuous dusk tone under the masthead keeps white type legible.
  const shade = ctx.createLinearGradient(250, 240, 795, 360);
  shade.addColorStop(0, "#2d2044");
  shade.addColorStop(0.55, "rgba(45,32,68,0.86)");
  shade.addColorStop(0.72, "rgba(45,32,68,0.61)");
  shade.addColorStop(1, "rgba(45,32,68,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);
  ctx.restore();
}

module.exports = { paintTrackCover };
