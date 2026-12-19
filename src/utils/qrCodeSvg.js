// Pure ISO/IEC 18004 QR Code SVG Generator (Byte mode, ECC Level M, Versions 1-6)
// Zero external dependencies; renders razor-sharp crispEdges vector SVG for 300 DPI thermal label printers.

// Version 1..6 ECC Level M table: [totalCodewords, ecCodewordsPerBlock, numBlocks, alignmentCenters]
const QR_VERSIONS_M = [
  null,
  { size: 21, totalCW: 26, ecPerBlock: 10, blocks: 1, align: [] },          // V1: up to 14 bytes
  { size: 25, totalCW: 44, ecPerBlock: 16, blocks: 1, align: [6, 18] },     // V2: up to 26 bytes
  { size: 29, totalCW: 70, ecPerBlock: 26, blocks: 1, align: [6, 22] },     // V3: up to 42 bytes
  { size: 33, totalCW: 100, ecPerBlock: 18, blocks: 2, align: [6, 26] },    // V4: up to 62 bytes
  { size: 37, totalCW: 134, ecPerBlock: 24, blocks: 2, align: [6, 30] },    // V5: up to 84 bytes
  { size: 41, totalCW: 172, ecPerBlock: 16, blocks: 4, align: [6, 34] }     // V6: up to 106 bytes
];

// GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecLen - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecLen - 1] = gfMul(gen[ecLen], factor);
  }
  return rem;
}

function encodeUtf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return out;
}

function chooseVersion(byteLen) {
  for (let v = 1; v <= 6; v++) {
    const cfg = QR_VERSIONS_M[v];
    const dataCW = cfg.totalCW - cfg.ecPerBlock * cfg.blocks;
    // Byte mode header: 4 bits mode + 8 bits length = 12 bits; +4 bits terminator fits in 2 bytes overhead
    const capacity = dataCW - 2;
    if (byteLen <= capacity) return v;
  }
  return 6;
}

function buildCodewords(bytes, version) {
  const cfg = QR_VERSIONS_M[version];
  const dataCW = cfg.totalCW - cfg.ecPerBlock * cfg.blocks;
  const maxBytes = dataCW - 2;
  const payload = bytes.slice(0, maxBytes);

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode 0100 (Byte) + 8-bit character count (versions 1..9)
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);

  // Terminator (up to 4 zero bits)
  const targetBits = dataCW * 8;
  const termLen = Math.min(4, targetBits - bits.length);
  pushBits(0, termLen);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  // Convert bits to data bytes
  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataBytes.push(b);
  }

  // Pad with alternating 0xEC, 0x11
  let padToggle = 0;
  while (dataBytes.length < dataCW) {
    dataBytes.push(padToggle === 0 ? 0xec : 0x11);
    padToggle ^= 1;
  }

  // Split into equal blocks (for V1..V6 Level M all blocks have identical size)
  const blockDataLen = dataCW / cfg.blocks;
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < cfg.blocks; b++) {
    const slice = dataBytes.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEcc(slice, cfg.ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const result = [];
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < cfg.blocks; b++) result.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < cfg.ecPerBlock; i++) {
    for (let b = 0; b < cfg.blocks; b++) result.push(ecBlocks[b][i]);
  }
  return result;
}

function createMatrix(size) {
  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunction = Array.from({ length: size }, () => new Uint8Array(size));
  return { size, modules, isFunction };
}

function setFunc(m, r, c, val) {
  if (r < 0 || c < 0 || r >= m.size || c >= m.size) return;
  m.modules[r][c] = val ? 1 : 0;
  m.isFunction[r][c] = 1;
}

function drawFinderPattern(m, row, col) {
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || c < 0 || r >= m.size || c >= m.size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      setFunc(m, r, c, inOuter && (isBorder || isCore));
    }
  }
}

function drawAlignmentPattern(m, cr, cc) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      setFunc(m, cr + dr, cc + dc, dist !== 1);
    }
  }
}

