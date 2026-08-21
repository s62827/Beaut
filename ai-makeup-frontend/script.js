var videoElement   = document.getElementById('video-element');
var canvasElement  = document.getElementById('output-canvas');
var canvasCtx      = canvasElement.getContext('2d');
var loadingOverlay = document.getElementById('loading-overlay');
var startScreen    = document.getElementById('start-screen');
var appContent     = document.getElementById('app-content');
var initBtn        = document.getElementById('init-btn');
var compareBtn     = document.getElementById('compare-btn');
var analyzeBtn     = document.getElementById('ai-analyze-btn');
var scanBar        = document.getElementById('scan-bar');
var aiPanel        = document.getElementById('ai-result-panel');
var aiText         = document.getElementById('ai-analysis-text');

// 後端代理位址：預設打「目前這個網頁的來源」+ /api/analyze（同源部署時就不用改）
// 如果前後端不同網域，可在頁面載入前設定 window.AI_BACKEND_URL 覆蓋
var BACKEND_URL = window.AI_BACKEND_URL || (window.location.origin + "/api/analyze");
var showMakeup = true;
var showGuides = false;
var lastLandmarks = null;
var RENDER_MAX_WIDTH = 640; // 妝容繪製畫布的最大寬度，避免手機高解析度鏡頭讓模糊暈染比例失真

var lipColors = [
    { id: 'l1', name: '經典正紅',   color: '#9F1C24', price: 1200, subtitle: '絲絨唇膏' },
    { id: 'l2', name: '橘調正紅',   color: '#D2401F', price: 1150, subtitle: '緞光唇膏' },
    { id: 'l3', name: '奶茶裸粉',   color: '#AD7A6C', price: 780,  subtitle: '霧面唇膏' },
    { id: 'l4', name: '玫瑰豆沙',   color: '#B66862', price: 1250, subtitle: '潤澤唇膏' },
    { id: 'l5', name: '亮橘紅',     color: '#E2432B', price: 980,  subtitle: '持久霧唇膏' }
];

var eyeColors = [
    { id: 'e1', name: '大地棕',     color: '#8B6552', price: 680,  subtitle: '霧面眼影' },
    { id: 'e2', name: '裸粉玫瑰',   color: '#C99385', price: 2200, subtitle: '四色眼影盤' },
    { id: 'e3', name: '玫瑰裸色',   color: '#BE9284', price: 2100, subtitle: '大地系眼影盤' },
    { id: 'e4', name: '香檳金',     color: '#CBA876', price: 1450, subtitle: '雙色珠光眼影' }
];

var baseColors = [
    { id: 'b0', name: '白皙淨透',   color: '#F3DCC0', price: 1690, subtitle: '輕透粉底液' },
    { id: 'b1', name: '中性偏黃',   color: '#E6C6A2', price: 1750, subtitle: '持久粉底液' },
    { id: 'b2', name: '沙色自然',   color: '#D9AC82', price: 1650, subtitle: '持妝粉底液' },
    { id: 'b3', name: '自然透亮',   color: '#E0BC90', price: 1780, subtitle: '水潤粉底液' },
    { id: 'b4', name: '蜜糖膚色',   color: '#C8935F', price: 1180, subtitle: '控油粉底液' }
];

var activeLipColor = null;  var activeLipId  = null;
var activeEyeColor = null;  var activeEyeId  = null;
var activeBaseColor = null; var activeBaseId = null;

var UPPER_LIP = [61,185,40,39,37,0,267,269,270,409,291,308,415,310,311,312,13,82,81,80,191,78];
var LOWER_LIP = [61,146,91,181,84,17,314,405,321,375,291,308,324,318,402,317,14,87,178,88,95,78];
var FACE_OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
var LEFT_EYE_REGION  = [226,247,30,29,27,28,56,190,243,133,173,157,158,159,160,161,246,33,7,163,144,145,153,154,155];
var RIGHT_EYE_REGION = [463,414,286,258,257,259,260,467,446,362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382];

// 只取上眼瞼那條線（不含下眼瞼），眼影範圍會用這條線再往上「長」出眼皮區域，
// 避免用整圈眼睛輪廓填色時把虹膜/眼白也蓋到
var LEFT_UPPER_LID  = [33,246,161,160,159,158,157,173,133];
var RIGHT_UPPER_LID = [263,466,388,387,386,385,384,398,362];

function hexToRgb(hex) {
    return { r: parseInt(hex.slice(1,3),16), g: parseInt(hex.slice(3,5),16), b: parseInt(hex.slice(5,7),16) };
}

