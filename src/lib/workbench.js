import { analyzeSequence } from './sequence.js';

const PAIRS = { A: 'T', T: 'A', G: 'C', C: 'G' };
const STOPS = new Set(['TAA', 'TAG', 'TGA']);
// NCBI translation table 1, ordered T,C,A,G in each codon position.
const AMINO = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
export const CODONS = Object.fromEntries([...'TCAG'].flatMap((a, i) => [...'TCAG'].flatMap((b, j) => [...'TCAG'].map((c, k) => [a + b + c, AMINO[i * 16 + j * 4 + k]]))));
export const ENZYMES = [
  { name: 'EcoRI', site: 'GAATTC', cut: 1 },
  { name: 'BamHI', site: 'GGATCC', cut: 1 },
  { name: 'HindIII', site: 'AAGCTT', cut: 1 },
  { name: 'EcoRV', site: 'GATATC', cut: 3 },
  { name: 'HaeIII', site: 'GGCC', cut: 2 },
];
export const reverseComplement = sequence => [...sequence].reverse().map(base => PAIRS[base]).join('');

export function parseRecords(raw) {
  if (String(raw).length > 600000) throw new Error('输入文件过大，文本最多 600,000 字符。');
  const records = [];
  let record;
  for (const line of String(raw).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (line.trimStart().startsWith('>')) {
      record = { name: line.trim().slice(1).trim() || `未命名记录 ${records.length + 1}`, sequence: '' };
      records.push(record);
    } else {
      const part = line.replace(/[\s\d]/g, '').toUpperCase();
      if (!part) continue;
      if (!record) { record = { name: '输入序列', sequence: '' }; records.push(record); }
      record.sequence += part;
    }
  }
  if (!records.length) throw new Error('请输入至少一个 DNA 碱基。');
  if (records.length > 50) throw new Error('最多导入 50 条记录。');
  for (const [index, item] of records.entries()) {
    const prefix = `第 ${index + 1} 条记录`;
    if (!item.sequence) throw new Error(`${prefix}为空，请补充序列。`);
    if (/[^ATCG]/.test(item.sequence)) throw new Error(`${prefix}包含无效字符，请只输入 A、T、C、G。`);
    if (item.sequence.length > 10000) throw new Error(`${prefix}超过 10,000 bp 上限。`);
  }
  if (records.reduce((sum, item) => sum + item.sequence.length, 0) > 100000) throw new Error('全部记录合计最多 100,000 bp。');
  return records;
}

export function translate(sequence, frame = 0) {
  let protein = '';
  for (let i = frame; i + 2 < sequence.length; i += 3) protein += CODONS[sequence.slice(i, i + 3)];
  return protein;
}

export function scanOrfs(sequence) {
  const results = [];
  for (const strand of ['+', '-']) {
    const dna = strand === '+' ? sequence : reverseComplement(sequence);
    for (let frame = 0; frame < 3; frame++) {
      const endOfFrame = frame + Math.floor((dna.length - frame) / 3) * 3;
      let nextStop = -1;
      for (let cursor = endOfFrame - 3; cursor >= frame; cursor -= 3) {
        const codon = dna.slice(cursor, cursor + 3);
        if (STOPS.has(codon)) nextStop = cursor;
        if (codon !== 'ATG') continue;
        const end = nextStop < 0 ? endOfFrame : nextStop + 3;
        results.push({ id: `${strand}${frame}:${cursor}`, strand, frame, complete: nextStop >= 0,
          start: strand === '+' ? cursor : dna.length - end,
          end: strand === '+' ? end : dna.length - cursor,
          orientedStart: cursor, orientedEnd: end, length: end - cursor });
      }
    }
  }
  return results.sort((a, b) => Number(b.complete) - Number(a.complete) || b.length - a.length || a.start - b.start || a.id.localeCompare(b.id));
}

export function digest(sequence, names) {
  const sites = [];
  for (const enzyme of ENZYMES.filter(item => names.includes(item.name))) {
    let from = 0;
    while (from < sequence.length) {
      const start = sequence.indexOf(enzyme.site, from);
      if (start < 0) break;
      sites.push({ enzyme: enzyme.name, start, end: start + enzyme.site.length, cut: start + enzyme.cut });
      from = start + 1;
    }
  }
  sites.sort((a, b) => a.cut - b.cut || a.enzyme.localeCompare(b.enzyme));
  const cuts = [...new Set([0, ...sites.map(site => site.cut), sequence.length])].sort((a, b) => a - b);
  return { sites, fragments: cuts.slice(1).map((end, i) => ({ start: cuts[i], end, length: end - cuts[i] })) };
}

export function gcWindows(sequence, windowSize, step) {
  if (!Number.isInteger(windowSize) || windowSize < 1 || !Number.isInteger(step) || step < 1) throw new RangeError('窗口和步长必须是正整数。');
  if (!sequence.length) return [];
  const prefix = [0];
  for (const base of sequence) prefix.push(prefix.at(-1) + Number(base === 'G' || base === 'C'));
  const width = Math.min(sequence.length, windowSize);
  const starts = [];
  for (let start = 0; start + width <= sequence.length; start += step) starts.push(start);
  if (starts.at(-1) !== sequence.length - width) starts.push(sequence.length - width);
  return starts.map(start => ({ start, end: start + width, gc: (prefix[start + width] - prefix[start]) / width * 100 }));
}

export function reportFor(record, enzymes, windowSize, step) {
  const analysis = analyzeSequence(record.sequence);
  return { format: 'helix-atlas-report-v1', name: record.name, sequence: record.sequence,
    coordinates: '0-based half-open; ORF positions refer to input strand',
    geneticCode: 'NCBI table 1; ATG starts only', topology: 'linear',
    settings: { selectedEnzymes: [...enzymes], gcWindowSize: windowSize, gcStep: step },
    length: analysis.length, counts: analysis.counts, gc: analysis.gc,
    orfs: scanOrfs(record.sequence), digest: digest(record.sequence, enzymes),
    gcWindows: gcWindows(record.sequence, windowSize, step) };
}

export function toCsv(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
}
export function fasta(name, sequence) {
  return `>${name.replace(/[\r\n]/g, ' ')}\n${sequence.match(/.{1,70}/g)?.join('\n') || ''}\n`;
}
export function download(name, content, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
