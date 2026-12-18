/* RSC 汉化补丁网页向导 v3a — 全部逻辑在浏览器本地运行
   界面沿用新设计稿；打补丁/识别/缓存/网盘/更新均为真实逻辑 */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* ---------------- ROM 识别 ---------------- */

const ROM_DB = new Map([
  [0xaeac73e6, { game: "ruby", gameName: "红宝石", version: "1.2" }],
  [0xf0815ee7, { game: "ruby", gameName: "红宝石", version: "1.0" }],
  [0x61641576, { game: "ruby", gameName: "红宝石", version: "1.1" }],
  [0x9cc4410e, { game: "sapphire", gameName: "蓝宝石", version: "1.2" }],
  [0x554dedc4, { game: "sapphire", gameName: "蓝宝石", version: "1.0" }],
  [0xbafedae5, { game: "sapphire", gameName: "蓝宝石", version: "1.1" }],
]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** 计算字节数组的 CRC32 校验值。用于 ROM 版本识别与补丁完整性校验。 */
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ---------------- 补丁数据 ---------------- */

const PATCH_LABELS = {
  "ruby/upgrade/1.0": "红宝石 1.0 → 1.2 升级补丁",
  "ruby/upgrade/1.1": "红宝石 1.1 → 1.2 升级补丁",
  "ruby/jp/bps": "红宝石 J版 基础汉化补丁（BPS）",
  "ruby/en/bps": "红宝石 E版 基础汉化补丁（BPS）",
  "ruby/jp/cn_name": "红宝石 J版 中文名补丁",
  "ruby/jp/jp_name": "红宝石 J版 日文名补丁",
  "ruby/jp/pirate_name": "红宝石 J版 D商名补丁",
  "ruby/jp/classic_misc": "红宝石 J版 旧官译·杂项补丁",
  "ruby/jp/classic_pm": "红宝石 J版 旧官译·PM名补丁",
  "ruby/en/cn_name": "红宝石 E版 中文名补丁",
  "ruby/en/classic_misc": "红宝石 E版 旧官译·杂项补丁",
  "ruby/en/classic_pm": "红宝石 E版 旧官译·PM名补丁",
  "ruby/func/map": "红宝石 地图漏洞修复补丁",
  "ruby/func/braille": "红宝石 拼音盲文补丁",
  "ruby/func/copyright": "红宝石 版权声明汉化补丁",
  "sapphire/upgrade/1.0": "蓝宝石 1.0 → 1.2 升级补丁",
  "sapphire/upgrade/1.1": "蓝宝石 1.1 → 1.2 升级补丁",
  "sapphire/jp/bps": "蓝宝石 J版 基础汉化补丁（BPS）",
  "sapphire/en/bps": "蓝宝石 E版 基础汉化补丁（BPS）",
  "sapphire/jp/cn_name": "蓝宝石 J版 中文名补丁",
  "sapphire/jp/jp_name": "蓝宝石 J版 日文名补丁",
  "sapphire/jp/pirate_name": "蓝宝石 J版 D商名补丁",
  "sapphire/jp/classic_misc": "蓝宝石 J版 旧官译·杂项补丁",
  "sapphire/jp/classic_pm": "蓝宝石 J版 旧官译·PM名补丁",
  "sapphire/en/cn_name": "蓝宝石 E版 中文名补丁",
  "sapphire/en/classic_misc": "蓝宝石 E版 旧官译·杂项补丁",
  "sapphire/en/classic_pm": "蓝宝石 E版 旧官译·PM名补丁",
  "sapphire/func/map": "蓝宝石 地图漏洞修复补丁",
  "sapphire/func/braille": "蓝宝石 拼音盲文补丁",
  "sapphire/func/copyright": "蓝宝石 版权声明汉化补丁",
};

const patchCache = Object.create(null);

/** 把不含语言前缀的 base key（如 ruby/jp/bps）按当前界面语言补成完整键（chs/… 或 cht/…）。 */
function patchFullKey(key) {
  return /^(chs|cht)\//.test(key) ? key : state.lang + "/" + key;
}

/**
 * 取补丁字节数据并缓存解码结果。
 * 同一 base key 在简中/繁体下指向不同补丁，因此缓存键使用带语言前缀的完整键。
 * @param key 不含语言前缀的 base key，如 ruby/jp/bps
 */
function getPatch(key) {
  const full = patchFullKey(key);
  if (!window.RSC_PATCHES || !window.RSC_PATCHES[full]) {
    throw new Error(`补丁数据缺失：${full}`);
  }
  if (!patchCache[full]) {
    const bin = atob(window.RSC_PATCHES[full]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    patchCache[full] = out;
  }
  return patchCache[full];
}

/* ---------------- BPS / IPS 实现 ---------------- */

function readVar(patch, pos) {
  let value = 0;
  let shift = 1;
  while (true) {
    const byte = patch[pos++];
    value += (byte & 0x7f) * shift;
    if (byte & 0x80) return [value, pos];
    shift *= 128;
    value += shift;
  }
}

function readSignedVar(patch, pos) {
  const [value, next] = readVar(patch, pos);
  const magnitude = Math.floor(value / 2);
  return [value % 2 === 1 ? -magnitude : magnitude, next];
}

function readU32LE(bytes, pos) {
  return (bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24)) >>> 0;
}

/**
 * 应用 BPS 差分补丁（纯前端实现）。
 * BPS 末尾 12 字节依次记录：源 ROM CRC、目标 ROM CRC、补丁自身 CRC。
 * @param source 源 ROM 字节
 * @param patch BPS 补丁字节
 * @param label 日志用名称
 * @param skipCrc 跳过验证模式下放宽源/目标 CRC 校验（用户自行承担风险）
 */
function applyBps(source, patch, label, skipCrc = false) {
  if (patch.length < 16 || String.fromCharCode(patch[0], patch[1], patch[2], patch[3]) !== "BPS1") {
    throw new Error(`${label}：不是有效的 BPS 补丁`);
  }

  let pos = 4;
  let sourceSize, targetSize, metadataSize;
  [sourceSize, pos] = readVar(patch, pos);
  [targetSize, pos] = readVar(patch, pos);
  [metadataSize, pos] = readVar(patch, pos);
  pos += metadataSize;

  const footer = patch.length - 12;
  const expectedSourceCrc = readU32LE(patch, footer);
  const expectedTargetCrc = readU32LE(patch, footer + 4);
  const patchCrc = readU32LE(patch, footer + 8);

  if (crc32(patch.subarray(0, patch.length - 4)) !== patchCrc) {
    throw new Error(`${label}：补丁文件校验失败`);
  }
  if (source.length !== sourceSize) {
    throw new Error(`${label}：ROM 大小不符（需要 ${sourceSize} 字节）`);
  }
  if (!skipCrc && crc32(source) !== expectedSourceCrc) {
    throw new Error(`${label}：ROM 内容不匹配，请使用纯净美版原版 ROM`);
  }

  const target = new Uint8Array(targetSize);
  let outputOffset = 0;
  let sourceRelative = 0;
  let targetRelative = 0;
  const end = patch.length - 12;

  while (pos < end) {
    let data;
    [data, pos] = readVar(patch, pos);
    const action = data & 3;
    const length = Math.floor(data / 4) + 1;

    if (action === 0) {
      for (let i = 0; i < length; i++) target[outputOffset + i] = source[outputOffset + i];
      outputOffset += length;
    } else if (action === 1) {
      for (let i = 0; i < length; i++) target[outputOffset++] = patch[pos++];
    } else if (action === 2) {
      let offset;
      [offset, pos] = readSignedVar(patch, pos);
      sourceRelative += offset;
      for (let i = 0; i < length; i++) target[outputOffset++] = source[sourceRelative++];
    } else if (action === 3) {
      let offset;
      [offset, pos] = readSignedVar(patch, pos);
      targetRelative += offset;
      for (let i = 0; i < length; i++) target[outputOffset++] = target[targetRelative++];
    } else {
      throw new Error(`${label}：未知 BPS 指令`);
    }

    if (outputOffset > targetSize || sourceRelative > sourceSize || targetRelative > outputOffset) {
      throw new Error(`${label}：补丁越界，ROM 可能不正确`);
    }
  }

  if (outputOffset !== targetSize) {
    throw new Error(`${label}：生成大小不符`);
  }
  if (!skipCrc && crc32(target) !== expectedTargetCrc) {
    throw new Error(`${label}：生成结果校验失败`);
  }
  return target;
}

/** 应用 IPS 补丁（处理普通记录与 RLE 重复段，以 EOF 标记结束）。 */
function applyIps(target, patch, label) {
  if (patch.length < 8 || String.fromCharCode(patch[0], patch[1], patch[2], patch[3], patch[4]) !== "PATCH") {
    throw new Error(`${label}：不是有效的 IPS 补丁`);
  }

  let pos = 5;
  while (pos + 3 <= patch.length) {
    if (patch[pos] === 0x45 && patch[pos + 1] === 0x4f && patch[pos + 2] === 0x46) break;
    const offset = (patch[pos] << 16) | (patch[pos + 1] << 8) | patch[pos + 2];
    pos += 3;
    if (pos + 2 > patch.length) throw new Error(`${label}：IPS 补丁意外截断`);
    const size = (patch[pos] << 8) | patch[pos + 1];
    pos += 2;

    if (size === 0) {
      if (pos + 3 > patch.length) throw new Error(`${label}：IPS RLE 块不完整`);
      const rleSize = (patch[pos] << 8) | patch[pos + 1];
      pos += 2;
      const value = patch[pos++];
      if (offset + rleSize > target.length) throw new Error(`${label}：IPS 写入越界`);
      target.fill(value, offset, offset + rleSize);
    } else {
      if (pos + size > patch.length) throw new Error(`${label}：IPS 数据块不完整`);
      if (offset + size > target.length) throw new Error(`${label}：IPS 写入越界`);
      target.set(patch.subarray(pos, pos + size), offset);
      pos += size;
    }
  }
  return target;
}

/* ---------------- 状态与补丁决策 ---------------- */

/**
 * 全局运行状态。所有处理都在浏览器内存中进行，ROM 不会上传到任何服务器。
 * slots：红/蓝两个 ROM 槽位；activeGame：当前选中用于生成的槽位；
 * mode：打包方式（auto 一键 / manual 手动）；lang：界面语言（chs/cht）。
 */
const state = {
  step: 1,
  romData: null,
  romName: "",
  detected: null,
  mode: "auto",
  manual: { translation: "modern", style: "jp", transfer: "no", nameLang: "cn" },
  extras: { map: true, braille: true, copyright: false },
  busy: false,
  resultUrl: null,
  resultData: null,
  slots: { ruby: null, sapphire: null },
  activeGame: null,
  lang: window.RSC_LANG || "chs",
  skipCrc: false, // 用户跳过校验后，对 unverified ROM 放宽源 CRC 校验
};

/* 从 GBA ROM 头部推断游戏与版本（校验失败时用于「跳过验证」兜底）
   offsets: 0xAC 游戏代码 AXVE=红宝石 / AXPE=蓝宝石；0xBC 版本字节 0/1/2 → 1.0/1.1/1.2 */
function inferRomHeader(data) {
  if (!data || data.length < 0xC0) return null;
  const code = String.fromCharCode(data[0xAC], data[0xAD], data[0xAE], data[0xAF]);
  let game = null, gameName = null;
  if (code === "AXVE") { game = "ruby"; gameName = "红宝石"; }
  else if (code === "AXPE") { game = "sapphire"; gameName = "蓝宝石"; }
  if (!game) return null;
  const vb = data[0xBC];
  const version = vb === 0x00 ? "1.0" : vb === 0x01 ? "1.1" : vb === 0x02 ? "1.2" : null;
  return { game, gameName, version };
}

function ipsMap(game) {
  const g = game;
  const label = (s) => `${s}`;
  return [
    { require: [g, "jp_style", "cn_name"], key: `${g}/jp/cn_name`, label: label("J版 中文名") },
    { require: [g, "jp_style", "jp_name"], key: `${g}/jp/jp_name`, label: label("J版 日文名") },
    { require: [g, "jp_style", "pirate_name"], key: `${g}/jp/pirate_name`, label: label("J版 D商名") },
    { require: [g, "jp_style", "classic_names"], key: `${g}/jp/classic_misc`, label: label("J版 旧官译·杂项") },
    { require: [g, "jp_style", "classic_names", "cn_name"], key: `${g}/jp/classic_pm`, label: label("J版 旧官译·PM名") },
    { require: [g, "en_style", "cn_name"], key: `${g}/en/cn_name`, label: label("E版 中文名") },
    { require: [g, "en_style", "classic_names"], key: `${g}/en/classic_misc`, label: label("E版 旧官译·杂项") },
    { require: [g, "en_style", "classic_names", "cn_name"], key: `${g}/en/classic_pm`, label: label("E版 旧官译·PM名") },
    { require: [g, "map_patch"], key: `${g}/func/map`, label: label("地图漏洞修复") },
    { require: [g, "cn_braille"], key: `${g}/func/braille`, label: label("拼音盲文") },
    { require: [g, "copyright_patch"], key: `${g}/func/copyright`, label: label("版权声明汉化") },
  ];
}

/**
 * 根据当前 ROM 与用户配置，解析出需要应用的补丁序列。
 * 返回 { bps, ips, style }；输出不含语言前缀的 base key，取补丁时再按语言补齐。
 * 自动模式固定为「日版美术 + 中文名 + 地图修复 + 拼音盲文」。
 */
function resolvePatches() {
  if (!state.detected) return null;
  const { game, version } = state.detected;
  const tags = new Set([game]);

  if (state.mode === "auto") {
    ["jp_style", "cn_name", "map_patch", "cn_braille"].forEach((t) => tags.add(t));
  } else {
    const m = state.manual;
    // 繁中版无「旧官译」补丁，繁体模式下忽略 classic 选项
    if (m.translation === "classic" && state.lang === "chs") tags.add("classic_names");
    tags.add(m.style === "jp" ? "jp_style" : "en_style");
    if (m.transfer === "no") {
      if (m.style === "en") tags.add("cn_name");
      else tags.add(`${m.nameLang}_name`);
    }
    if (state.extras.map) tags.add("map_patch");
    if (state.extras.braille) tags.add("cn_braille");
    if (state.extras.copyright) tags.add("copyright_patch");
  }

  const style = tags.has("jp_style") ? "jp" : "en";
  const bps = [];
  if (version !== "1.2") {
    bps.push({ key: `${game}/upgrade/${version}`, kind: "BPS", label: PATCH_LABELS[`${game}/upgrade/${version}`] });
  }
  bps.push({ key: `${game}/${style}/bps`, kind: "BPS", label: PATCH_LABELS[`${game}/${style}/bps`] });

  const ips = [];
  for (const entry of ipsMap(game)) {
    if (entry.require.every((t) => tags.has(t))) {
      ips.push({ key: entry.key, kind: "IPS", label: PATCH_LABELS[entry.key] });
    }
  }

  return { bps, ips, tags, style };
}

/* ================= UI 层（新设计稿） ================= */

function currentName() {
  const h = location.hash.slice(1);
  return ["step1", "step2", "step3", "hidden"].includes(h) ? h : "step1";
}

function go(name) {
  if (currentName() === name) renderNav();
  else location.hash = name;
}

function renderNav() {
  const n = currentName();
  const hidden = n === "hidden";
  $$("[data-s]").forEach((el) => { el.hidden = el.dataset.s !== n; });
  $("#steps").hidden = hidden;
  $("#hero").hidden = n !== "step1";
  document.body.classList.toggle("hm", hidden);
  const k = hidden ? 0 : Number(n.slice(4));
  $$(".st").forEach((el) => el.classList.toggle("on", Number(el.dataset.n) <= k));
  if (hidden) activateHiddenMode();
  if (n === "step3") renderSummary();
  window.scrollTo(0, 0);
}

/* ---- ROM 行卡片 ---- */
function renderRomRows() {
  const wrap = $("#romRows");
  wrap.innerHTML = "";
  ["ruby", "sapphire"].forEach((game) => {
    const slot = state.slots[game];
    if (!slot) return;
    const info = slot.info;
    const isUsing = state.activeGame === game;
    const row = document.createElement("div");
    row.className = "row" + (isUsing ? " using" : "");
    row.dataset.game = game;
    const crc = crc32(slot.data).toString(16).toUpperCase().padStart(8, "0");
    const T = (s) => (window.rscT ? rscT(s) : s);
    const usingText = versionNote(info.version);
    const gameName = T("精灵宝可梦 " + info.gameName);
    const useTag = isUsing ? T("✓ 当前生成") + " · " : "";
    const unverifiedTag = slot.unverified ? ' <b class="unv">' + T("未验证") + '</b>' : "";
    row.innerHTML =
      '<div class="l"><img class="cart-icon" src="' + (game === "ruby" ? "rom-icon-r.svg" : "rom-icon-b.svg") + '" alt=""><div>' +
      '<strong>' + escapeHtml(gameName) + '</strong>' +
      '<small>' + escapeHtml(slot.name) + ' · ' + slot.data.length.toLocaleString("en-US") + ' ' + T("字节") + ' · CRC32 0x' + crc + '</small>' +
      '</div></div>' +
      '<div class="pill' + (info.version === "1.2" && !slot.unverified ? "" : " w2") + '">' +
      useTag + T("美版 v") + info.version + ' · ' + usingText + unverifiedTag + '</div>';
    row.addEventListener("click", () => selectSlot(game));
    wrap.appendChild(row);
  });
}

function versionNote(version) {
  const T = (s) => (window.rscT ? rscT(s) : s);
  return version === "1.2" ? T("可直接使用") : T("生成时升级到 v1.2");
}

function selectSlot(game) {
  const slot = state.slots[game];
  if (!slot) return;
  state.romData = slot.data;
  state.romName = slot.name;
  state.detected = slot.info;
  state.activeGame = game;
  state.lastHiddenGame = game;
  try { localStorage.setItem("rsc_last_rom", game); } catch (_) {}
  state.resultUrl && URL.revokeObjectURL(state.resultUrl);
  state.resultUrl = null;
  $("#done").hidden = true;
  renderRomRows();
  refreshRomMeta();
  renderSummary();
  showRomError("");
}

async function setSlot(game, data, name, { select = true, info: infoArg = null, unverified = false } = {}) {
  const info = infoArg || ROM_DB.get(crc32(data));
  if (!info || info.game !== game) return false;
  state.slots[game] = { data, info, name, unverified };
  state.hiddenRoms[game] = data;
  state.lastHiddenGame = game;
  await saveHiddenRom(game, data);
  syncHiddenButtons();
  if (select) selectSlot(game);
  else renderRomRows();
  return true;
}

async function clearSlot(game) {
  state.slots[game] = null;
  state.hiddenRoms[game] = null;
  try {
    const db = await openPatchDB();
    await new Promise((resolve) => {
      const tx = db.transaction("roms", "readwrite");
      tx.objectStore("roms").delete(game);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch (_) {}
  if (state.activeGame === game) {
    const other = game === "ruby" ? "sapphire" : "ruby";
    if (state.slots[other]) selectSlot(other);
    else {
      state.activeGame = null;
      state.romData = null;
      state.detected = null;
      renderSummary();
    }
  }
  syncHiddenButtons();
  renderRomRows();
}

/* 处理单个 ROM 字节：CRC 匹配直接入库；不匹配则弹窗让用户选择跳过验证或取消。
   返回 true 表示已成功放入槽位。 */
async function acceptRomBytes(data, name, { select = false } = {}) {
  if (data.length !== 16777216) return false;
  const crc = crc32(data);
  const info = ROM_DB.get(crc);
  if (info) {
    await setSlot(info.game, data, name, { select });
    return info.game;
  }
  // CRC 不一致：弹窗确认
  const proceed = await askVerify(data, name, crc);
  if (!proceed) return false;
  const guessed = inferRomHeader(data);
  if (!guessed) {
    showRomError((window.rscT ? rscT("无法从头部识别") : "无法从头部识别") + "：" + name);
    return false;
  }
  // 用推断出的游戏/版本构造 info，标记为未验证
  const gInfo = { game: guessed.game, gameName: guessed.gameName, version: guessed.version || "1.2" };
  await setSlot(guessed.game, data, name, { select, info: gInfo, unverified: true });
  return guessed.game;
}

/* ROM 校验失败弹窗：返回 Promise<boolean>（true=跳过验证，false=取消） */
function askVerify(data, name, crc) {
  return new Promise((resolve) => {
    const modal = $("#verifyModal");
    if (!modal) { resolve(false); return; }
    const T = (s) => (window.rscT ? rscT(s) : s);
    const crcHex = "0x" + crc.toString(16).toUpperCase().padStart(8, "0");
    const guessed = inferRomHeader(data);
    let guessText;
    if (guessed) {
      guessText = T("精灵宝可梦 " + guessed.gameName) + " · " + T("美版") + " v" + (guessed.version || "?");
    } else {
      guessText = T("无法从头部识别");
    }
    const infoBox = $("#verifyInfo");
    if (infoBox) {
      infoBox.innerHTML =
        "<div>" + T("文件名") + "：<b></b></div>" +
        "<div>" + T("实际 CRC32") + "：<span class='mono'></span></div>" +
        "<div>" + T("头部推断") + "：<b></b></div>";
      const bs = infoBox.querySelectorAll("b");
      bs[0].textContent = name;
      bs[1].textContent = guessText;
      infoBox.querySelector(".mono").textContent = crcHex;
    }
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      modal.hidden = true;
      skipBtn.removeEventListener("click", onSkip);
      cancelBtn.removeEventListener("click", onCancel);
      mask.removeEventListener("click", onCancel);
      document.removeEventListener("keydown", onKey);
      resolve(val);
    };
    const onSkip = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (e) => { if (e.key === "Escape") finish(false); };
    const skipBtn = $("#verifySkip");
    const cancelBtn = $("#verifyCancel");
    const mask = $("#verifyMask");
    skipBtn.addEventListener("click", onSkip);
    cancelBtn.addEventListener("click", onCancel);
    mask.addEventListener("click", onCancel);
    document.addEventListener("keydown", onKey);
    modal.hidden = false;
    skipBtn.focus();
  });
}

async function handleRomFiles(files) {
  const list = Array.from(files || []);
  if (!list.length) return;
  showRomError("");
  let ok = 0;
  let lastGame = null;
  for (const file of list) {
    try {
      if (/\.zip$/i.test(file.name)) {
        const zipBytes = new Uint8Array(await file.arrayBuffer());
        const entries = listZipEntries(zipBytes);
        for (const entry of entries) {
          if (!/\.gba$/i.test(entry.name)) continue;
          const data = await readZipEntry(zipBytes, entry);
          const game = await acceptRomBytes(data, entry.name, { select: false });
          if (game) { lastGame = game; ok++; }
        }
      } else {
        const data = new Uint8Array(await file.arrayBuffer());
        const game = await acceptRomBytes(data, file.name, { select: false });
        if (game) { lastGame = game; ok++; }
      }
    } catch (_) { /* 单个文件失败不影响其它 */ }
  }
  if (!ok) {
    // 若用户只是取消了校验弹窗，这里不重复报错
    return;
  }
  if (!state.activeGame || !state.slots[state.activeGame]) selectSlot(lastGame);
  else { renderRomRows(); refreshRomMeta(); }
}

function refreshRomMeta() {
  // 同步输出文件名的默认建议（用户可自行修改）
  const oname = $("#oname");
  if (oname && state.detected) {
    const g = state.detected.game === "ruby" ? "Ruby" : "Sapphire";
    const lang = state.lang === "cht" ? "CHT" : "CHS";
    oname.value = `Pokemon_${g}_${lang}.gba`;
  }
  updateTo3State();
}

function showRomError(msg) {
  const box = $("#romError");
  if (!box) return;
  $("#romErrorMsg").textContent = msg || "";
  box.hidden = !msg;
}

async function restoreSlots() {
  for (const game of ["ruby", "sapphire"]) {
    const data = await readHiddenRom(game);
    if (!data) continue;
    const info = ROM_DB.get(crc32(data));
    if (info && info.game === game) {
      state.slots[game] = { data, info, name: (window.rscT ? rscT("缓存的") : "缓存的") + info.gameName, unverified: false };
      state.hiddenRoms[game] = data;
    } else {
      // 校验未通过的缓存 ROM：用头部推断恢复，保持 unverified 标记
      const guessed = inferRomHeader(data);
      if (guessed && guessed.game === game) {
        const gInfo = { game, gameName: guessed.gameName, version: guessed.version || "1.2" };
        state.slots[game] = { data, info: gInfo, name: (window.rscT ? rscT("缓存的") : "缓存的") + guessed.gameName, unverified: true };
        state.hiddenRoms[game] = data;
      }
    }
  }
  const preferred = state.lastHiddenGame;
  if (state.slots[preferred]) selectSlot(preferred);
  else if (state.slots.ruby) selectSlot("ruby");
  else if (state.slots.sapphire) selectSlot("sapphire");
  else renderRomRows();
}

/* ---- 配置 ---- */
function readConfigFromUI() {
  const mode = ($('input[name="mode"]:checked') || {}).value || "auto";
  state.mode = mode;
  const tr = ($('input[name="tr"]:checked') || {}).value || "modern";
  const logo = ($('input[name="logo"]:checked') || {}).value || "jp";
  const xfer = ($('input[name="xfer"]:checked') || {}).value || "no";
  const nl = ($('input[name="nameLang"]:checked') || {}).value || "cn";
  state.manual = { translation: tr, style: logo, transfer: xfer, nameLang: nl };
  state.extras = {
    map: $("#extraMap").checked,
    braille: $("#extraBraille").checked,
    copyright: $("#extraCopyright").checked,
  };
}

function syncConfigUI() {
  const mode = state.mode;
  $("#pOne").hidden = mode !== "auto";
  $("#pMan").hidden = mode !== "manual";
  $("#pName").hidden = false;
  updateTo3State();
  renderSummary();
}

function configNameRules() {
  const m = state.manual;
  const showLang = m.transfer === "no" && m.style === "jp";
  $("#nameLangGroup").hidden = !showLang;
  const pirate = $("#namePirate");
  if (pirate) pirate.hidden = m.style !== "jp";
  // 附加功能补丁编号随第 4 项显隐变化：第 4 项展开时为 5，隐藏时为 4
  const extraQn = $("#extraQn");
  if (extraQn) extraQn.textContent = showLang ? "5" : "4";
}

function updateTo3State() {
  const btn = $("#to3");
  if (btn) btn.disabled = !state.detected;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
}

function renderSummary() {
  const sum = $("#sum");
  if (!sum) return;
  const name = ($("#oname").value.trim() || (state.detected ? outputFilename() : "Pokemon_CHS.gba"));
  $("#dn").textContent = name;
  const T = (s) => (window.rscT ? rscT(s) : s);
  const romText = state.detected
    ? T(`精灵宝可梦 ${state.detected.gameName}`) + " · " + T("美版 v") + state.detected.version
    : T("未选择");
  let conf;
  if (state.mode === "auto") {
    conf = T("一键打补丁 · 日版美术风格、宝可梦中文名、地图漏洞修复、拼音盲文");
  } else {
    const m = state.manual;
    const t = m.translation === "classic" ? T("旧官中译名") : T("新官中译名");
    const l = m.style === "jp" ? T("日版风格 Logo") : T("美版风格 Logo");
    const x = m.transfer === "yes" ? T("想要") : T("不要");
    const extra = [];
    if (state.extras.map) extra.push(T("地图修复"));
    if (state.extras.braille) extra.push(T("拼音盲文"));
    if (state.extras.copyright) extra.push(T("版权汉化"));
    conf = T("手动配置 ·") + " " + t + " / " + l + " / " + T("跨世代") + x + (extra.length ? " / " + extra.join("、") : "");
  }
  const resolved = resolvePatches();
  const TL = (s) => (window.rscTLong ? rscTLong(s) : T(s));
  const patchText = resolved
    ? [...resolved.bps, ...resolved.ips].map((p) => TL(PATCH_LABELS[p.key] || p.label)).join("、")
    : "—";
  sum.innerHTML =
    "<dt>" + T("原版 ROM") + "</dt><dd>" + escapeHtml(romText) + "</dd>" +
    "<dt>" + T("配置方式") + "</dt><dd>" + escapeHtml(conf) + "</dd>" +
    "<dt>" + T("本次补丁") + "</dt><dd>" + escapeHtml(patchText) + "</dd>" +
    "<dt>" + T("输出文件") + "</dt><dd class='mono'>" + escapeHtml(name) + "</dd>";
}

function outputFilename() {
  const g = state.detected.game === "ruby" ? "Ruby" : "Sapphire";
  const resolved = resolvePatches();
  const style = resolved.style === "jp" ? "J" : "E";
  const lang = state.lang === "cht" ? "CHT" : "CHS";
  return `Pokemon_${g}_${style}_${lang}_${state.release.edition}.gba`;
}

/* ---- 生成 ---- */
function logStep(text, stateName = "on") {
  const li = document.createElement("li");
  li.textContent = text;
  if (stateName) li.className = stateName;
  $("#log").appendChild(li);
  return li;
}

/**
 * 主生成流程：读取配置 → 解析补丁序列 → 依次应用 BPS/IPS → 输出可下载 ROM。
 * 跳过了 CRC 校验的 ROM 会放宽 BPS 源/目标校验，并在日志中给出风险提示。
 */
async function generate() {
  if (state.busy || !state.detected) return;
  readConfigFromUI();
  const T = (s) => (window.rscT ? rscT(s) : s);
  state.busy = true;
  $("#gen").disabled = true;
  $("#gen").textContent = T("生成中……");
  $("#done").hidden = true;
  const log = $("#log");
  log.innerHTML = "";
  $("#fill").style.width = "0%";

  try {
    const resolved = resolvePatches();
    const steps = [...resolved.bps, ...resolved.ips];
    const TL = (s) => (window.rscTLong ? rscTLong(s) : T(s));
    const stepEls = steps.map((p) => logStep(T("应用") + " " + TL(p.label), ""));
    // 跳过验证的 ROM（或调试模式开关）放宽 BPS 的源/目标 CRC 校验
    const activeSlot = state.activeGame ? state.slots[state.activeGame] : null;
    const skipCrcActive = state.skipCrc || !!(activeSlot && activeSlot.unverified);
    if (skipCrcActive) logStep("⚠ " + T("已跳过 CRC 校验，生成结果未经完整性验证"), "warn");
    let data = state.romData.slice();
    for (let i = 0; i < steps.length; i++) {
      const p = steps[i];
      const patch = getPatch(p.key);
      if (p.kind === "BPS") data = applyBps(data, patch, p.label, skipCrcActive);
      else data = applyIps(data, patch, p.label);
      stepEls[i].className = "on";
      $("#fill").style.width = Math.round(((i + 1) / steps.length) * 100) + "%";
      await new Promise((r) => setTimeout(r, 0));
    }

    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    const blob = new Blob([data], { type: "application/octet-stream" });
    state.resultUrl = URL.createObjectURL(blob);
    state.resultData = data;
    const name = ($("#oname").value.trim() || outputFilename());
    $("#dn").textContent = name;
    $("#crcTag").textContent = "CRC32 · 0x" + crc32(data).toString(16).toUpperCase().padStart(8, "0");
    $("#done").hidden = false;
    $("#gen").textContent = "已完成";
  } catch (err) {
    logStep("✗ " + (err.message || err), "err");
    $("#gen").textContent = "生成失败";
  } finally {
    state.busy = false;
    $("#gen").disabled = false;
  }
}

function downloadResult() {
  if (!state.resultUrl) return;
  const a = document.createElement("a");
  a.href = state.resultUrl;
  a.download = $("#dn").textContent || outputFilename();
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function resetAll() {
  if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
  state.resultUrl = null;
  state.resultData = null;
  state.romData = null;
  state.detected = null;
  state.romName = "";
  state.activeGame = null;
  state.mode = "auto";
  state.manual = { translation: "modern", style: "jp", transfer: "no", nameLang: "cn" };
  state.extras = { map: true, braille: true, copyright: false };
  $("#file").value = "";
  showRomError("");
  $("#log").innerHTML = "";
  $("#fill").style.width = "0%";
  $("#done").hidden = true;
  renderRomRows();
  renderSummary();
  go("step1");
}

/* ================= 隐藏模式 ================= */

state.hiddenMode = false;
state.hiddenRoms = { ruby: null, sapphire: null };
state.lastHiddenGame = localStorage.getItem("rsc_last_rom") || "ruby";
state.remoteIssue = "";
state.verbose = true;

let logoClickCount = 0;
let logoClickTimer = null;

function termLine(text) {
  const el = $("#term");
  if (!el) return;
  el.textContent += "[dev] " + text + "\n";
  el.scrollTop = el.scrollHeight;
}

function hiddenStatus(text) {
  const el = $("#hiddenStatus");
  if (el) el.textContent = text;
  termLine(text);
}

function hiddenGameOf(data) {
  const info = ROM_DB.get(crc32(data));
  return info || null;
}

async function saveHiddenRom(game, data) {
  try {
    const db = await openPatchDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("roms", "readwrite");
      tx.objectStore("roms").put(data, game);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {}
}

async function readHiddenRom(game) {
  try {
    const db = await openPatchDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("roms", "readonly");
      const req = tx.objectStore("roms").get(game);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (_) { return null; }
}

async function readLocalRomFolder() {
  const found = {};
  for (const [game, path] of [["ruby", "roms/ruby.gba"], ["sapphire", "roms/sapphire.gba"]]) {
    try {
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) continue;
      const data = new Uint8Array(await res.arrayBuffer());
      const info = hiddenGameOf(data);
      if (info && info.game === game) found[game] = data;
    } catch (_) {}
  }
  return found;
}

async function readEmbeddedLocalRoms() {
  try {
    const res = await fetch("roms.local.js", { cache: "no-store" });
    if (!res.ok) return {};
    const text = await res.text();
    const match = text.match(/window\.RSC_LOCAL_ROMS\s*=\s*(\{[\s\S]*\})\s*;/);
    if (!match) return {};
    const obj = JSON.parse(match[1]);
    const found = {};
    for (const game of ["ruby", "sapphire"]) {
      const hex = obj[game];
      if (!hex || hex.length % 2) continue;
      const bytes = new Uint8Array(hex.length / 2);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
      const info = hiddenGameOf(bytes);
      if (info && info.game === game) found[game] = bytes;
    }
    return found;
  } catch (_) { return {}; }
}

function syncHiddenButtons() {
  [["ruby", "#hiddenRuby"], ["sapphire", "#hiddenSapphire"]].forEach(([game, sel]) => {
    const btn = $(sel);
    if (!btn) return;
    btn.disabled = !state.hiddenRoms[game];
    btn.classList.toggle("pri", state.lastHiddenGame === game && !!state.hiddenRoms[game]);
  });
  const remoteBtn = $("#hiddenRemote");
  if (remoteBtn) remoteBtn.hidden = !hasRemoteSource();
}

/* ---- 可选 ROM 直链读取 ---- */
function hasRemoteSource() {
  const s = window.RSC_ROM_SOURCE || {};
  return [s.zip, s.ruby, s.sapphire].some((v) => String(v || "").trim());
}

function looksLikeZip(bytes) {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function remoteFetchError(err, label) {
  if (err && err.name === "AbortError") return `${label}：下载超时，请检查链接是否有效`;
  if (err instanceof TypeError || (err && err.name === "TypeError")) {
    return `${label}：浏览器无法跨域读取该链接。请确认填的是文件直链而非分享页，且网盘允许 CORS；否则请用「选择 ROM」本地导入`;
  }
  return `${label}：${err && err.message ? err.message : "读取失败"}`;
}

async function fetchRemoteBytes(url, label) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(String(url).trim(), { cache: "no-store", signal: controller.signal });
    if (!res.ok) return { error: `${label}：链接返回 HTTP ${res.status}` };
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length) return { error: `${label}：链接返回的内容为空` };
    return { bytes };
  } catch (err) {
    return { error: remoteFetchError(err, label) };
  } finally {
    clearTimeout(timer);
  }
}

async function collectRomsFromZip(bytes) {
  const found = {};
  const entries = listZipEntries(bytes);
  for (const entry of entries) {
    if (!/\.gba$/i.test(entry.name)) continue;
    const data = await readZipEntry(bytes, entry);
    if (data.length !== 16777216) continue;
    const info = hiddenGameOf(data);
    if (info) found[info.game] = data;
  }
  return found;
}

async function readRemoteRoms(force = false) {
  const source = window.RSC_ROM_SOURCE || {};
  const found = {};
  const issues = [];

  const zipUrl = String(source.zip || "").trim();
  if (zipUrl) {
    const { bytes, error } = await fetchRemoteBytes(zipUrl, "网盘 zip 直链");
    if (error) {
      issues.push(error);
    } else if (looksLikeZip(bytes)) {
      try {
        Object.assign(found, await collectRomsFromZip(bytes));
        if (!Object.keys(found).length) issues.push("网盘 zip 里没有找到可识别的美版原版 .gba ROM");
      } catch (err) {
        issues.push(`网盘 zip 解压失败：${err && err.message ? err.message : err}`);
      }
    } else if (bytes.length === 16777216) {
      const info = hiddenGameOf(bytes);
      if (info) found[info.game] = bytes;
      else issues.push("网盘 zip 链接返回的 ROM 无法识别，请使用美版原版 ROM");
    } else {
      issues.push("网盘 zip 链接返回的不是有效 ZIP 文件（可能填成了分享页地址）");
    }
  }

  for (const [game, label] of [["ruby", "红宝石"], ["sapphire", "蓝宝石"]]) {
    if (found[game]) continue;
    const url = String(source[game] || "").trim();
    if (!url) continue;
    const { bytes, error } = await fetchRemoteBytes(url, `${label}直链`);
    if (error) { issues.push(error); continue; }
    if (looksLikeZip(bytes)) {
      try {
        const zipped = await collectRomsFromZip(bytes);
        for (const g of ["ruby", "sapphire"]) if (zipped[g]) found[g] = zipped[g];
      } catch (err) {
        issues.push(`${label}链接解压失败：${err && err.message ? err.message : err}`);
      }
      continue;
    }
    if (bytes.length !== 16777216) {
      issues.push(`${label}直链返回的不是 16MB 原版 ROM（可能填成了分享页地址）`);
      continue;
    }
    const info = hiddenGameOf(bytes);
    if (!info || info.game !== game) {
      issues.push(`${label}直链 ROM 校验失败，请使用未修改的美版原版 ROM`);
      continue;
    }
    found[game] = bytes;
  }

  for (const game of ["ruby", "sapphire"]) {
    if (found[game] && (force || !state.hiddenRoms[game])) {
      state.hiddenRoms[game] = found[game];
      await saveHiddenRom(game, found[game]);
    }
  }
  state.remoteIssue = issues.join("；");
  return found;
}

async function reloadRemoteRoms() {
  if (!hasRemoteSource()) {
    hiddenStatus("还没有填写网盘直链：请在 index.html 的 window.RSC_ROM_SOURCE 中填入地址后刷新页面。");
    return;
  }
  hiddenStatus("正在从网盘读取 ROM…");
  await readRemoteRoms(true);
  syncHiddenButtons();
  const available = ["ruby", "sapphire"].filter((g) => state.hiddenRoms[g]);
  if (!available.length) {
    hiddenStatus(state.remoteIssue || "从网盘没有读取到可用 ROM。");
    return;
  }
  await loadHiddenGame(available.includes(state.lastHiddenGame) ? state.lastHiddenGame : available[0]);
  if (state.remoteIssue) hiddenStatus(state.remoteIssue);
}

async function loadHiddenGame(game) {
  const data = state.hiddenRoms[game];
  if (!data) { hiddenStatus("该游戏还没有本机 ROM，请先选择文件。"); return; }
  const info = hiddenGameOf(data);
  if (!info || info.game !== game) { hiddenStatus("缓存的 ROM 校验失败，请重新选择。"); return; }
  state.slots[game] = { data, info, name: `缓存的${info.gameName}` };
  selectSlot(game);
  syncHiddenButtons();
  hiddenStatus(`已加载${info.gameName}，可直接打补丁。`);
}

async function bootstrapHiddenRoms() {
  hiddenStatus("正在查找 ROM…");
  for (const game of ["ruby", "sapphire"]) {
    const cached = await readHiddenRom(game);
    if (cached) {
      const info = hiddenGameOf(cached);
      if (info && info.game === game) state.hiddenRoms[game] = cached;
    }
  }
  if ((!state.hiddenRoms.ruby || !state.hiddenRoms.sapphire) && hasRemoteSource()) {
    await readRemoteRoms();
  }
  if (!state.hiddenRoms.ruby || !state.hiddenRoms.sapphire) {
    const embedded = await readEmbeddedLocalRoms();
    for (const game of ["ruby", "sapphire"]) {
      if (!state.hiddenRoms[game] && embedded[game]) {
        state.hiddenRoms[game] = embedded[game];
        await saveHiddenRom(game, embedded[game]);
      }
    }
  }
  if (!state.hiddenRoms.ruby || !state.hiddenRoms.sapphire) {
    const local = await readLocalRomFolder();
    for (const game of ["ruby", "sapphire"]) {
      if (!state.hiddenRoms[game] && local[game]) {
        state.hiddenRoms[game] = local[game];
        await saveHiddenRom(game, local[game]);
      }
    }
  }
  syncHiddenButtons();
  const available = ["ruby", "sapphire"].filter((g) => state.hiddenRoms[g]);
  if (!available.length) {
    hiddenStatus(state.remoteIssue || "未找到本机 ROM，点「选择 ROM」选择 .gba 或包含 ROM 的 .zip，只保存在你的浏览器。");
    return;
  }
  await loadHiddenGame(available.includes(state.lastHiddenGame) ? state.lastHiddenGame : available[0]);
  if (state.remoteIssue) hiddenStatus(state.remoteIssue);
}

async function handleHiddenFiles(files) {
  const list = Array.from(files || []);
  for (const file of list) {
    if (/\.zip$/i.test(file.name)) {
      try {
        const zipBytes = new Uint8Array(await file.arrayBuffer());
        const entries = listZipEntries(zipBytes);
        for (const entry of entries) {
          if (!/\.gba$/i.test(entry.name)) continue;
          const data = await readZipEntry(zipBytes, entry);
          if (data.length !== 16777216) continue;
          const info = hiddenGameOf(data);
          if (!info) continue;
          state.hiddenRoms[info.game] = data;
          await saveHiddenRom(info.game, data);
        }
      } catch (_) {}
      continue;
    }
    if (file.size !== 16777216) continue;
    const data = new Uint8Array(await file.arrayBuffer());
    const info = hiddenGameOf(data);
    if (!info) continue;
    state.hiddenRoms[info.game] = data;
    await saveHiddenRom(info.game, data);
  }
  syncHiddenButtons();
  const available = ["ruby", "sapphire"].filter((g) => state.hiddenRoms[g]);
  if (available.length) {
    await loadHiddenGame(available.includes(state.lastHiddenGame) ? state.lastHiddenGame : available[0]);
  } else {
    hiddenStatus("没有识别到可用的美版原版 ROM。");
  }
}

async function activateHiddenMode() {
  if (!state.hiddenMode) {
    state.hiddenMode = true;
    $("#term").textContent = "";
    termLine("调试模式已启用");
    await bootstrapHiddenRoms();
  }
}

/* ================= 自动更新 ================= */

const REPO_API = "https://api.github.com/repos/UWorldGX/pkmn_rs_chn_rsc/releases/latest";
const BUNDLED_KEYS = Object.keys(window.RSC_PATCHES || {});
const RELEASE_ASSET_RE = /Manual.*\.zip$/i;

state.release = {
  edition: window.RSC_EDITION || "v3a",
  publishedAt: window.RSC_PUBLISHED_AT || "2026-10-29T10:52:46Z",
};
state.pendingRelease = null;

function renderPatchDate() {
  const valueEl = $("#patchDateValue");
  const heroBadge = $("#heroEditionBadge");
  const edition = state.release.edition || "v3a";
  if (heroBadge) {
    const langLabel = state.lang === "cht" ? (window.rscT ? rscT("繁中") : "繁中") : (window.rscT ? rscT("简中") : "简中");
    heroBadge.textContent = langLabel + " " + edition;
  }
  if (!valueEl) return;
  const d = state.release.publishedAt ? new Date(state.release.publishedAt) : null;
  valueEl.textContent = d && !isNaN(d.getTime())
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    : "未知";
}
renderPatchDate();

function showUpdateBanner(title, msg, options = {}) {
  const banner = $("#updateBanner");
  const { showButtons = false } = options;
  $("#updateTitle").textContent = title;
  $("#updateMsg").textContent = msg;
  $("#updateNow").hidden = !showButtons;
  banner.hidden = false;
}

function hideUpdateBanner() {
  $("#updateBanner").hidden = true;
}

/**
 * 将 GitHub Release API 响应归一化为内部更新信息。
 * 只关心官方 Manual 补丁包资源；找不到则返回 null。
 */
function normalizeRelease(data) {
  const asset = (data.assets || []).find((a) => RELEASE_ASSET_RE.test(a.name || ""));
  if (!asset) return null;
  return {
    tag: data.tag_name,
    publishedAt: data.published_at,
    htmlUrl: data.html_url,
    assetName: asset.name,
    assetSize: asset.size,
  };
}

async function checkRelease() {
  const mayHaveLocalApi = (location.hostname === "127.0.0.1" || location.hostname === "localhost") && location.port === "8765";
  if (mayHaveLocalApi) {
    try {
      const res = await fetch("/api/release", { cache: "no-store" });
      if (res.ok) return { mode: "local", release: await res.json() };
    } catch (_) {}
  }
  try {
    const res = await fetch(REPO_API, {
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    return { mode: "direct", release: normalizeRelease(await res.json()) };
  } catch (_) {
    return null;
  }
}

function openPatchDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error("IndexedDB 不可用"));
    const req = indexedDB.open("rsc-patch-web", 2);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("patches")) {
        req.result.createObjectStore("patches");
      }
      if (!req.result.objectStoreNames.contains("roms")) {
        req.result.createObjectStore("roms");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readPatchCache() {
  const db = await openPatchDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("patches", "readonly");
    const req = tx.objectStore("patches").get("latest");
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function writePatchCache(value) {
  const db = await openPatchDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("patches", "readwrite");
    tx.objectStore("patches").put(value, "latest");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function findEocd(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = Math.max(0, bytes.length - 66000);
  for (let i = bytes.length - 22; i >= start; i--) {
    if (view.getUint32(i, true) === 0x06054b50) return i;
  }
  throw new Error("补丁包不是有效的 ZIP 文件");
}

function listZipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocd(bytes);
  const count = view.getUint16(eocd + 10, true);
  let pos = view.getUint32(eocd + 16, true);
  const utf8Decoder = new TextDecoder("utf-8");
  const gbkDecoder = new TextDecoder("gbk");
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) throw new Error("ZIP 目录损坏");
    const flags = view.getUint16(pos + 8, true);
    const decoder = flags & 0x800 ? utf8Decoder : gbkDecoder;
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    entries.push({ name, method, compressedSize, uncompressedSize, localOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function readZipEntry(bytes, entry) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const o = entry.localOffset;
  if (view.getUint32(o, true) !== 0x04034b50) throw new Error(`ZIP 条目损坏：${entry.name}`);
  const nameLen = view.getUint16(o + 26, true);
  const extraLen = view.getUint16(o + 28, true);
  const start = o + 30 + nameLen + extraLen;
  const compressed = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return compressed;
  if (entry.method !== 8) throw new Error(`不支持的 ZIP 压缩方式：${entry.method}`);
  if (typeof DecompressionStream === "undefined") {
    throw new Error("当前浏览器不支持 ZIP 解压，请改用新版 Chrome / Edge");
  }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function patchKeyFromName(name) {
  if (!/\.(bps|ips)$/i.test(name)) return null;
  let lang, game;
  if (/繁中版|繁體|紅寶石|藍寶石/.test(name)) {
    lang = "cht";
    game = name.includes("紅寶石") ? "ruby" : name.includes("藍寶石") ? "sapphire" : null;
  } else {
    lang = "chs";
    game = name.includes("红宝石") ? "ruby" : name.includes("蓝宝石") ? "sapphire" : null;
  }
  if (!game) return null;
  const p = `${lang}/${game}/`;

  // ROM 头补丁未纳入；功能补丁无 J版/E版 标识，先判断
  if (/ROM頭|ROM头/.test(name)) return null;
  if (/地圖|地图/.test(name)) return p + "func/map";
  if (/盲文/.test(name)) return p + "func/braille";
  if (/版權|版权/.test(name)) return p + "func/copyright";

  if (/升级|升級/.test(name) && /\.bps$/i.test(name)) {
    if (/1\.0/.test(name)) return p + "upgrade/1.0";
    if (/1\.1/.test(name)) return p + "upgrade/1.1";
    return null;
  }

  const style = /J版/.test(name) ? "jp" : /E版/.test(name) ? "en" : null;
  if (/\.bps$/i.test(name)) return style ? p + `${style}/bps` : null;

  if (style && /中文名/.test(name)) return p + `${style}/cn_name`;
  if (style && /日文名/.test(name)) return p + `${style}/jp_name`;
  if (style && /D商名/.test(name)) return p + `${style}/pirate_name`;
  if (style && /(旧官译|舊官譯).*PM/i.test(name)) return p + `${style}/classic_pm`;
  if (style && /(旧官译|舊官譯)/.test(name)) return p + `${style}/classic_misc`;
  return null;
}

async function buildPatchesFromZip(bytes) {
  const entries = listZipEntries(bytes);
  const patches = Object.create(null);
  for (const entry of entries) {
    const key = patchKeyFromName(entry.name);
    if (!key) continue;
    const data = await readZipEntry(bytes, entry);
    if (data.length === entry.uncompressedSize) patches[key] = bytesToBase64(data);
  }
  return patches;
}

async function fetchAssetBytes(info, release) {
  if (info.mode === "local") {
    const res = await fetch(`/api/asset?name=${encodeURIComponent(release.assetName)}`);
    if (!res.ok) throw new Error(`本地代理下载失败（${res.status}）`);
    return new Uint8Array(await res.arrayBuffer());
  }

  const assetUrl = `https://github.com/UWorldGX/pkmn_rs_chn_rsc/releases/download/${encodeURIComponent(release.tag)}/${encodeURIComponent(release.assetName)}`;
  const proxies = [
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
    (u) => `https://cors.eu.org/${u}`,
  ];
  const errors = [];
  for (const proxy of proxies) {
    try {
      const res = await fetch(proxy(assetUrl));
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      errors.push(`${res.status}`);
    } catch (err) {
      errors.push(err.message || "网络错误");
    }
  }
  throw new Error(`公共代理均不可用（${errors.join(" / ")}）。请运行 start.bat 后重试。`);
}

/** 把新拉取到的补丁数据替换进运行时，并清空解码缓存、刷新版本/日期与摘要显示。 */
function applyPatchData(data) {
  window.RSC_PATCHES = data.patches;
  window.RSC_EDITION = data.edition;
  window.RSC_PUBLISHED_AT = data.publishedAt;
  state.release = { edition: data.edition, publishedAt: data.publishedAt };
  Object.keys(patchCache).forEach((key) => delete patchCache[key]);
  $("#releaseNav").href = `https://github.com/UWorldGX/pkmn_rs_chn_rsc/releases/tag/${encodeURIComponent(data.edition)}`;
  renderPatchDate();
  renderSummary();
}

/**
 * 即时更新流程：下载官方 Manual 补丁包 → 重建双语补丁数据 → 与内置数据合并 → 写入本地缓存并生效。
 * 仅本地运行时可用；GitHub Pages 下靠 Actions 每日同步静态文件。
 */
async function performUpdate(info, release) {
  showUpdateBanner(`正在更新到 ${release.tag}`, "下载并解压最新补丁包，请稍候…");
  const bytes = await fetchAssetBytes(info, release);
  const fresh = await buildPatchesFromZip(bytes);
  const freshKeys = Object.keys(fresh);
  if (!freshKeys.some((k) => k.endsWith("/bps"))) {
    throw new Error("新补丁包中没有识别到基础 BPS 补丁");
  }

  const missing = BUNDLED_KEYS.filter((k) => !fresh[k]);
  const patches = Object.assign(Object.create(null), window.RSC_PATCHES, fresh);
  const data = { edition: release.tag, publishedAt: release.publishedAt, patches };
  try {
    await writePatchCache(data);
  } catch (_) {}
  applyPatchData(data);

  const hint = missing.length ? `，${missing.length} 个旧补丁仍在沿用（新包未找到同名文件）` : "";
  showUpdateBanner(`已更新到 ${release.tag}`, `补丁数据已替换为最新版本${hint}。`);
  setTimeout(() => hideUpdateBanner(), 8000);
}

/**
 * 更新初始化：先恢复本地补丁缓存（仅当比内置更新），再检查最新 Release。
 * 本地模式可即时下载更新；Pages 模式只提示用户等待仓库自动同步。
 */
async function initUpdater() {
  try {
    const cached = await readPatchCache();
    if (cached && cached.patches && Date.parse(cached.publishedAt) > Date.parse(state.release.publishedAt)) {
      applyPatchData(cached);
    }
  } catch (_) {}

  const info = await checkRelease();
  if (!info || !info.release) {
    showUpdateBanner("暂时无法检查更新", "内置补丁仍可正常使用；稍后刷新页面再试即可。");
    setTimeout(() => hideUpdateBanner(), 5000);
    return;
  }

  if (Date.parse(info.release.publishedAt) <= Date.parse(state.release.publishedAt)) {
    hideUpdateBanner();
    return;
  }
  if (sessionStorage.getItem("rsc_dismissed_release") === info.release.tag) {
    hideUpdateBanner();
    return;
  }

  state.pendingRelease = { info, release: info.release };
  if (info.mode !== "local") {
    showUpdateBanner(`发现新版本 ${info.release.tag}`, "补丁由仓库的自动更新流程同步到本页；刷新页面即可获取最新数据。", { showButtons: true });
    return;
  }

  showUpdateBanner(`发现新版本 ${info.release.tag}`, "正在自动下载并更新补丁…");
  try {
    await performUpdate(info, info.release);
  } catch (err) {
    showUpdateBanner(`发现新版本 ${info.release.tag}`, `${err.message} 也可前往发布页手动下载。`, { showButtons: true });
  }
}

/* ================= 事件绑定 ================= */

// hash 导航
window.addEventListener("hashchange", renderNav);
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-go]");
  if (t) { go(t.dataset.go); return; }
  const st = e.target.closest(".st");
  if (st) go("step" + st.dataset.n);
});

// 标题「重返丰缘」连续点击 3 次进入调试模式（无可见提示）
$("#heroTitle").addEventListener("click", () => {
  logoClickCount++;
  clearTimeout(logoClickTimer);
  logoClickTimer = setTimeout(() => { logoClickCount = 0; }, 1500);
  if (logoClickCount >= 3) {
    logoClickCount = 0;
    go(currentName() === "hidden" ? "step1" : "hidden");
  }
});

// STEP 1 导入
$("#pick").addEventListener("click", (e) => { e.stopPropagation(); $("#file").click(); });
$("#drop").addEventListener("click", () => $("#file").click());
$("#drop").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#file").click(); }
});
$("#file").addEventListener("change", (e) => { handleRomFiles(e.target.files); e.target.value = ""; });

// 全页面拖放
let dragDepth = 0;
let dropOverlay = null;
function dragHasFiles(e) {
  const types = e.dataTransfer && e.dataTransfer.types;
  return !!types && Array.prototype.indexOf.call(types, "Files") !== -1;
}
function getDropOverlay() {
  if (dropOverlay) return dropOverlay;
  dropOverlay = document.createElement("div");
  dropOverlay.className = "gdo";
  dropOverlay.hidden = true;
  dropOverlay.innerHTML =
    '<div class="c"><div class="ic">📥</div><div class="t">松开即可载入 ROM</div>' +
    '<div class="s">支持 .gba 美版原版 ROM' + (state.hiddenMode ? "，调试模式下也支持 .zip" : "") + "</div></div>";
  document.body.appendChild(dropOverlay);
  return dropOverlay;
}
function setDropOverlay(show) {
  getDropOverlay().hidden = !show;
  $("#drop").classList.toggle("over", show);
}
document.addEventListener("dragenter", (e) => {
  if (!dragHasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  setDropOverlay(true);
});
document.addEventListener("dragover", (e) => {
  if (!dragHasFiles(e)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
});
document.addEventListener("dragleave", (e) => {
  if (!dragHasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) setDropOverlay(false);
});
document.addEventListener("drop", (e) => {
  if (!dragHasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  setDropOverlay(false);
  const files = Array.from(e.dataTransfer.files || []);
  if (!files.length) return;
  if (state.hiddenMode) handleHiddenFiles(files);
  else handleRomFiles(files);
});

// STEP 2 配置
$$('input[name="mode"]').forEach((i) => i.addEventListener("change", () => { readConfigFromUI(); syncConfigUI(); }));
$$('input[name="tr"],input[name="logo"],input[name="xfer"],input[name="nameLang"]').forEach((i) =>
  i.addEventListener("change", () => { readConfigFromUI(); configNameRules(); renderSummary(); })
);
["#extraMap", "#extraBraille", "#extraCopyright"].forEach((sel) =>
  $(sel).addEventListener("change", () => { readConfigFromUI(); renderSummary(); })
);
$("#oname").addEventListener("input", renderSummary);
$("#to3").addEventListener("click", () => { if (state.detected) go("step3"); });

// STEP 3 生成
$("#gen").addEventListener("click", generate);
$("#downloadBtn").addEventListener("click", downloadResult);

// 更新提示
$("#updateNow").addEventListener("click", () => {
  const url = state.pendingRelease && state.pendingRelease.release.htmlUrl
    ? state.pendingRelease.release.htmlUrl
    : "https://github.com/UWorldGX/pkmn_rs_chn_rsc/releases";
  window.open(url, "_blank", "noopener");
});

// 隐藏模式
$("#hiddenRuby").addEventListener("click", () => loadHiddenGame("ruby"));
$("#hiddenSapphire").addEventListener("click", () => loadHiddenGame("sapphire"));
$("#hiddenRemote").addEventListener("click", () => reloadRemoteRoms());
$("#hiddenPick").addEventListener("click", () => $("#hiddenRomInput").click());
$("#hiddenRomInput").addEventListener("change", (e) => { handleHiddenFiles(e.target.files); e.target.value = ""; });

// 隐藏模式开关 / 按钮
$$("[data-h]").forEach((i) => i.addEventListener("change", () => {
  termLine(i.dataset.h + "：" + (i.checked ? "开" : "关"));
  if (i.dataset.h === "输出调试日志") state.verbose = i.checked;
  if (i.dataset.h === "跳过 CRC32 校验") state.skipCrc = i.checked;
}));
$("#exp").addEventListener("click", () => {
  const resolved = resolvePatches();
  const T = (s) => (window.rscT ? rscT(s) : s);
  const TL = (s) => (window.rscTLong ? rscTLong(s) : T(s));
  const text = resolved
    ? [...resolved.bps, ...resolved.ips].map((p) => TL(PATCH_LABELS[p.key] || p.label)).join("\n")
    : T("未选择");
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "rsc_patch_list.txt";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  termLine("补丁清单已导出");
});
$("#rst").addEventListener("click", () => {
  $$("[data-h]").forEach((i) => { i.checked = /偏移表|调试/.test(i.dataset.h); });
  state.verbose = true;
  state.skipCrc = false;
  $("#term").textContent = "";
  termLine("已重置");
  resetAll();
});

/* ================= 语言切换 ================= */
function applyLangToDynamic() {
  // 繁中版无「旧官译」补丁，隐藏该选项；若正处于 classic 则回退到 modern
  const trClassic = $("#trClassic");
  if (trClassic) trClassic.hidden = state.lang === "cht";
  if (state.lang === "cht" && state.manual.translation === "classic") {
    state.manual.translation = "modern";
    const modern = $('input[name="tr"][value="modern"]');
    if (modern) modern.checked = true;
  }
  // 语言按钮：高亮当前语言
  const sw = $("#langSw");
  if (sw) {
    sw.textContent = state.lang === "cht" ? "繁體" : "简体";
    sw.classList.toggle("active", state.lang === "cht");
  }
  // 重新渲染动态内容
  renderRomRows();
  refreshRomMeta();
  renderPatchDate();
  renderSummary();
}

function switchLang() {
  const next = state.lang === "cht" ? "chs" : "cht";
  state.lang = next;
  if (window.rscSetLang) window.rscSetLang(next);
  applyLangToDynamic();
  applyI18n(document);
}

if ($("#langSw")) $("#langSw").addEventListener("click", switchLang);

/* ================= 初始化 ================= */

renderNav();
readConfigFromUI();
syncConfigUI();
configNameRules();
if (window.applyI18n) applyI18n(document);
applyLangToDynamic();
restoreSlots();
initUpdater();
