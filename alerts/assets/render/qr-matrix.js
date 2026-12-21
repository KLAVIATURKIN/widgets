// Level Q block parameters for versions 4 through 32. The smallest version
// preserves the original 33-module Twitch code. The largest fits the editor's
// 360-character limit even when each UTF-16 code unit needs three UTF-8 bytes.
// Entries are [data codewords, block count, check codewords per block].
const levels = [
  [48, 2, 26], [62, 4, 18], [76, 4, 24], [88, 6, 18], [110, 6, 22],
  [132, 8, 20], [154, 8, 24], [180, 8, 28], [206, 10, 26], [244, 12, 24],
  [261, 16, 20], [295, 12, 30], [325, 17, 24], [367, 16, 28], [397, 18, 28],
  [445, 21, 26], [485, 20, 30], [512, 23, 28], [568, 23, 30], [614, 25, 30],
  [664, 27, 30], [718, 29, 30], [754, 34, 28], [808, 34, 30], [871, 35, 30],
  [911, 38, 30], [985, 40, 30], [1033, 43, 30], [1115, 45, 30]
];

// QR Reed-Solomon arithmetic uses the same byte field for every version.
// Repeat the powers so the inner checksum loop needs no division or bit loop.
const powers = new Uint8Array(510);
const logs = new Uint8Array(256);
for (let i = 0, value = 1; i < 255; i++) {
  powers[i] = powers[i + 255] = value;
  logs[value] = i;
  value <<= 1;
  if (value & 256) {
    value ^= 0x11d;
  }
}

function multiply(left, right) {
  return left && right ? powers[logs[left] + logs[right]] : 0;
}

function generator(check) {
  const coefficients = new Uint8Array(check);
  coefficients[check - 1] = 1;
  let root = 1;
  for (let degree = 0; degree < check; degree++) {
    for (let i = 0; i < check; i++) {
      coefficients[i] = multiply(coefficients[i], root) ^ (coefficients[i + 1] ?? 0);
    }
    root = multiply(root, 2);
  }
  return coefficients;
}

function checksum(block, divisor) {
  const check = divisor.length;
  const remainder = new Uint8Array(check);
  for (const byte of block) {
    const factor = byte ^ remainder[0];
    remainder.copyWithin(0, 1);
    remainder[check - 1] = 0;
    for (let i = 0; i < check; i++) {
      remainder[i] ^= multiply(factor, divisor[i]);
    }
  }
  return remainder;
}

function codewords(bytes, version) {
  const [length, count, check] = levels[version - 4];
  const data = new Uint8Array(length);
  // Byte mode uses an 8-bit length until version 10 and 16 bits thereafter.
  const header = version < 10 ? 2 : 3;
  data[0] = 0x40 | (bytes.length >> (header === 2 ? 4 : 12));
  if (header === 3) {
    data[1] = bytes.length >> 4;
  }
  data[header - 1] = bytes.length << 4;
  bytes.forEach((byte, i) => {
    data[i + header - 1] |= byte >> 4;
    data[i + header] = byte << 4;
  });
  const end = bytes.length + header;
  for (let i = end; i < length; i++) {
    data[i] = (i - end) % 2 ? 0x11 : 0xec;
  }

  // Shorter Reed-Solomon blocks come first. Interleave data and checks separately.
  const blocks = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const size = Math.floor(length / count) + Number(i >= count - length % count);
    blocks.push(data.subarray(offset, offset + size));
    offset += size;
  }
  const divisor = generator(check);
  const result = [];
  for (const group of [blocks, blocks.map(block => checksum(block, divisor))]) {
    for (let i = 0; i < group.at(-1).length; i++) {
      for (const block of group) {
        if (i < block.length) {
          result.push(block[i]);
        }
      }
    }
  }
  return result;
}

function drawMarker(grid, cx, cy, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const row = grid[cy + dy];
      const x = cx + dx;
      if (row && x >= 0 && x < grid.length) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        row[x] = radius === 4 ? d !== 2 && d !== 4 : d !== 1;
      }
    }
  }
}

function placeVersion(grid, version) {
  let remainder = version;
  for (let i = 0; i < 12; i++) {
    remainder = (remainder << 1) ^ ((remainder >> 11) * 0x1f25);
  }
  const bits = (version << 12) | remainder;
  for (let i = 0; i < 18; i++) {
    const x = grid.length - 11 + i % 3;
    const y = Math.floor(i / 3);
    grid[x][y] = grid[y][x] = Boolean(bits & (1 << i));
  }
}

function fixedPatterns(version) {
  const size = 17 + 4 * version;
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  for (let i = 0; i < size; i++) {
    grid[i][6] = grid[6][i] = i % 2 === 0;
  }
  drawMarker(grid, 3, 3, 4);
  drawMarker(grid, size - 4, 3, 4);
  drawMarker(grid, 3, size - 4, 4);
  const count = 2 + Math.floor(version / 7);
  const step = version === 32 ? 26 : 2 * Math.ceil((size - 13) / (2 * (count - 1)));
  const centers = [6];
  for (let i = count - 2; i >= 0; i--) {
    centers.push(size - 7 - i * step);
  }
  for (const x of centers) {
    for (const y of centers) {
      if ((x === 6 && (y === 6 || y === size - 7)) || (x === size - 7 && y === 6)) {
        continue;
      }
      drawMarker(grid, x, y, 2);
    }
  }
  if (version >= 7) {
    placeVersion(grid, version);
  }

  // Format word for level Q and mask 0, least significant bit first.
  for (let i = 0; i < 15; i++) {
    const bit = Boolean(0x355f & (1 << i));
    const y = i < 6 ? i : i < 8 ? i + 1 : size - 15 + i;
    const x = i < 8 ? size - i - 1 : i === 8 ? 7 : 14 - i;
    grid[y][8] = bit;
    grid[8][x] = bit;
  }
  grid[size - 8][8] = true;
  return grid;
}

function versionFor(bytes) {
  const index = levels.findIndex(([length], i) => bytes.length + (i < 6 ? 2 : 3) <= length);
  if (index < 0) {
    throw new RangeError("Profile URL is too long");
  }
  return index + 4;
}

// The layout needs the center of the code before the renderer needs its pixels.
export function hasCenterPatterns(bytes) {
  return versionFor(bytes) >= 7;
}

export function profileMatrix(url) {
  const bytes = typeof url === "string" ? new TextEncoder().encode(url) : url;
  const version = versionFor(bytes);
  const words = codewords(bytes, version);
  const grid = fixedPatterns(version);
  const size = grid.length;
  let bit = 0;
  let upward = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) {
      right--;
    }
    for (let row = 0; row < size; row++) {
      const y = upward ? size - 1 - row : row;
      for (let x = right; x >= right - 1; x--) {
        if (grid[y][x] === null) {
          const dark = Boolean(words[bit >> 3] & (128 >> (bit % 8)));
          grid[y][x] = dark !== ((x + y) % 2 === 0);
          bit++;
        }
      }
    }
    upward = !upward;
  }
  return grid;
}