function tracePath(ctx, points, W, H) {
    var n = points.length;
    var pts = points.map(function(p) { return { x: p.x * W, y: p.y * H }; });
    // 原本用直線把關鍵點連起來；額頭這種區域關鍵點間距很大（只有兩三個點
    // 撐開整條額頭寬度），直線段本身就是一條直的邊，套再多模糊也只是把
    // 那條直邊「化開」、邊界本身的走向還是直的，跟額頭自然的弧度不符，
    // 在平滑無陰影的額頭上特別容易被看出一條線。改成「每個關鍵點當控制點，
    // 往下一點的中點畫二次貝茲曲線」，讓路徑在每個點自然轉彎成弧線，
    // 關鍵點稀疏時也不會出現直線切邊。
    var start = { x: (pts[0].x + pts[n - 1].x) / 2, y: (pts[0].y + pts[n - 1].y) / 2 };
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (var i = 0; i < n; i++) {
        var cur = pts[i];
        var next = pts[(i + 1) % n];
        var mid = { x: (cur.x + next.x) / 2, y: (cur.y + next.y) / 2 };
        ctx.quadraticCurveTo(cur.x, cur.y, mid.x, mid.y);
    }
    ctx.closePath();
}

// 重複使用同一批離屏畫布，避免每一影格都 new 一堆 canvas 拖垮效能
var scratchCanvases = {};
function getScratchCanvas(key, W, H) {
    var c = scratchCanvases[key];
    if (!c) { c = document.createElement('canvas'); scratchCanvases[key] = c; }
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    return c;
}

// 原本靠 ctx.filter 的 CSS blur 做羽化；實測在部分行動瀏覽器上不管把模糊
// 半徑調多大都完全沒有效果（filter 沒有真的生效），導致邊緣一直是硬的。
// 改成完全不依賴 filter 的做法：把同一個形狀往「重心」方向一圈一圈縮小，
// 疊很多層（steps 層），每一層都用同一個很低的透明度。疊圖時透明度會自然
// 複合——最外圈只被 1 層蓋到，幾乎看不見；越靠中心被越多層蓋到，濃度越高，
// 疊出平滑的漸層。純粹是圖形合成的數學（source-over alpha 疊加），
// 不管瀏覽器支不支援模糊濾鏡都保證會生效。
//
// featherRatio 控制縮小的範圍（0~1，例如 0.4 代表最內圈縮到只剩 60% 大小，
// 範圍越大羽化帶越寬）；maxAlpha 是疊滿 steps 層後、正中心逼近的總透明度。
function fillFeathered(ctx, pts, W, H, rgb, maxAlpha, featherRatio, steps) {
    steps = steps || 16;
    var cx = 0, cy = 0;
    pts.forEach(function(p) { cx += p.x; cy += p.y; });
    cx /= pts.length; cy /= pts.length;

    // 疊 steps 層、每層透明度 a 之後，中心的複合透明度 = 1-(1-a)^steps，
    // 反推出每層要用的 a 才能讓最終正好逼近 maxAlpha
    var a = 1 - Math.pow(1 - maxAlpha, 1 / steps);

    ctx.save();
    ctx.fillStyle = 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';
    ctx.globalAlpha = a;
    for (var i = 0; i < steps; i++) {
        var k = i / (steps - 1); // 0：最外圈（原尺寸）→ 1：最內圈（縮最多）
        var scale = 1 - featherRatio * k;
        var scaledPts = pts.map(function(p) {
            return { x: cx + (p.x - cx) * scale, y: cy + (p.y - cy) * scale };
        });
        tracePath(ctx, scaledPts, W, H);
        ctx.fill();
    }
    ctx.restore();
}

// 用上眼瞼的點往上位移，圍出一塊眼皮範圍（不含眼球開口）
function buildEyelidPolygon(lm, upperIdx) {
    var pts = upperIdx.map(function(i) { return lm[i]; });
    var eyeWidth = dist(pts[0], pts[pts.length - 1]);
    // 原本 0.45 常暈到眉骨；收到 0.32，範圍落在眼摺附近，比較貼近真實眼影上色區
    var lift = eyeWidth * 0.32;
    var topEdge = pts.map(function(p) { return { x: p.x, y: p.y - lift }; }).reverse();
    // 分開回傳睫毛線（pts）跟最上緣（topEdge），供漸層遮罩取兩端座標
    return { all: pts.concat(topEdge), lashY: pts[Math.floor(pts.length / 2)].y, topY: topEdge[Math.floor(topEdge.length / 2)].y };
}

// ---------- 本地膚色 / 臉型量化分析（不需呼叫任何雲端 API） ----------

