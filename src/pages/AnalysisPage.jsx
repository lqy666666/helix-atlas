import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ENZYMES, digest, download, fasta, gcWindows, reportFor, reverseComplement, scanOrfs, toCsv, translate } from '../lib/workbench.js';
import './analysis.css';

const PAGE_INFO = {
  orf: { index: '03 / ORF & TRANSLATION', title: 'ORF 与蛋白质翻译', description: '比较六个阅读框，筛选候选片段并查看蛋白质翻译。' },
  digest: { index: '04 / VIRTUAL DIGEST', title: '限制性酶切分析', description: '组合限制性内切酶，观察识别位点与理论片段。' },
  gc: { index: '05 / GC COMPOSITION', title: '局部 GC 分析', description: '调整滑动窗口，探索序列不同区域的组成变化。' },
};

export default function AnalysisPage({ record, mode = 'orf' }) {
  const info = PAGE_INFO[mode];
  const sequence = record.sequence;
  const [strand, setStrand] = useState('all');
  const [completeOnly, setCompleteOnly] = useState(false);
  const [minimum, setMinimum] = useState(0);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [frame, setFrame] = useState('+0');
  const [enzymes, setEnzymes] = useState(['EcoRI', 'BamHI', 'HindIII']);
  const [windowSize, setWindowSize] = useState(100);
  const [step, setStep] = useState(50);
  const orfs = useMemo(() => scanOrfs(sequence), [sequence]);
  const filtered = useMemo(() => orfs.filter(orf => (strand === 'all' || orf.strand === strand) && (!completeOnly || orf.complete) && orf.length >= minimum), [orfs, strand, completeOnly, minimum]);
  const active = filtered.find(orf => orf.id === selected) || filtered[0];
  const dna = frame[0] === '+' ? sequence : reverseComplement(sequence);
  const translated = translate(dna, Number(frame[1]));
  const candidateDna = active ? (active.strand === '+' ? sequence : reverseComplement(sequence)).slice(active.orientedStart, active.orientedEnd) : '';
  const protein = translate(candidateDna);
  const digestion = useMemo(() => digest(sequence, enzymes), [sequence, enzymes]);
  const windows = useMemo(() => gcWindows(sequence, windowSize, step), [sequence, windowSize, step]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 12));
  const safePage = Math.min(page, pageCount - 1);
  const points = windows.map(item => `${windows.length === 1 ? 500 : item.start / windows.at(-1).start * 1000},${200 - item.gc * 2}`).join(' ');
  function changeFilter(setter, value) { setter(value); setPage(0); setSelected(null); }
  function exportOrfs() {
    download('helix-orfs.csv', toCsv([['strand', 'frame', 'start_1based', 'end_inclusive', 'length_bp', 'complete'], ...filtered.map(item => [item.strand, item.frame + 1, item.start + 1, item.end, item.length, item.complete])]), 'text/csv;charset=utf-8');
  }
  return <div className="page analysis-page">
    <div className="analysis-intro"><div><p className="section-index">{info.index}</p><h1>{info.title}</h1><p className="intro-copy">{info.description}<br />{record.name} · {sequence.length.toLocaleString()} bp</p></div><details className="report-menu"><summary><Download size={16} />综合报告</summary><p>包含全部 ORF、当前选酶及 GC 参数下的分析结果。</p><button className="outline-button" onClick={() => download('helix-report.json', JSON.stringify(reportFor(record, enzymes, windowSize, step), null, 2), 'application/json')}>导出 JSON</button></details></div>
    {mode === 'orf' && <section className="analysis-card" id="orf-analysis"><div className="analysis-heading"><div><p className="section-index">SIX READING FRAMES</p><h2>六阅读框 ORF 扫描</h2><p>正反两条链独立扫描，以 ATG 起始、同框首个终止密码子结束。保留嵌套起始位点。</p></div><button className="outline-button" onClick={exportOrfs}><Download size={15} />导出筛选结果</button></div>
      <div className="analysis-filters"><label>链方向<select value={strand} onChange={e => changeFilter(setStrand, e.target.value)}><option value="all">全部链</option><option value="+">正向链 +</option><option value="-">反向链 −</option></select></label><label>最短长度（bp）<input type="number" min="0" max="10000" value={minimum} onChange={e => changeFilter(setMinimum, Math.max(0, Math.min(10000, Number(e.target.value))))} /></label><label className="check-label"><input type="checkbox" checked={completeOnly} onChange={e => changeFilter(setCompleteOnly, e.target.checked)} />仅完整 ORF</label><span aria-live="polite">{filtered.length} / {orfs.length} 个候选</span></div>
      <div className="six-frame-chart" aria-label="六阅读框位置图">{['+', '-'].flatMap(direction => [0, 1, 2].map(offset => <div className="six-frame-row" key={direction + offset}><span>{direction}{offset + 1}</span><div>{filtered.slice(safePage * 12, safePage * 12 + 12).filter(item => item.strand === direction && item.frame === offset).map(item => <button key={item.id} aria-label={`查看 ORF ${item.strand}${item.frame + 1}，位置 ${item.start + 1} 至 ${item.end}`} className={active?.id === item.id ? 'chosen' : ''} style={{ left: `${item.start / sequence.length * 100}%`, width: `${Math.max(item.length / sequence.length * 100, .6)}%` }} onClick={() => setSelected(item.id)} />)}</div></div>))}</div><p className="analysis-help">图中展示当前页的候选。坐标统一对应输入链，界面使用 1 起始的闭区间；负链翻译方向从高坐标到低坐标。未闭合候选截到最后一个完整密码子。</p>
      <div className="analysis-table-wrap"><table><caption>ORF 候选列表</caption><thead><tr><th>选择候选</th><th>链 / 框</th><th>位置（bp）</th><th>长度</th><th>状态</th></tr></thead><tbody>{filtered.slice(safePage * 12, safePage * 12 + 12).map(item => <tr key={item.id} className={active?.id === item.id ? 'active-row' : ''}><td><button onClick={() => setSelected(item.id)} aria-pressed={active?.id === item.id}>查看翻译</button></td><td>{item.strand}{item.frame + 1}</td><td>{item.start + 1}–{item.end}</td><td>{item.length} bp</td><td>{item.complete ? '完整' : '未闭合'}</td></tr>)}</tbody></table></div>
      {!filtered.length && <p role="status" className="analysis-empty">当前条件下没有 ORF，可调整链方向或最短长度。</p>}
      <div className="analysis-pagination"><button disabled={!safePage} onClick={() => { setPage(safePage - 1); setSelected(filtered[(safePage - 1) * 12]?.id); }}>上一页</button><span>{safePage + 1} / {pageCount}</span><button disabled={safePage + 1 >= pageCount} onClick={() => { setPage(safePage + 1); setSelected(filtered[(safePage + 1) * 12]?.id); }}>下一页</button></div>
      {active && <div className="protein-panel"><div><h3>候选翻译 · {active.strand}{active.frame + 1} / {active.start + 1}–{active.end} bp</h3><span>{protein.replaceAll('*', '').length} aa · {active.complete ? '含末端终止符 *' : '无同框终止密码子'}</span></div><pre aria-label="ORF 蛋白质序列">{protein}</pre><button className="outline-button" onClick={() => download('helix-orf-protein.fasta', fasta(`ORF_${active.strand}${active.frame + 1}_${active.start + 1}_${active.end}`, protein))}>导出候选蛋白 FASTA</button></div>}
      <div className="frame-translation"><label>整框翻译<select aria-label="整框翻译方向" value={frame} onChange={e => setFrame(e.target.value)}>{['+', '-'].flatMap(direction => [0, 1, 2].map(offset => <option value={direction + offset} key={direction + offset}>{direction}{offset + 1} 阅读框</option>))}</select></label><pre aria-label="整框蛋白质序列">{translated || '该框不足一个密码子'}</pre><button className="outline-button" disabled={!translated} onClick={() => download('helix-frame-protein.fasta', fasta(`frame_${frame[0]}${Number(frame[1]) + 1}`, translated))}>导出整框翻译</button></div>
      <p className="analysis-help">采用标准遗传密码表（NCBI Table 1）；* 表示终止密码子，不计入 aa 数。整框翻译不要求 ATG 起始，忽略末尾 1–2 个碱基。ORF 是候选片段，不等同于已鉴定基因。</p>
    </section>}
    {mode === 'digest' && <section className="analysis-card" id="digest-analysis"><div className="analysis-heading"><div><p className="section-index">VIRTUAL DIGEST</p><h2>限制性内切酶图谱</h2><p>选择酶组合，查看识别位点、切割位置和线性 DNA 片段。</p></div><button className="outline-button" onClick={() => download('helix-digest.csv', toCsv([['enzyme', 'recognition_start_1based', 'recognition_end', 'top_strand_cut_after_bp'], ...digestion.sites.map(site => [site.enzyme, site.start + 1, site.end, site.cut])]), 'text/csv;charset=utf-8')}>导出切点 CSV</button></div>
      <div className="enzyme-options">{ENZYMES.map(enzyme => <label key={enzyme.name}><input type="checkbox" checked={enzymes.includes(enzyme.name)} onChange={e => setEnzymes(e.target.checked ? [...enzymes, enzyme.name] : enzymes.filter(name => name !== enzyme.name))} /><strong>{enzyme.name}</strong><code>{enzyme.site.slice(0, enzyme.cut)}^{enzyme.site.slice(enzyme.cut)}</code></label>)}</div>
      <div className="digest-summary"><strong>{digestion.sites.length}<span>识别位点</span></strong><strong>{digestion.fragments.length}<span>理论片段</span></strong><strong>{digestion.fragments.reduce((sum, item) => sum + item.length, 0)}<span>片段总长 / bp</span></strong></div>
      <svg className="digest-fragment-map" viewBox="0 0 1000 42" preserveAspectRatio="none" role="img" aria-label="理论酶切片段长度，按碱基位置成比例显示">{digestion.fragments.map((item, i) => <g key={item.start}><title>{`片段 ${i + 1}：${item.start + 1}–${item.end}，${item.length} bp`}</title><rect x={item.start / sequence.length * 1000} y="0" width={item.length / sequence.length * 1000} height="42" fill={i % 2 ? '#37747e' : '#0d8f82'} />{item.length / sequence.length >= .07 && <text x={(item.start + item.length / 2) / sequence.length * 1000} y="26" textAnchor="middle" fill="white" fontSize="14">{item.length} bp</text>}</g>)}</svg>
      <div className="fragment-list">{digestion.fragments.map((item, i) => <span key={item.start}>片段 {i + 1} · {item.start + 1}–{item.end} · <b>{item.length} bp</b></span>)}</div>
      <details><summary>识别位点明细（{digestion.sites.length}）</summary><div className="analysis-table-wrap"><table><thead><tr><th>酶</th><th>识别区间</th><th>输入链切点</th></tr></thead><tbody>{digestion.sites.map(site => <tr key={`${site.enzyme}-${site.start}`}><td>{site.enzyme}</td><td>{site.start + 1}–{site.end}</td><td>第 {site.cut} 个碱基之后</td></tr>)}</tbody></table>{!digestion.sites.length && <p>未找到所选酶的识别位点。</p>}</div></details>
      <p className="analysis-help">^ 标记输入链切点。片段按输入链切点间距计算，相同切点去重；仅模拟线性 DNA 的完全酶切。所列酶识别序列均为回文序列，不另计反向命中。未模拟甲基化、反应条件、黏性末端长度或环状 DNA。</p>
    </section>}
    {mode === 'gc' && <section className="analysis-card" id="gc-analysis"><div className="analysis-heading"><div><p className="section-index">LOCAL COMPOSITION</p><h2>滑动窗口 GC 分布</h2><p>对比局部组成差异，定位 GC 富集或缺失的区域。</p></div><button className="outline-button" onClick={() => download('helix-gc-windows.csv', toCsv([['start_1based', 'end_inclusive', 'GC_percent'], ...windows.map(item => [item.start + 1, item.end, item.gc.toFixed(4)])]), 'text/csv;charset=utf-8')}>导出窗口 CSV</button></div>
      <div className="analysis-filters"><label>窗口长度<select value={windowSize} onChange={e => setWindowSize(Number(e.target.value))}>{[30, 100, 300, 1000].map(size => <option key={size} value={size}>{size} bp</option>)}</select></label><label>步长<select value={step} onChange={e => setStep(Number(e.target.value))}>{[10, 50, 100].map(size => <option key={size} value={size}>{size} bp</option>)}</select></label><span>{windows.length} 个窗口 · 实际窗口 {Math.min(sequence.length, windowSize)} bp</span></div>
      <div className="gc-plot"><span>GC % · 100</span><svg viewBox="-5 -5 1010 210" role="img" aria-label="局部 GC 含量折线图，纵轴 0 至 100 百分比，横轴窗口位置" preserveAspectRatio="none"><path d="M0 0H1000 M0 100H1000 M0 200H1000" stroke="#dbe8e4" fill="none" />{windows.length > 1 ? <polyline points={points} fill="none" stroke="#0d8f82" strokeWidth="3" vectorEffect="non-scaling-stroke" /> : <circle cx="500" cy={200 - windows[0].gc * 2} r="5" fill="#0d8f82" />}</svg><div><span>0% · 起点 1</span><span>末窗口起点 {windows.at(-1).start + 1} bp</span></div></div>
      <details><summary>窗口数值表（{windows.length}）</summary><div className="analysis-table-wrap"><table><thead><tr><th>窗口起点</th><th>终点</th><th>GC 含量</th></tr></thead><tbody>{windows.map(item => <tr key={item.start}><td>{item.start + 1}</td><td>{item.end}</td><td>{item.gc.toFixed(2)}%</td></tr>)}</tbody></table></div></details><p className="analysis-help">短于窗口长度时使用整条序列。额外保留贴齐末端的窗口；横轴按窗口起点的碱基位置绘制。GC 含量不能单独用于判断基因功能。</p>
    </section>}
  </div>;
}
