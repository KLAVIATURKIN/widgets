// Twitch profile URLs are ASCII and at most 43 bytes. Version 4-Q fits 46 bytes,
// with two equal blocks of 24 data bytes and 26 error-correction bytes each.
const SIZE = 33;
const BLOCK = 24;
const CHECK = 26;

function multiply(left, right) {
  let result = 0;
  while (right) {
    if (right & 1) {
      result ^= left;
    }
    left <<= 1;
    if (left & 256) {
      left ^= 0x11d;
    }
    right >>= 1;
  }
  return result;
}

function generator() {
  const coefficients = new Uint8Array(CHECK);
  coefficients[CHECK - 1] = 1;
  let root = 1;
  for (let degree = 0; degree < CHECK; degree++) {
    for (let i = 0; i < CHECK; i++) {
      coefficients[i] = multiply(coefficients[i], root) ^ (coefficients[i + 1] ?? 0);
    }
    root = multiply(root, 2);
  }
  return coefficients;
}

const divisor = generator();

function checksum(block) {
  const remainder = new Uint8Array(CHECK);
  for (const byte of block) {
    const factor = byte ^ remainder[0];
    remainder.copyWithin(0, 1);
    remainder[CHECK - 1] = 0;
    for (let i = 0; i < CHECK; i++) {
      remainder[i] ^= multiply(factor, divisor[i]);
    }
  }
  return remainder;
}

function codewords(url) {
  const data = new Uint8Array(2 * BLOCK);
  const bytes = new TextEncoder().encode(url);
  if (bytes.length > data.length - 2) {
    throw new RangeError("Profile URL is too long");
  }

  // Four mode bits, eight length bits, then bytes and a four-bit terminator.
  data[0] = 0x40 | (bytes.length >> 4);
  data[1] = bytes.length << 4;
  bytes.forEach((byte, i) => {
    data[i + 1] |= byte >> 4;
    data[i + 2] = byte << 4;
  });
  for (let i = bytes.length + 2; i < data.length; i++) {
    data[i] = (i - bytes.length) % 2 ? 0x11 : 0xec;
  }

  const left = data.slice(0, BLOCK);
  const right = data.slice(BLOCK);
  const result = [];
  for (const [a, b] of [[left, right], [checksum(left), checksum(right)]]) {
    a.forEach((byte, i) => result.push(byte, b[i]));
  }
  return result;
}

function drawMarker(grid, cx, cy, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const row = grid[cy + dy];
      const x = cx + dx;
      if (row && x >= 0 && x < SIZE) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        row[x] = radius === 4 ? d !== 2 && d !== 4 : d !== 1;
      }
    }
  }
}

function fixedPatterns() {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (let i = 0; i < SIZE; i++) {
    grid[i][6] = grid[6][i] = i % 2 === 0;
  }
  drawMarker(grid, 3, 3, 4);
  drawMarker(grid, SIZE - 4, 3, 4);
  drawMarker(grid, 3, SIZE - 4, 4);
  drawMarker(grid, SIZE - 7, SIZE - 7, 2);

  // Format word for level Q and mask 0, least significant bit first.
  for (let i = 0; i < 15; i++) {
    const bit = Boolean(0x355f & (1 << i));
    const y = i < 6 ? i : i < 8 ? i + 1 : SIZE - 15 + i;
    const x = i < 8 ? SIZE - i - 1 : i === 8 ? 7 : 14 - i;
    grid[y][8] = bit;
    grid[8][x] = bit;
  }
  grid[SIZE - 8][8] = true;
  return grid;
}

export function profileMatrix(url) {
  const words = codewords(url);
  const grid = fixedPatterns();
  let bit = 0;
  let upward = true;
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === 6) {
      right--;
    }
    for (let row = 0; row < SIZE; row++) {
      const y = upward ? SIZE - 1 - row : row;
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