function drawFunctionPatterns(m, version) {
  const { size } = m;
  const cfg = QR_VERSIONS_M[version];

  // Finder patterns + separators
  drawFinderPattern(m, 0, 0);
  drawFinderPattern(m, 0, size - 7);
  drawFinderPattern(m, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(m, 6, i, i % 2 === 0);
    setFunc(m, i, 6, i % 2 === 0);
  }

  // Alignment patterns (V2+)
  if (cfg.align.length >= 2) {
    for (const r of cfg.align) {
      for (const c of cfg.align) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) {
          continue;
        }
        drawAlignmentPattern(m, r, c);
      }
    }
  }

  // Reserve format info areas (filled after mask selection)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(m, 8, i, false);
      setFunc(m, i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(m, 8, size - 1 - i, false);
  }
  for (let i = 0; i < 7; i++) {
    setFunc(m, size - 1 - i, 8, false);
  }
  // Dark module (always 1)
  setFunc(m, size - 8, 8, true);
}

function placeDataBits(m, codewords) {
  const { size } = m;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5; // skip vertical timing column
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!m.isFunction[row][c]) {
          let dark = 0;
          if (bitIdx < totalBits) {
            dark = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          m.modules[row][c] = dark;
        }
      }
    }
    upward = !upward;
  }
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function computeFormatBits(mask) {
  // ECC Level M = 00 (2 bits), mask = 3 bits
  const data = (0b00 << 3) | (mask & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function writeFormatInfo(m, mask) {
  const { size } = m;
  const bits = computeFormatBits(mask);
  const getBit = (idx) => (bits >>> idx) & 1;

  // Around top-left finder
  const tlRows = [0, 1, 2, 3, 4, 5, 7, 8, 8, 8, 8, 8, 8, 8, 8];
  const tlCols = [8, 8, 8, 8, 8, 8, 8, 8, 7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < 15; i++) {
    m.modules[tlRows[i]][tlCols[i]] = getBit(i);
  }

  // Split across bottom-left (col 8, row size-1 up to size-7 => bits 14..8) and top-right (row 8, col size-1 left to size-8 => bits 0..7)
  for (let i = 0; i < 8; i++) {
    m.modules[8][size - 1 - i] = getBit(i);
  }
  for (let i = 0; i < 7; i++) {
    m.modules[size - 1 - i][8] = getBit(14 - i);
  }
}

function applyMaskCopy(base, mask) {
  const { size } = base;
  const copy = createMatrix(size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      copy.isFunction[r][c] = base.isFunction[r][c];
      const v = base.modules[r][c];
      copy.modules[r][c] = !base.isFunction[r][c] && maskBit(mask, r, c) ? (v ^ 1) : v;
    }
  }
  writeFormatInfo(copy, mask);
  return copy;
}

function computePenalty(m) {
  const { size, modules } = m;
  let score = 0;

  // Rule 1: adjacent modules in row/col with same color (>=5)
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: balance of dark modules
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) dark += modules[r][c];
  }
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;

  return score;
}

export function generateQrMatrix(text) {
  const cleaned = String(text ?? "").trim();
  if (!cleaned) return null;

  const bytes = encodeUtf8Bytes(cleaned);
  const version = chooseVersion(bytes.length);
  const cfg = QR_VERSIONS_M[version];
  const codewords = buildCodewords(bytes, version);

  const base = createMatrix(cfg.size);
  drawFunctionPatterns(base, version);
  placeDataBits(base, codewords);

  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMaskCopy(base, mask);
    const pen = computePenalty(candidate);
    if (pen < bestScore) {
      bestScore = pen;
      best = candidate;
    }
  }
  return best;
}

export function generateQrCodeSvg(text, { quietZone = 2 } = {}) {
  const qr = generateQrMatrix(text);
  if (!qr) return "";

  const { size, modules } = qr;
  const total = size + quietZone * 2;
  const paths = [];

  // Merge consecutive horizontal dark modules into single rects for compact, ultra-crisp SVG
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (modules[r][c]) {
        const start = c;
        while (c < size && modules[r][c]) c++;
        paths.push(`<rect x="${start + quietZone}" y="${r + quietZone}" width="${c - start}" height="1"/>`);
      } else {
        c++;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="100%" height="100%" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><g fill="#000">${paths.join("")}</g></svg>`;
}