function dist(p1, p2) { return Math.hypot(p1.x - p2.x, p1.y - p2.y); }

// sRGB -> CIE Lab，用來做比「肉眼 RGB 距離」更準的膚色比對
function rgbToLab(r, g, b) {
    function pivotRgb(n) { n /= 255; return n > 0.04045 ? Math.pow((n + 0.055) / 1.055, 2.4) : n / 12.92; }
    var rl = pivotRgb(r), gl = pivotRgb(g), bl = pivotRgb(b);
    var x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
    var y = (rl * 0.2126 + gl * 0.7152 + bl * 0.0722) / 1.0;
    var z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;
    function pivotXyz(n) { return n > 0.008856 ? Math.pow(n, 1 / 3) : (7.787 * n) + (16 / 116); }
    var fx = pivotXyz(x), fy = pivotXyz(y), fz = pivotXyz(z);
    return { l: (116 * fy) - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

function labDistance(a, b) { return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b); }

// 在額頭與左右臉頰各取一小塊像素平均，避開眼睛/嘴唇/髮際
function sampleSkinTone(lm, video) {
    var w = video.videoWidth, h = video.videoHeight;
    var off = document.createElement('canvas');
    off.width = w; off.height = h;
    var ctx = off.getContext('2d');
    ctx.drawImage(video, 0, 0, w, h);
    var points = [151, 50, 280]; // 眉心上方、左臉頰、右臉頰
    var r = 0, g = 0, b = 0, n = 0;
    points.forEach(function(idx) {
        var pt = lm[idx];
        var x = Math.max(0, Math.round(pt.x * w) - 3);
        var y = Math.max(0, Math.round(pt.y * h) - 3);
        var data = ctx.getImageData(x, y, 6, 6).data;
        for (var i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    });
    return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
}

function averageRgb(samples) {
    var sum = samples.reduce(function(a, s) { return { r: a.r + s.r, g: a.g + s.g, b: a.b + s.b }; }, { r: 0, g: 0, b: 0 });
    var n = samples.length;
    return { r: Math.round(sum.r / n), g: Math.round(sum.g / n), b: Math.round(sum.b / n) };
}

function mostFrequent(arr) {
    var counts = {}, best = arr[0], bestCount = 0;
    arr.forEach(function(v) { counts[v] = (counts[v] || 0) + 1; if (counts[v] > bestCount) { bestCount = counts[v]; best = v; } });
    return best;
}

function matchBaseColor(rgb) {
    var targetLab = rgbToLab(rgb.r, rgb.g, rgb.b);
    var best = baseColors[0], bestDist = Infinity;
    baseColors.forEach(function(bc) {
        var c = hexToRgb(bc.color);
        var d = labDistance(targetLab, rgbToLab(c.r, c.g, c.b));
        if (d < bestDist) { bestDist = d; best = bc; }
    });
    return best;
}

// 粗略估計冷暖調：Lab 的 a*(紅綠) / b*(黃藍) 比值，非醫療級精準判斷
function estimateUndertone(rgb) {
    var lab = rgbToLab(rgb.r, rgb.g, rgb.b);
    var ratio = lab.b !== 0 ? lab.a / lab.b : 0;
    if (ratio > 0.75) return '冷';
    if (ratio < 0.45) return '暖';
    return '中性';
}

// 唇色/眼影跟粉底不同：色彩理論數值只拿來「排除」明顯不搭的選項
// （色差大、冷暖調性衝突），不是拿來決定「最終最好看」的答案——
// 好不好看常帶有刻意的對比/氣色感，不是單純數值最小就最好。
// 這裡只負責排名，取分數最好的前幾名當候選，真正的最終選擇交給 Gemini。
//
// 分數 = Lab 色差（基礎） + undertone 方向懲罰項（候選色的 a*/b* 比值，
// 算法跟 estimateUndertone 一致，跟膚色的冷暖方向差越多分數越差）
var UNDERTONE_WEIGHT = 30;
var SHORTLIST_SIZE = 2;
function rankColorsByUndertone(rgb, undertone, candidates) {
    var targetLab = rgbToLab(rgb.r, rgb.g, rgb.b);
    var targetRatio = targetLab.b !== 0 ? targetLab.a / targetLab.b : 0;
    var scored = candidates.map(function(c) {
        var cRgb = hexToRgb(c.color);
        var cLab = rgbToLab(cRgb.r, cRgb.g, cRgb.b);
        var cRatio = cLab.b !== 0 ? cLab.a / cLab.b : 0;
        var colorDist = labDistance(targetLab, cLab);
        var undertonePenalty = Math.abs(cRatio - targetRatio) * UNDERTONE_WEIGHT;
        return { item: c, score: colorDist + undertonePenalty };
    });
    scored.sort(function(a, b) { return a.score - b.score; });
    return scored.map(function(s) { return s.item; });
}

function estimateFaceShape(lm) {
    var faceWidth      = dist(lm[234], lm[454]);
    var faceLength     = dist(lm[10],  lm[152]);
    var jawWidth        = dist(lm[172], lm[397]);
    var foreheadWidth  = dist(lm[54],  lm[284]);
    var lengthRatio    = faceLength / faceWidth;
    var jawRatio        = jawWidth / faceWidth;
    var foreheadRatio  = foreheadWidth / faceWidth;

    if (lengthRatio >= 1.5) return '長形臉';
    if (jawRatio > 0.9 && lengthRatio < 1.35) return '方形臉';
    if (foreheadRatio - jawRatio > 0.08) return '心形臉';
    if (jawRatio < 0.85 && lengthRatio >= 1.3) return '鵝蛋臉';
    return '圓形臉';
}

// 防止單一使用者（同一瀏覽器）重複亂按耗光 Gemini 免費額度；
// 存在 localStorage，只防君子不防小人（清瀏覽器資料就能繞過），
// 但這裡的目的是擋「不小心一直按」，不是防駭客，這樣就夠用
var MAX_ANALYSES_PER_USER = 8;
var ANALYSIS_COUNT_KEY = 'aiAnalysisCount';

function getAnalysisCount() {
    return parseInt(localStorage.getItem(ANALYSIS_COUNT_KEY) || '0', 10);
}

function incrementAnalysisCount() {
    var next = getAnalysisCount() + 1;
    localStorage.setItem(ANALYSIS_COUNT_KEY, String(next));
    return next;
}

function updateAnalyzeBtnRemaining() {
    var remaining = Math.max(0, MAX_ANALYSES_PER_USER - getAnalysisCount());
    analyzeBtn.title = remaining > 0 ? ('還可以體驗 ' + remaining + ' 次 AI 分析') : '本次體驗次數已用完';
}

async function performAIAnalysis() {
    if (!lastLandmarks) {
        aiPanel.classList.remove('hidden');
        aiText.innerText = "請先讓臉部完整進入畫面，再重試一次。";
        return;
    }
    if (getAnalysisCount() >= MAX_ANALYSES_PER_USER) {
        aiPanel.classList.remove('hidden');
        aiText.innerText = "本次體驗次數已用完，感謝您的參與！";
        return;
    }
    incrementAnalysisCount();
    updateAnalyzeBtnRemaining();
    try {
        analyzeBtn.disabled = true;
        scanBar.style.display = 'block';
        aiPanel.classList.remove('hidden');
        aiText.innerText = "智慧分析推薦中，請稍候...";

        // 連續取樣多個影格再平均，避免自動曝光/白平衡或臉部微動造成單一瞬間誤判
        var skinSamples = [];
        var shapeSamples = [];
        for (var i = 0; i < 6; i++) {
            if (lastLandmarks) {
                skinSamples.push(sampleSkinTone(lastLandmarks, videoElement));
                shapeSamples.push(estimateFaceShape(lastLandmarks));
            }
            await new Promise(function(r) { setTimeout(r, 120); });
        }
        if (skinSamples.length === 0) throw new Error("偵測不到臉部，請重新對準鏡頭");

        var skinRgb     = averageRgb(skinSamples);
        var matchedBase = matchBaseColor(skinRgb);
        var undertone    = estimateUndertone(skinRgb);
        var faceShape    = mostFrequent(shapeSamples);

        // 本地公式先排除明顯不搭的選項，只留下分數最好的前 SHORTLIST_SIZE 名，
        // 「哪個看起來最有氣色感」的最終判斷交給 Gemini（見下方 fetch），
        // 候選第一名同時當作 Gemini 連不上時的本地備援
        var lipShortlist = rankColorsByUndertone(skinRgb, undertone, lipColors).slice(0, SHORTLIST_SIZE);
        var eyeShortlist = rankColorsByUndertone(skinRgb, undertone, eyeColors).slice(0, SHORTLIST_SIZE);
        var rLip = lipShortlist[0];
        var rEye = eyeShortlist[0];
        var rBase = matchedBase;

        var finalData = null;
        try {
            var response = await fetch(BACKEND_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    matchedBaseName: matchedBase.name,
                    lipCandidates: lipShortlist.map(function(l) { return { id: l.id, name: l.name, color: l.color }; }),
                    eyeCandidates: eyeShortlist.map(function(l) { return { id: l.id, name: l.name, color: l.color }; }),
                    undertone: undertone,
                    faceShape: faceShape
                })
            });
            if (response.ok) { finalData = await response.json(); }
        } catch (netErr) {
            finalData = null; // 後端未啟動或連不上，改用本地備援（排名第一名 + 預設文案）
        }

        // Gemini 的選擇必須落在本地已篩選過的候選名單內才採用，
        // 避免它憑空回傳一個不在候選裡的 id；驗證失敗就維持本地排名第一名
        if (finalData && finalData.recommended_lip_id) {
            var pickedLip = lipShortlist.find(function(l) { return l.id === finalData.recommended_lip_id; });
            if (pickedLip) rLip = pickedLip;
        }
        if (finalData && finalData.recommended_eye_id) {
            var pickedEye = eyeShortlist.find(function(l) { return l.id === finalData.recommended_eye_id; });
            if (pickedEye) rEye = pickedEye;
        }

        activeLipColor = rLip.color; activeLipId = rLip.id;
        activeEyeColor = rEye.color; activeEyeId = rEye.id;
        activeBaseColor = rBase.color; activeBaseId = rBase.id;
        refreshAllSwatches();

        var advice = (finalData && finalData.advice)
            ? finalData.advice
            : "已根據您的膚色與臉型比例，為您配對最接近的色號（目前為離線建議，AI 文案伺服器未連線）。";

        aiText.innerHTML = "<strong>膚色：" + matchedBase.name + "（" + undertone + "調）</strong> | " + faceShape + "<br>" + advice + "<br><span style='color:#1a1a1a;font-weight:700'>唇：" + rLip.name + " / 眼：" + rEye.name + " / 底：" + rBase.name + "</span>";
    } catch(error) {
        aiText.innerText = "分析失敗：" + error.message;
    } finally {
        scanBar.style.display = 'none';
        analyzeBtn.disabled = getAnalysisCount() >= MAX_ANALYSES_PER_USER;
    }
}

