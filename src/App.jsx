import { useEffect, useMemo, useState } from 'react';
import Shell from './components/Shell.jsx';
import GuidePage from './pages/GuidePage.jsx';
import LabPage from './pages/LabPage.jsx';
import MapPage from './pages/MapPage.jsx';
import HomePage from './pages/HomePage.jsx';
import AnalysisPage from './pages/AnalysisPage.jsx';
import { download, fasta, parseRecords } from './lib/workbench.js';
import { EXAMPLES, analyzeSequence } from './lib/sequence.js';
import { loadDataset, saveDataset } from './lib/dataset.js';

const initialSequence = EXAMPLES[0].sequence;

// GitHub Pages 子路径部署：BASE 形如 "/helix-atlas"，本地开发为 ""
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
const ROUTES = ['/lab', '/map', '/guide', '/orf', '/digest', '/gc'];

function currentRoute() {
  const hashRoute = window.location.hash.slice(1);
  if (hashRoute === '/analysis') return '/orf';
  if (ROUTES.includes(hashRoute)) return hashRoute;
  const path = BASE && window.location.pathname.startsWith(BASE)
    ? window.location.pathname.slice(BASE.length) || '/'
    : window.location.pathname;
  return path === '/analysis' ? '/orf' : ROUTES.includes(path) ? path : '/';
}

export default function App() {
  // Every document visit starts at the video entrance, including deep links.
  const [route, setRoute] = useState('/');
  const [dataset, setDataset] = useState(loadDataset);
  const { records, index: recordIndex } = dataset;
  const [raw, setRaw] = useState(() => records.map(item => fasta(item.name, item.sequence)).join(''));
  const record = records[recordIndex] || records[0];
  const committed = record.sequence;
  const [error, setError] = useState('');
  const [storageWarning, setStorageWarning] = useState('');
  const [copied, setCopied] = useState(false);
  const analysis = useMemo(() => analyzeSequence(committed), [committed]);

  useEffect(() => {
    const showEntrance = () => {
      window.history.replaceState({}, '', `${BASE}/`);
      setRoute('/');
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    showEntrance();
    // Returning from another site may restore this document from the back/forward cache.
    const onPageShow = event => { if (event.persisted) showEntrance(); };
    const onPop = () => setRoute(currentRoute());
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => { window.removeEventListener('pageshow', onPageShow); window.removeEventListener('popstate', onPop); window.removeEventListener('hashchange', onPop); };
  }, []);

  function navigate(path) {
    if (path === '/analysis') path = '/orf';
    const url = `${BASE}/#${path}`;
    if (`${window.location.pathname}${window.location.hash}` !== url) window.history.pushState({}, '', url);
    setRoute(path);
    setCopied(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function commit(value) {
    try {
      const next = parseRecords(value);
      setDataset({ records: next, index: 0 }); setError(''); setCopied(false);
      persist(next, 0);
    } catch (err) { setError(err.message); }
  }

  function persist(next, index) {
    setStorageWarning(saveDataset(next, index) ? '' : '浏览器存储不可用，本次分析仍可使用，刷新后可能无法恢复。');
  }

  function selectRecord(index) {
    setDataset({ records, index }); setCopied(false); persist(records, index);
  }

  async function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 600000) { setError('文件最多 600 KB，请缩小后再导入。'); return; }
    try { const text = await file.text(); setRaw(text); commit(text); }
    catch { setError('无法读取文件，请检查文件后重试。'); }
  }

  function example(index) {
    const sequence = EXAMPLES[index]?.sequence || initialSequence;
    setRaw(sequence);
    commit(sequence);
  }

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  if (route === '/') return <HomePage onNavigate={navigate} />;
  return <Shell route={route} onNavigate={navigate}>
    {route !== '/guide' && <div className="page" style={{ paddingBottom: 0 }}><div className="dataset-bar"><label>当前记录<select aria-label="当前 FASTA 记录" value={recordIndex} onChange={event => selectRecord(Number(event.target.value))}>{records.map((item, index) => <option key={index} value={index}>{index + 1}. {item.name} · {item.sequence.length} bp</option>)}</select></label>{route === '/lab' && <><label className="file-import">导入 FASTA<input aria-label="导入 FASTA 文件" type="file" accept=".fa,.fasta,.fna,.txt" onChange={importFile} /></label><button className="text-button" onClick={() => download('helix-sequences.fasta', records.map(item => fasta(item.name, item.sequence)).join(''))}>导出全部 DNA</button></>}{route !== '/lab' && <button className="text-button" onClick={() => navigate('/lab')}>管理序列 →</button>}<span className="dataset-note">{records.length} 条记录 · 独立分析，最多 50 条 / 合计 100,000 bp</span>{error && route !== '/lab' && <p role="alert" className="dataset-error">{error}</p>}{storageWarning && <p role="status" className="dataset-warning">{storageWarning}</p>}</div></div>}
    {['/orf', '/digest', '/gc'].includes(route) ? <AnalysisPage key={`${recordIndex}:${committed}`} record={record} mode={route.slice(1)} /> : null}
    {route === '/map' ? <MapPage key={committed} analysis={analysis} onNavigate={navigate} copied={copied} onCopy={copy} /> : null}
    {route === '/guide' ? <GuidePage onExample={example} onNavigate={navigate} /> : null}
    {route === '/lab' ? <><LabPage raw={raw} setRaw={setRaw} analysis={analysis} error={error} onAnalyze={() => commit(raw)} onExample={example} onNavigate={navigate} copied={copied} onCopy={copy} /><div className="page" style={{ paddingTop: 0 }}><div className="lab-workbench-link"><div><h2>按任务选择分析工具</h2><p>在侧栏分别进入 ORF 与翻译、模拟酶切或 GC 分析。</p></div><button className="primary-button" onClick={() => navigate('/analysis')}>进入 ORF 与翻译 →</button></div></div></> : null}
  </Shell>;
}
