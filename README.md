# Chunking Methods — Pseudocode Reference

把文本切成小块（chunk）是 RAG（Retrieval-Augmented Generation）里最关键也最容易被低估的一步。切得好，检索准确率能差 30% 以上。

这个仓库是 5 种经典 chunking 策略的伪代码实现，每种一个独立 JS 文件，不依赖任何外部库。**重点看算法骨架，不是生产代码。**

---

## 方法一览

| # | 文件 | 核心思路 | 适用场景 |
|---|------|----------|----------|
| 01 | `01-fixed-size-chunk.js` | 滑动窗口，定长 + overlap | 日志、无结构文本、快速原型 |
| 02 | `02-recursive-split.js` | 分隔符优先级递减递归切 | 通用长文档、Markdown |
| 03 | `03-structured-markdown-chunk.js` | 先解析标题树再按 section 切 | 技术文档、API 文档、知识库 |
| 04 | `04-semantic-chunk.js` | embedding 相似度断崖处切分 | 对话记录、文章、主题会自然切换的文本 |
| 05 | `05-parent-child-chunk.js` | 小块检索 + 大块还原上下文 | 生产 RAG 系统（最高召回质量） |

---

## 方法详解

### 01 — Fixed-Size + Overlap

```
["the cat sat", "sat on the", "the mat"]
```

- **怎么做**：tokenize → 定长窗口滑动，步长 = size - overlap
- **优点**：实现最简单、零依赖
- **缺点**：无视语义边界，可能在句子中间切断
- **什么时候用**：打样 / 写 demo / 文本本身没有结构

### 02 — Recursive Character Split

```
优先按 ## 标题切 → 切不动用 \n\n → 还切不动用 。→ … → 最后兜底字符级硬切
```

- **怎么做**：维护一个分隔符优先级表，递归下降，当前层级切不动就降到下一级
- **优点**：多数情况下能尊重自然边界
- **缺点**：分隔符优先级是写死的，对不同语种/格式需要调整
- **什么时候用**：通用场景的默认选择，LangChain 也是这个思路

### 03 — Structured / Markdown

```
先解析文档结构 → 每个 section 变成独立 chunk → metadata 带上面包屑路径
```

- **怎么做**：parseMarkdownByHeadings → 按标题层级建树 → 每个节点作为一个 chunk
- **优点**：chunk 自带标题路径（如 `RAG > Chunking > 父子 Chunk`），检索时可以做 metadata 过滤
- **缺点**：只适用有标题层级的 Markdown
- **什么时候用**：技术文档网站、API 文档、任何 `# ## ###` 结构的文本

### 04 — Semantic Chunking

```
句子 → embedding → 相邻 cosine 相似度 → 低于阈值的位​​置 = 切分点
```

- **怎么做**：split into sentences → embed each → 扫描相邻 cosine → 断崖处切开
- **优点**：切出来的每个 chunk 在语义上是"完整的一段话"
- **缺点**：需要调 embedding API（贵 + 慢），阈值需要根据数据调参
- **什么时候用**：对话记录、采访稿、任何"话题会自然漂移"的长文本

### 05 — Parent-Child（父子 Chunk）

```
小块（child）→ 向量搜索精准命中 → 回查大块（parent）→ 把完整上下文喂给 LLM
```

- **怎么做**：先按 section 切大块（parent）→ 每个 parent 内部再切小块（child）→ 索引 child → 检索时返回 parent
- **优点**：兼顾检索精度和上下文完整性，是目前生产环境最主流的做法
- **缺点**：架构多一层，需要 vector store + doc store 两套存储
- **什么时候用**：对召回质量有要求的正式 RAG 系统

---

## 决策路径

```
你的文本是什么类型？
 │
 ├─ 无结构（日志、纯文本）
 │   └─ 01-fixed-size 或 02-recursive
 │
 ├─ 有 Markdown 标题层级
 │   └─ 03-structured（优先保留结构）
 │
 ├─ 长文章/对话，话题会切换
 │   └─ 04-semantic（但注意成本和阈值调参）
 │
 └─ 生产 RAG 系统，追求召回质量
     └─ 05-parent-child（当前最佳实践）
```

## 运行示例

随便挑一个文件直接跑：

```bash
node 01-fixed-size-chunk.js
node 02-recursive-split.js
node 03-structured-markdown-chunk.js
node 04-semantic-chunk.js
node 05-parent-child-chunk.js
```

零依赖，不用 `npm install`。

## 参考

- [Building RAG-based LLM Applications for Production (Anyscale)](https://www.anyscale.com/blog/a-comprehensive-guide-for-building-rag-based-llm-applications-part-1)
- [Chunking Strategies for RAG (Pinecone)](https://www.pinecone.io/learn/chunking-strategies/)
- [LangChain Text Splitters](https://python.langchain.com/docs/concepts/text_splitters/)
- [LlamaIndex Node Parsers](https://docs.llamaindex.ai/en/stable/module_guides/loading/node_parsers/)
