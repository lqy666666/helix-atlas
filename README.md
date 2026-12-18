# Helix Atlas

面向生物计算课程的 DNA 序列可视化与分析工作台。原有双链配对教学界面扩展为可交互的多记录分析流程。

在线演示：https://lqy666666.github.io/helix-atlas/

## 运行与验证

需要 Node.js 20 或更新版本。

```bash
npm ci
npm run dev
npm test
npm run build
```

Vite 终端会显示本地访问地址。生产预览使用 `npm run preview`。仓库包含确定性算法测试，不依赖在线 API。

## 功能

| 页面 | 功能 |
| --- | --- |
| 序列管理 `/#/lab` | DNA / 多记录 FASTA 编辑、文件导入、记录切换、碱基组成、GC 含量、DNA FASTA 导出 |
| 双链图谱 `/#/map` | 双螺旋 / 展开配对示意、碱基选择、按位置跳转、互补与反向互补链、RNA、三个正向阅读框 |
| ORF 与翻译 `/#/orf` | 六阅读框 ORF 筛选与定位、候选及整框蛋白质翻译、CSV / 蛋白质 FASTA 导出 |
| 模拟酶切 `/#/digest` | 酶组合、识别区间、切点、理论片段与切点 CSV |
| GC 分析 `/#/gc` | 滑动窗口 GC 图表、窗口数值与 CSV 导出 |
| 学习指南 `/#/guide` | 碱基配对、链方向和基础分析概念 |

每次首次打开或刷新网站，都先显示 DNA 视频首页，点击“进入序列实验室”后再使用功能。直接打开内页链接也会先回到首页；从其他网站返回且浏览器恢复缓存页面时同样回到首页。数据记录仍保留。首页有播放 / 暂停控制，并尊重系统的减少动态效果设置。

### 多记录 FASTA

从顶部导入 `.fa`、`.fasta`、`.fna`、`.txt`，或在实验室粘贴文本并点击“分析序列”。每个 `>` 标题后的序列独立保存，通过顶部选择器切换。不同记录不会拼接，因而不会产生跨记录的人工 ORF。

仅接受 A/T/C/G，忽略空格、换行和数字行号。空记录、N 等模糊碱基及其他字符会被明确拒绝。每条最多 10,000 bp，最多 50 条，总计最多 100,000 bp，输入文本 / 文件限制约 600 KB。无效输入不会替换已有分析结果。记录和当前选择保存在浏览器本地存储，刷新后恢复，并兼容旧版存储；存储不可用时仍可继续分析，但会提示无法持久保存。数据不上传至第三方分析服务。

示例文件：[examples/multi-record-demo.fasta](examples/multi-record-demo.fasta)。第一条包含正向 ORF 和三种酶位点，第二条包含反向链 ORF，第三条演示局部 GC 变化。

### ORF 与翻译

- 正链与反向互补链各扫描三个阅读框；只使用 ATG 起始，终止于同框首个 TAA/TAG/TGA，保留嵌套 ATG。
- 可按链方向、最小 bp 长度、完整状态筛选；位置图与分页候选列表联动，选中后显示蛋白质序列。
- 未遇到终止密码子的候选标记“未闭合”，只保留完整密码子，不纳入末尾 1–2 个残缺碱基。
- 界面坐标使用输入链上的 **1 起始闭区间**。负链候选按高坐标到低坐标翻译。框架编号来自对应链的 5′ 端，正负链分别编号。
- 使用 NCBI 标准遗传密码表 Table 1；`*` 表示终止密码子，不计入 aa 长度。整框翻译不要求起始密码子，保留内部终止符并继续展示下游密码子。
- 工作台 JSON 使用 **0 起始左闭右开区间**，包含坐标与遗传密码表说明。CSV 位置与界面一致。

例如 `ATGAAATAA` 翻译为 `MK*`；`CCCTTATTTCATGGG` 的反向链完整 ORF 位于输入链 4–12 bp，翻译同样为 `MK*`。ORF 搜索使用每个阅读框从后向前记录最近终止位点的方式，避免对每个起点重复扫描后续序列。候选排序为完整优先、长度降序、位置升序。

### 模拟限制性酶切

