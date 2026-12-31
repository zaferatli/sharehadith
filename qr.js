'use strict';
/** A small QR code maker: bytes only, error correction M, up to version 10 (213 letters), which is plenty for a link. */
window.qrOf = (() => {
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

  /* Arithmetic of the field the error correction works in. */
  const times = (x, y) => {
    let z = 0;
    for (let i = 7; i >= 0; i -= 1) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  };
  const divisorOf = degree => {
    const result = Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i += 1) {
      for (let j = 0; j < degree; j += 1) {
        result[j] = times(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = times(root, 2);
    }
    return result;
  };
  const remainderOf = (data, divisor) => {
    const result = Array(divisor.length).fill(0);
    for (const byte of data) {
      const factor = byte ^ result.shift();
      result.push(0);
      divisor.forEach((value, i) => { result[i] ^= times(value, factor); });
    }
    return result;
  };

  /** All the bytes a version holds, data and correction together. */
  const capacity = version => {
    const marks = version > 1 ? Math.floor(version / 7) + 2 : 0;
    const modules = (16 * version + 128) * version + 64 - (marks ? (25 * marks - 10) * marks - 55 : 0) - (version > 6 ? 36 : 0);
    return Math.floor(modules / 8);
  };
  const room = version => capacity(version) - ECC[version] * BLOCKS[version];

  const codewords = (bytes, version) => {
    const bits = [];
    const put = (value, length) => { for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1); };
    put(4, 4);
    put(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach(byte => put(byte, 8));
    put(0, Math.min(4, room(version) * 8 - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < room(version) * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = Array.from({length: bits.length / 8}, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));

    const count = BLOCKS[version];
    const short = count - (capacity(version) % count);
    const size = Math.floor(capacity(version) / count) - ECC[version];
    const divisor = divisorOf(ECC[version]);
    let at = 0;
    const blocks = Array.from({length: count}, (_, i) => {
      const part = data.slice(at, at += size + (i < short ? 0 : 1));
      return {part, check: remainderOf(part, divisor)};
    });
    const mixed = [];
    for (let i = 0; i <= size; i += 1) blocks.forEach(({part}) => { if (i < part.length) mixed.push(part[i]); });
    for (let i = 0; i < ECC[version]; i += 1) blocks.forEach(({check}) => mixed.push(check[i]));
    return mixed;
  };

  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

  const build = (words, version, mask) => {
    const size = version * 4 + 17;
    const dark = Array.from({length: size}, () => Array(size).fill(false));
    const fixed = Array.from({length: size}, () => Array(size).fill(false));
    const set = (x, y, value) => {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      dark[y][x] = Boolean(value);
      fixed[y][x] = true;
    };
    for (let i = 0; i < size; i += 1) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy += 1) {
        for (let dx = -4; dx <= 4; dx += 1) {
          const ring = Math.max(Math.abs(dx), Math.abs(dy));
          set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
        }
      }
    }
    const marks = version > 1 ? Math.floor(version / 7) + 2 : 0;
    const step = marks ? Math.ceil((version * 4 + 4) / (marks * 2 - 2)) * 2 : 0;
    const places = marks ? [6, ...Array.from({length: marks - 1}, (_, i) => size - 7 - step * (marks - 2 - i))] : [];
    places.forEach((cx, i) => places.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === marks - 1) || (i === marks - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    // What kind of code this is, written twice. Level M is 0, so only the mask is in it.
    let rest = mask;
    for (let i = 0; i < 10; i += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const format = ((mask << 10) | rest) ^ 0x5412;
    const bit = i => (format >>> i) & 1;
    for (let i = 0; i <= 5; i += 1) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, bit(i));
    set(8, size - 8, 1);
    if (version > 6) {
      let left = version;
      for (let i = 0; i < 12; i += 1) left = (left << 1) ^ ((left >>> 11) * 0x1f25);
      const number = (version << 12) | left;
      for (let i = 0; i < 18; i += 1) {
        const [a, b] = [size - 11 + (i % 3), Math.floor(i / 3)];
        set(a, b, (number >>> i) & 1);
        set(b, a, (number >>> i) & 1);
      }
    }
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let turn = 0; turn < size; turn += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = right - j;
          const y = ((right + 1) & 2) === 0 ? size - 1 - turn : turn;
          if (fixed[y][x]) continue;
          const value = i < words.length * 8 && ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          dark[y][x] = value !== (MASKS[mask](x, y) === 0);
          i += 1;
        }
      }
    }
    return dark;
  };

  /** How hard a pattern is to read: long runs, solid squares, stretches like a corner mark, too much of one colour. */
  const penalty = dark => {
    const size = dark.length;
    let sum = 0;
    for (const rows of [dark, dark.map((_, x) => dark.map(row => row[x]))]) {
      for (const row of rows) {
        const text = row.map(Number).join('');
        for (const run of text.match(/0{5,}|1{5,}/g) ?? []) sum += run.length - 2;
        sum += 40 * ((text.match(/(?=00001011101)/g) ?? []).length + (text.match(/(?=10111010000)/g) ?? []).length);
      }
    }
    for (let y = 1; y < size; y += 1) for (let x = 1; x < size; x += 1) if (dark[y][x] === dark[y][x - 1] && dark[y][x] === dark[y - 1][x] && dark[y][x] === dark[y - 1][x - 1]) sum += 3;
    const share = dark.flat().filter(Boolean).length / size ** 2;
    return sum + Math.floor(Math.abs(share - 0.5) * 20) * 10;
  };

  /** Rows of true (dark) and false, or null when the text is too long. */
  return text => {
    const bytes = [...new TextEncoder().encode(text)];
    const version = ECC.findIndex((_, v) => v > 0 && bytes.length + (v < 10 ? 2 : 3) <= room(v));
    if (version < 0) return null;
    const words = codewords(bytes, version);
    return MASKS.map((_, mask) => build(words, version, mask)).map(dark => ({dark, cost: penalty(dark)})).reduce((best, next) => (next.cost < best.cost ? next : best)).dark;
  };
})();