analyzeBtn.addEventListener('click', performAIAnalysis);
updateAnalyzeBtnRemaining();
analyzeBtn.disabled = getAnalysisCount() >= MAX_ANALYSES_PER_USER;

function setLipColor(item)  { if (activeLipId  === item.id) { activeLipColor  = null; activeLipId  = null; } else { activeLipColor  = item.color; activeLipId  = item.id; } refreshAllSwatches(); }
function setEyeColor(item)  { if (activeEyeId  === item.id) { activeEyeColor  = null; activeEyeId  = null; } else { activeEyeColor  = item.color; activeEyeId  = item.id; } refreshAllSwatches(); }
function setBaseColor(item) { if (activeBaseId === item.id) { activeBaseColor = null; activeBaseId = null; } else { activeBaseColor = item.color; activeBaseId = item.id; } refreshAllSwatches(); }

function refreshAllSwatches() {
    document.querySelectorAll('.lip-swatch').forEach(function(el){  el.classList.toggle('active', el.dataset.id === activeLipId);  });
    document.querySelectorAll('.eye-swatch').forEach(function(el){  el.classList.toggle('active', el.dataset.id === activeEyeId);  });
    document.querySelectorAll('.base-swatch').forEach(function(el){ el.classList.toggle('active', el.dataset.id === activeBaseId); });
}

