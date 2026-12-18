import { EXAMPLES } from './sequence.js';
import { fasta, parseRecords } from './workbench.js';

const KEY = 'helix-atlas-dataset-v3';
const defaultDataset = () => ({ records: parseRecords(EXAMPLES[0].sequence), index: 0 });

// Resolve storage inside try: browser privacy settings may throw even on access.
export function loadDataset(getStorage = () => window.localStorage) {
  try {
    const storage = getStorage();
    const current = storage.getItem(KEY);
    const legacy = storage.getItem('helix-atlas-records-v2');
    if (current || legacy) {
      const data = JSON.parse(current || legacy);
      const saved = current ? data.records : data;
      if (!Array.isArray(saved) || !saved.length || !saved.every(item => item && typeof item.name === 'string' && typeof item.sequence === 'string')) return defaultDataset();
      const records = parseRecords(saved.map(item => fasta(item.name, item.sequence)).join(''));
      const index = current && Number.isInteger(data.index) && data.index >= 0 && data.index < records.length ? data.index : 0;
      return { records, index };
    }
    return { records: parseRecords(storage.getItem('helix-atlas-sequence-v1') || EXAMPLES[0].sequence), index: 0 };
  } catch { return defaultDataset(); }
}

export function saveDataset(records, index, getStorage = () => window.localStorage) {
  try { getStorage().setItem(KEY, JSON.stringify({ records, index })); return true; }
  catch { return false; }
}
