import test from 'node:test';
import assert from 'node:assert/strict';
import { CODONS, ENZYMES, digest, fasta, gcWindows, parseRecords, reportFor, reverseComplement, scanOrfs, toCsv, translate } from '../src/lib/workbench.js';
import { findOrfs } from '../src/lib/sequence.js';
import { loadDataset, saveDataset } from '../src/lib/dataset.js';

test('standard genetic code: all 64 codons and known complete peptide', () => {
  const expected = {
    F: ['TTT', 'TTC'], L: ['TTA', 'TTG', 'CTT', 'CTC', 'CTA', 'CTG'], I: ['ATT', 'ATC', 'ATA'], M: ['ATG'],
    V: ['GTT', 'GTC', 'GTA', 'GTG'], S: ['TCT', 'TCC', 'TCA', 'TCG', 'AGT', 'AGC'],
    P: ['CCT', 'CCC', 'CCA', 'CCG'], T: ['ACT', 'ACC', 'ACA', 'ACG'], A: ['GCT', 'GCC', 'GCA', 'GCG'],
    Y: ['TAT', 'TAC'], '*': ['TAA', 'TAG', 'TGA'], H: ['CAT', 'CAC'], Q: ['CAA', 'CAG'],
    N: ['AAT', 'AAC'], K: ['AAA', 'AAG'], D: ['GAT', 'GAC'], E: ['GAA', 'GAG'], C: ['TGT', 'TGC'],
    W: ['TGG'], R: ['CGT', 'CGC', 'CGA', 'CGG', 'AGA', 'AGG'], G: ['GGT', 'GGC', 'GGA', 'GGG'],
  };
  assert.equal(Object.keys(CODONS).length, 64);
  for (const [amino, codons] of Object.entries(expected)) for (const codon of codons) assert.equal(translate(codon), amino, codon);
  assert.equal(translate('ATGAAACCCGGGTTTTAG'), 'MKPGF*');
  assert.equal(translate('CATGAAATAACC', 1), 'MK*');
});
test('multi-record FASTA does not create artificial cross-record ORFs', () => {
  const records = parseRecords('>first\natg\n>second\ntaa');
  assert.equal(records.length, 2);
  assert.equal(scanOrfs(records[0].sequence)[0].complete, false);
  assert.equal(scanOrfs(records[1].sequence).length, 0);
  assert.deepEqual(parseRecords(records.map(item => fasta(item.name, item.sequence)).join('')), records);
  assert.equal(parseRecords('1 atg 4 aaa')[0].sequence, 'ATGAAA');
});
test('input rejection includes empty records, ambiguous bases and bounds', () => {
  for (const input of ['', '>empty\n>full\nATG', 'ATGN', '>a\nATG\n>b', 'A'.repeat(10001), '>a\n' + 'A'.repeat(600001)]) assert.throws(() => parseRecords(input));
  assert.throws(() => parseRecords(Array.from({ length: 51 }, (_, i) => `>${i}\nA`).join('\n')));
  assert.throws(() => parseRecords(Array.from({ length: 11 }, (_, i) => `>${i}\n${'A'.repeat(10000)}`).join('\n')));
});
test('six-frame ORF scan maps reverse coordinates and preserves nested starts', () => {
  const positive = scanOrfs('ATGATGAAATAA').filter(item => item.strand === '+');
  assert.deepEqual(positive.map(item => [item.start, item.end, item.complete]), [[0, 12, true], [3, 12, true]]);
  const negative = scanOrfs('CCCTTATTTCATGGG').find(item => item.strand === '-');
  assert.deepEqual([negative.start, negative.end, negative.frame, negative.complete], [3, 12, 0, true]);
  assert.equal(translate(reverseComplement('CCCTTATTTCATGGG').slice(negative.orientedStart, negative.orientedEnd)), 'MK*');
  for (let frame = 0; frame < 3; frame++) {
    const dna = 'C'.repeat(frame) + 'ATGAAATAA';
    assert.ok(scanOrfs(dna).some(item => item.strand === '+' && item.frame === frame && item.complete));
    assert.ok(scanOrfs(reverseComplement(dna)).some(item => item.strand === '-' && item.frame === frame && item.complete));
  }
});
test('partial ORFs exclude incomplete trailing codons; legacy chart agrees', () => {
  assert.deepEqual(scanOrfs('ATGAAACC').filter(item => item.strand === '+').map(item => [item.start, item.end, item.complete]), [[0, 6, false]]);
  assert.equal(findOrfs('ATGAAACC')[0].end, 6);
  assert.deepEqual(scanOrfs('A'), []);
});
test('enzyme cut positions and linear fragment lengths match hand calculations', () => {
  const result = digest('AGAATTCTGGATCC', ['EcoRI', 'BamHI']);
  assert.deepEqual(result.sites.map(item => [item.enzyme, item.cut]), [['EcoRI', 2], ['BamHI', 9]]);
  assert.deepEqual(result.fragments.map(item => item.length), [2, 7, 5]);
  assert.deepEqual(digest('AAAA', []).fragments, [{ start: 0, end: 4, length: 4 }]);
  for (const enzyme of ENZYMES) assert.equal(digest(enzyme.site, [enzyme.name]).sites[0].cut, enzyme.cut);
  const overlapping = digest('GGCCGGCC', ['HaeIII']);
  assert.deepEqual(overlapping.fragments.map(item => item.length), [2, 4, 2]);
});
test('GC windows cover final endpoint once and handle short input', () => {
  assert.deepEqual(gcWindows('AAAAGGGG', 4, 3), [{ start: 0, end: 4, gc: 0 }, { start: 3, end: 7, gc: 75 }, { start: 4, end: 8, gc: 100 }]);
  assert.deepEqual(gcWindows('ATGC', 100, 50), [{ start: 0, end: 4, gc: 50 }]);
  assert.equal(gcWindows('GGGGGGGG', 4, 4).length, 2);
  for (const [window, step] of [[0, 1], [1, 0], [1.5, 2], [10, -1], [NaN, 10]]) assert.throws(() => gcWindows('ATGC', window, step), RangeError);
  assert.deepEqual(gcWindows('', 10, 1), []);
});