// ---------- 關鍵點時間軸平滑（One Euro Filter） ----------
// 用簡單移動平均會在快速轉頭時有明顯延遲；One Euro Filter 會依「移動速度」自動調整平滑程度：
// 靜止不動時濾掉偵測雜訊（不跳動），移動快時自動降低平滑、減少延遲（不會拖影）。
// 每個關鍵點的 x、y 各自維護一個濾波器狀態，468 點只需 O(1) 運算，即時視訊跑起來負擔可忽略。
function createOneEuroFilter(mincutoff, beta, dcutoff) {
    var xPrev = null, dxPrev = 0, tPrev = null;
    function alpha(cutoff, dt) {
        var tau = 1.0 / (2 * Math.PI * cutoff);
        return 1.0 / (1.0 + tau / dt);
    }
    function lowpass(x, prev, a) { return a * x + (1 - a) * prev; }
    return function(x, t) {
        if (tPrev === null) { tPrev = t; xPrev = x; return x; }
        var dt = Math.max((t - tPrev) / 1000, 1 / 120);
        var dx = (x - xPrev) / dt;
        var edx = lowpass(dx, dxPrev, alpha(dcutoff, dt));
        var cutoff = mincutoff + beta * Math.abs(edx);
        var xFiltered = lowpass(x, xPrev, alpha(cutoff, dt));
        xPrev = xFiltered; dxPrev = edx; tPrev = t;
        return xFiltered;
    };
}