提供 EcoRI (`G^AATTC`)、BamHI (`G^GATCC`)、HindIII (`A^AGCTT`)、EcoRV (`GAT^ATC`)、HaeIII (`GG^CC`)。可选择酶组合，查看识别区间、输入链切点、按长度比例展示的片段和切点 CSV。

模型为线性 DNA 的完全酶切，按输入链切点间距计算片段长度；相同切点去重，片段长度总和等于原序列长度。所列酶的识别序列均为回文序列，不重复计数反向命中。未模拟环状 DNA、甲基化、部分酶切、反应条件或黏性末端长度，不能用作真实实验的完整方案。

### 局部 GC 与导出

窗口可选 30/100/300/1000 bp，步长可选 10/50/100 bp。使用 GC 前缀和计算各窗口，末端额外添加贴齐终点的窗口并去重；短序列使用整条序列。折线横轴按窗口起点位置绘制，数值表和 CSV 可核对准确数值。

完整 JSON 报告包含当前记录、碱基统计、所有 ORF、当前选酶的切点 / 片段，以及当前 GC 参数下的窗口结果；ORF CSV 导出当前筛选结果。蛋白质 FASTA 可导出当前候选或整框翻译。

## 界面与实现

沿用深色侧栏、青绿色分析标记和按碱基区分的四种颜色。新增工作台以“筛选 → 定位 → 翻译 → 导出”组织信息，图表配有列表或数值表。手机端表格在卡片内滚动，长蛋白质序列换行显示。

技术栈为 React 19、Vite 6、Lucide React。核心计算位于 `src/lib/workbench.js`，原有基础统计与正向图谱计算位于 `src/lib/sequence.js`。未增加第三方分析依赖。界面设计约定见 [docs/design-language.md](docs/design-language.md)。

侧栏按“数据准备 / 可视化探索 / 专业分析 / 教学帮助”分组。各专业分析页面独立呈现自己的图表和操作，切换时共享当前序列并保留已设分析参数。导入和 DNA 导出集中在序列管理页；分析页提供记录切换与管理入口。综合 JSON 报告收纳在页头的折叠菜单中。旧 `/#/analysis` 导航兼容到 ORF 与翻译页面。每次重新打开或刷新仍先显示视频首页。

## 部署

推送到 `main` 后，GitHub Actions 安装依赖、构建、运行算法测试，通过后部署 GitHub Pages。Pages 设置需选择 GitHub Actions 为来源。工作流自动配置 `/helix-atlas/` 资源前缀。

本地复现子路径构建（PowerShell）：

```powershell
$env:VITE_BASE='/helix-atlas/'
npm run build
npm run preview
```

新导航使用哈希路由，刷新 `https://lqy666666.github.io/helix-atlas/#/analysis` 不会向服务器请求不存在的子目录。仍兼容旧的 `/lab`、`/map`、`/guide` 路径，并保留 404 回退；旧路径在 Pages 可能返回 HTTP 404，建议使用新哈希链接。

## 测试范围与边界

`npm test` 运行本仓库 `tests/workbench.test.js` 的 12 组测试，覆盖标准密码表全部 64 项、FASTA 隔离与输入上限、六个阅读框、负链坐标、嵌套 / 未闭合 ORF、已知酶切结果、GC 末端窗口和非法参数、数据迁移与损坏存储回退、导出格式及 10 kb 输入。另用 200 条确定性随机序列，将优化扫描与独立朴素算法对照。

这些测试验证算法，不替代浏览器交互验收。双链图是教学示意，不是原子级模型；RNA 轨道将输入视为编码链，仅进行 T→U 替换。系统不进行基因功能鉴定、内含子剪接、同源性搜索、临床判断或真实实验预测。

## 科学规则参考

- NCBI, The Genetic Codes, Standard Code (transl_table=1): https://www.ncbi.nlm.nih.gov/Taxonomy/Utils/wprintgc.cgi#SG1
- New England Biolabs, Restriction Enzyme Cleavage: https://www.neb.com/en-us/tools-and-resources/selection-charts/alphabetized-list-of-recognition-specificities

## 许可证

MIT，见 [LICENSE](LICENSE)。