test('dataset storage restores selected record and migrates previous versions', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  const records = parseRecords('>first\nATG\n>second\nCCCC');
  assert.ok(saveDataset(records, 1, () => storage));
  assert.deepEqual(loadDataset(() => storage), { records, index: 1 });
  values.clear();
  values.set('helix-atlas-records-v2', JSON.stringify(records));
  assert.deepEqual(loadDataset(() => storage), { records, index: 0 });
  values.clear();
  values.set('helix-atlas-sequence-v1', 'ATGAAATAA');
  assert.equal(loadDataset(() => storage).records[0].sequence, 'ATGAAATAA');
});

test('corrupt or blocked storage falls back safely without preventing analysis', () => {
  const records = parseRecords('ATGC');
  const blocked = () => { throw new Error('access denied'); };
  assert.equal(saveDataset(records, 0, blocked), false);
  assert.ok(loadDataset(blocked).records.length);
  const read = value => () => ({ getItem: key => key === 'helix-atlas-dataset-v3' ? value : null });
  for (const value of ['{broken', 'null', '{"records":[null]}', '{"records":[]}']) assert.ok(loadDataset(read(value)).records[0].sequence);
  const badIndex = JSON.stringify({ records, index: 100 });
  assert.deepEqual(loadDataset(read(badIndex)), { records, index: 0 });
});
test('10kb dense ORFs remain bounded and all coordinates valid', () => {
  const sequence = 'ATG'.repeat(3333) + 'A';
  const results = scanOrfs(sequence);
  assert.equal(results.filter(item => item.strand === '+').length, 3333);
  for (const item of results) assert.ok(item.start >= 0 && item.end <= sequence.length && item.length % 3 === 0);
});
test('exports include scientific assumptions and escaped CSV fields', () => {
  const report = reportFor({ name: 'demo', sequence: 'ATGAAATAA' }, ['EcoRI'], 30, 10);
  assert.equal(report.geneticCode, 'NCBI table 1; ATG starts only');
  assert.equal(report.topology, 'linear');
  assert.deepEqual(report.settings, { selectedEnzymes: ['EcoRI'], gcWindowSize: 30, gcStep: 10 });
  assert.equal(report.orfs[0].end, 9);
  assert.equal(toCsv([['a"b', 'line\nbreak']]), '\uFEFF"a""b","line\nbreak"');
});

test('optimized six-frame scan agrees with independent naive search on 200 sequences', () => {
  let seed = 2187;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
  for (let sample = 0; sample < 200; sample++) {
    const sequence = Array.from({ length: 20 + random() % 250 }, () => 'ATCG'[(random() >>> 16) % 4]).join('');
    const expected = [];
    for (const strand of ['+', '-']) {
      const dna = strand === '+' ? sequence : reverseComplement(sequence);
      for (let start = 0; start + 3 <= dna.length; start++) {
        if (dna.slice(start, start + 3) !== 'ATG') continue;
        let end = start + Math.floor((dna.length - start) / 3) * 3;
        let complete = false;
        for (let stop = start + 3; stop + 3 <= dna.length; stop += 3) {
          if (['TAA', 'TAG', 'TGA'].includes(dna.slice(stop, stop + 3))) { end = stop + 3; complete = true; break; }
        }
        expected.push(`${strand}:${start}:${end}:${complete}`);
      }
    }
    const actual = scanOrfs(sequence).map(item => `${item.strand}:${item.orientedStart}:${item.orientedEnd}:${item.complete}`);
    assert.deepEqual(actual.sort(), expected.sort());
    const legacy = findOrfs(sequence).map(item => `+:${item.start}:${item.end}:${item.complete}`);
    assert.deepEqual(legacy.sort(), expected.filter(item => item.startsWith('+')).sort());
  }
});