var landmarkFilterX = [];
var landmarkFilterY = [];
function smoothLandmarks(rawLm) {
    var t = performance.now();
    var out = new Array(rawLm.length);
    for (var i = 0; i < rawLm.length; i++) {
        if (!landmarkFilterX[i]) {
            // mincutoff 越小越穩定但延遲越高；beta 越大，快速移動時反應越快。
            // 座標是正規化到 0~1 的比例值，原本 mincutoff=1.0 在臉部靜止時
            // 濾波截止頻率偏高、雜訊濾不乾淨，妝容會有肉眼可見的細微晃動；
            // 同時 beta=0.3 在這個座標尺度下對速度變化太不敏感，快速轉頭時
            // 幾乎沒有額外反應。改成 mincutoff=0.4（靜止時更穩）+ beta=4.0
            // （轉頭時更快跟上，避免拖影延遲）
            landmarkFilterX[i] = createOneEuroFilter(0.4, 4.0, 1.0);
            landmarkFilterY[i] = createOneEuroFilter(0.4, 4.0, 1.0);
        }
        out[i] = { x: landmarkFilterX[i](rawLm[i].x, t), y: landmarkFilterY[i](rawLm[i].y, t) };
    }
    return out;
}

function onResults(results) {
    if (loadingOverlay.style.opacity !== '0') {
        loadingOverlay.style.opacity = '0';
        setTimeout(function(){ loadingOverlay.style.display = 'none'; }, 500);
    }
    if (videoElement.videoWidth > 0) {
        // 手機鏡頭原生解析度常遠高於筆電視訊鏡頭，若畫布直接跟著原生解析度走，
        // 妝容的模糊暈染 (blur) 用的是固定像素值，在高解析度畫面上會顯得相對很小、
        // 邊緣變成明顯色塊。這裡把內部繪製解析度限制在固定寬度，讓暈染比例在各裝置間一致。
        var renderScale = videoElement.videoWidth > RENDER_MAX_WIDTH ? RENDER_MAX_WIDTH / videoElement.videoWidth : 1;
        var targetCanvasW = Math.round(videoElement.videoWidth  * renderScale);
        var targetCanvasH = Math.round(videoElement.videoHeight * renderScale);
        if (canvasElement.width !== targetCanvasW || canvasElement.height !== targetCanvasH) {
            canvasElement.width  = targetCanvasW;
            canvasElement.height = targetCanvasH;
        }
    }
    var W = canvasElement.width;
    var H = canvasElement.height;
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, W, H);
    // 鏡頭畫面跟妝容都畫在同一個 canvas、同一套座標系裡（鏡像只在這裡做一次），
    // 不再讓 <video> 跟 <canvas> 兩個獨立 DOM 元素各自套 CSS object-fit + 鏡像，
    // 期待瀏覽器兩邊裁切結果剛好一致——這種雙元素對齊在手機瀏覽器上很容易出現
    // 零點幾秒的裁切/尺寸判斷落差，妝容看起來就會「飄」在臉旁邊或眉毛上方。
    if (videoElement.videoWidth > 0) {
        canvasCtx.translate(W, 0);
        canvasCtx.scale(-1, 1);
        canvasCtx.drawImage(videoElement, 0, 0, W, H);
        canvasCtx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        // 每幀單獨偵測的關鍵點本身帶有雜訊，直接拿來畫會讓妝容跟著雜訊「浮動」。
        // 先做時間軸平滑再用來畫圖跟做膚色/臉型分析。
        lastLandmarks = smoothLandmarks(results.multiFaceLandmarks[0]);
        if (showMakeup) {
            var lm = lastLandmarks;
            // 妝容跟鏡頭影像共用同一個鏡像矩陣，畫完 base/eye/lips 前才切回鏡像座標系
            canvasCtx.save();
            canvasCtx.translate(W, 0);
            canvasCtx.scale(-1, 1);
            if (activeBaseColor) drawBase(lm, W, H, activeBaseColor);
            if (activeEyeColor)  drawEye(lm, W, H, activeEyeColor);
            if (activeLipColor)  drawLips(lm, W, H, activeLipColor);
            if (showGuides)      drawProportionGuides(lm, W, H);
            canvasCtx.restore();
        }
    }
    canvasCtx.restore();
}

// Safari/WebKit 對「filter 模糊」+「globalCompositeOperation 混合」同時套用有已知的相容性問題，
// 混合生效但模糊常常被忽略，邊緣會變成明顯色塊。以下一律拆成兩步：
// 先在獨立離屏畫布上單純套 filter 模糊（不設混合模式），再用 drawImage 把結果疊上主畫布做混合（不設 filter）。
//
// 混合模式改用 'color'：這個模式只套用來源的「色相/彩度」，「明暗」完全繼承底下畫面本身，
// 所以顏色會自動跟著臉部原本的光影走，不會變成一整片同色的貼紙感。
// 'multiply' 則保留一點點、alpha 壓得很低，只用來在陰影處（唇縫、眼摺）添一點自然的深淺變化。
function drawBase(lm, W, H, hexColor) {
    var rgb = hexToRgb(hexColor);

    var faceLayer = getScratchCanvas('base-face', W, H);
    var faceCtx = faceLayer.getContext('2d');
    faceCtx.clearRect(0, 0, W, H);
    fillFeathered(faceCtx, FACE_OVAL.map(function(i){ return lm[i]; }), W, H, rgb, 0.95, 0.4, 18);

    var eyeMask = getScratchCanvas('base-eye-mask', W, H);
    var eyeMaskCtx = eyeMask.getContext('2d');
    eyeMaskCtx.clearRect(0, 0, W, H);
    var maskRgb = { r: 0, g: 0, b: 0 };
    fillFeathered(eyeMaskCtx, LEFT_EYE_REGION.map(function(i){ return lm[i]; }), W, H, maskRgb, 0.9, 0.5, 12);
    fillFeathered(eyeMaskCtx, RIGHT_EYE_REGION.map(function(i){ return lm[i]; }), W, H, maskRgb, 0.9, 0.5, 12);

    faceCtx.save();
    faceCtx.globalCompositeOperation = 'destination-out';
    faceCtx.drawImage(eyeMask, 0, 0);
    faceCtx.restore();

    // 底妝：'color' 保留原始明暗（主要機制），疊一點點 'soft-light' 讓膚色更服貼、不死白
    // alpha 原本 0.32/0.15 偏濃，均勻套色會蓋掉臉頰/額頭原本的深淺起伏而顯得厚重；
    // 調低濃度並加大模糊，讓色彩更「化開」而不是一片平塗
    canvasCtx.save();
    canvasCtx.globalCompositeOperation = 'color';
    canvasCtx.globalAlpha = 0.34;
    canvasCtx.drawImage(faceLayer, 0, 0);
    canvasCtx.globalCompositeOperation = 'soft-light';
    canvasCtx.globalAlpha = 0.16;
    canvasCtx.drawImage(faceLayer, 0, 0);
    canvasCtx.restore();
}

// 眼影範圍改用「上眼瞼往上長出一塊」的多邊形，蓋的是眼皮而不是整個眼睛開口
function drawEye(lm, W, H, hexColor) {
    var rgb = hexToRgb(hexColor);
    var regions = [
        buildEyelidPolygon(lm, LEFT_UPPER_LID),
        buildEyelidPolygon(lm, RIGHT_UPPER_LID)
    ];
    regions.forEach(function(region, idx) {
        var layer = getScratchCanvas('eye-layer-' + idx, W, H);
        var layerCtx = layer.getContext('2d');
        layerCtx.clearRect(0, 0, W, H);
        fillFeathered(layerCtx, region.all, W, H, rgb, 0.85, 0.45, 16);

        // 光靠模糊只有色塊「邊緣」會變淡，中心到邊緣之間仍是均勻濃度，
        // 大範圍時看起來像一整塊平塗的色塊。這裡疊一個縱向漸層遮罩（destination-in），
        // 讓濃度從睫毛根部往上自然遞減到透明，比較像真實眼影暈染的手法而不是色塊+模糊邊
        var grad = layerCtx.createLinearGradient(0, region.lashY * H, 0, region.topY * H);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        layerCtx.save();
        layerCtx.globalCompositeOperation = 'destination-in';
        layerCtx.fillStyle = grad;
        layerCtx.fillRect(0, 0, W, H);
        layerCtx.restore();

        // 'color' 是主要機制（保留眼窩原本明暗），中心透明度抓在 45% 上下、
        // 靠漸層遮罩+模糊自然退到 0%；'overlay' 疊一點點加強眼摺/眼尾的立體深淺
        // （用 overlay 而不是 color-burn，是因為 color-burn 疊加彩色底之後很容易死黑糊成一團）
        canvasCtx.save();
        canvasCtx.globalCompositeOperation = 'color';
        canvasCtx.globalAlpha = 0.45;
        canvasCtx.drawImage(layer, 0, 0);
        canvasCtx.globalCompositeOperation = 'overlay';
        canvasCtx.globalAlpha = 0.15;
        canvasCtx.drawImage(layer, 0, 0);
        canvasCtx.restore();
    });
}

function drawLips(lm, W, H, hexColor) {
    var rgb = hexToRgb(hexColor);
    var parts = [
        UPPER_LIP.map(function(i){ return lm[i]; }),
        LOWER_LIP.map(function(i){ return lm[i]; })
    ];
    parts.forEach(function(pts, idx) {
        var layer = getScratchCanvas('lip-layer-' + idx, W, H);
        var layerCtx = layer.getContext('2d');
        layerCtx.clearRect(0, 0, W, H);
        fillFeathered(layerCtx, pts, W, H, rgb, 0.85, 0.35, 14);

        // 唇色需要比眼影更明顯，中心透明度抓在 72% 左右（落在 70-90% 區間，
        // 比原本 80% 略降一點搭配更寬的羽化），'multiply' 疊一點點加深唇縫/唇珠陰影，強化立體感
        canvasCtx.save();
        canvasCtx.globalCompositeOperation = 'color';
        canvasCtx.globalAlpha = 0.72;
        canvasCtx.drawImage(layer, 0, 0);
        canvasCtx.globalCompositeOperation = 'multiply';
        canvasCtx.globalAlpha = 0.15;
        canvasCtx.drawImage(layer, 0, 0);
        canvasCtx.restore();
    });
}

function drawProportionGuides(lm, W, H) {
    canvasCtx.strokeStyle = '#1a1a1a'; canvasCtx.lineWidth = 0.8; canvasCtx.setLineDash([5,5]);
    [lm[10].y, lm[168].y, lm[2].y, lm[152].y].forEach(function(y){
        canvasCtx.beginPath();
        canvasCtx.moveTo(W * 0.2, y * H);
        canvasCtx.lineTo(W * 0.8, y * H);
        canvasCtx.stroke();
    });
}

initBtn.addEventListener('click', async function() {
    try { await navigator.mediaDevices.getUserMedia({ video: true }); }
    catch(e) { alert('請允許瀏覽器存取鏡頭，並重新整理頁面'); return; }
    startScreen.style.opacity = '0';
    appContent.style.opacity  = '1';
    setTimeout(function(){ startScreen.style.display = 'none'; startCamera(); }, 700);
});

function startCamera() {
    var faceMesh = new FaceMesh({ locateFile: function(file){ return "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/" + file; } });
    faceMesh.setOptions({ refineLandmarks: true, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
    faceMesh.onResults(onResults);
    var camera = new Camera(videoElement, {
        onFrame: async function(){ await faceMesh.send({ image: videoElement }); },
        width: 640, height: 480, facingMode: 'user'
    });
    camera.start();
}

function changeUIMode(mode) {
    ['lip','eye','base'].forEach(function(m){
        var el  = document.getElementById(m + '-panel');
        var tab = document.getElementById('tab-' + m);
        if (el)  el.style.display = (m === mode) ? 'block' : 'none';
        if (tab) tab.classList.toggle('active-tab', m === mode);
    });
}

function buildSwatch(containerId, cssClass, items, clickFn) {
    var container = document.getElementById(containerId);
    items.forEach(function(item){
        var el = document.createElement('div');
        el.className  = 'flex-shrink-0 w-20 cursor-pointer text-center swatch-item ' + cssClass;
        el.dataset.id = item.id;
        el.onclick    = function(){ clickFn(item); };
        el.innerHTML  =
            '<div class="w-14 h-14 rounded-full border border-gray-200 shadow-sm mb-2 swatch-circle mx-auto" style="background:' + item.color + '"></div>' +
            '<p class="text-[9px] font-bold text-gray-700 leading-tight line-clamp-2">' + item.name + '</p>' +
            '<p class="text-[8px] text-gray-400 leading-tight line-clamp-1">' + item.subtitle + '</p>';
        container.appendChild(el);
    });
}

compareBtn.addEventListener('mousedown',  function(){ showMakeup = false; });
compareBtn.addEventListener('mouseup',    function(){ showMakeup = true; });
compareBtn.addEventListener('touchstart', function(e){ e.preventDefault(); showMakeup = false; });
compareBtn.addEventListener('touchend',   function(){ showMakeup = true; });
document.getElementById('guide-toggle').addEventListener('click', function(){ showGuides = !showGuides; });

buildSwatch('lip-selector',  'lip-swatch',  lipColors,  setLipColor);
buildSwatch('eye-selector',  'eye-swatch',  eyeColors,  setEyeColor);
buildSwatch('base-selector', 'base-swatch', baseColors, setBaseColor);