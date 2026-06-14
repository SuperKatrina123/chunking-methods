/**
 * 05 — Parent-Child Chunking（父子 Chunk）
 *
 * 核心思想：**小块用于检索，大块用于还原上下文**。
 *
 * 为什么需要？
 *  - 检索时 chunk 太小 → 语义信息不足，召回质量下降
 *  - 检索时 chunk 太大 → 噪声多，embedding 被稀释
 *  - 折中方案：用小 chunk 做向量搜索（精准命中），
 *    命中后回查它的 parent chunk 把完整上下文返回给 LLM
 *
 * 流程：
 *  1. 按 section 切 parent chunks（大块，含完整上下文）
 *  2. 每个 parent 内部再切成 child chunks（小块，用于检索）
 *  3. 索引 child → 检索时匹配 child → 返回 child 对应的 parent
 *
 * 类比：书的目录就是 child（索引项），命中了就翻到那一章（parent）
 */

// ─── 占位函数 ───

let idCounter = 0;
function generateId() {
  return `chunk_${++idCounter}`;
}

/**
 * 按段落/section 粗切（parent chunk）
 * 生产环境可替换为 parseMarkdownByHeadings 等更精细的实现
 */
function splitBySection(text) {
  // 按双换行（段落边界）粗切
  return text
    .split(/\n\n+/)
    .filter((s) => s.trim())
    .map((content) => ({
      id: generateId(),
      titlePath: extractTitle(content),
      text: content.trim(),
    }));
}

/** 简单的标题提取：取第一个 # 行 */
function extractTitle(text) {
  const match = text.match(/^#{1,6}\s+(.+)/m);
  return match ? match[1].trim() : "Untitled";
}

/** 固定大小切分（用作 child chunk 的生成器） */
function fixedChunk(text, size, overlap) {
  const tokens = text.split(/\s+/);
  const chunks = [];
  for (let start = 0; start < tokens.length; start += size - overlap) {
    const end = Math.min(start + size, tokens.length);
    chunks.push(tokens.slice(start, end).join(" "));
  }
  return chunks;
}

// ─── 核心逻辑 ───

/**
 * 构建父子 Chunk 结构
 *
 * @param {string} documentText - 原始文档
 * @param {number} [childSize=300] - child chunk 的 token 数（小）
 * @param {number} [childOverlap=50] - child chunk 的 overlap
 * @returns {{
 *   parentChunks: Array<{id: string, titlePath: string, text: string}>,
 *   childChunks: Array<{text: string, metadata: {parentId: string, titlePath: string}}>
 * }}
 */
function parentChildChunk(documentText, childSize = 300, childOverlap = 50) {
  // Step 1: 切 parent chunks（大块）
  const parentChunks = splitBySection(documentText);

  // Step 2: 每个 parent 内部切 child chunks（小块）
  const childChunks = [];

  for (const parent of parentChunks) {
    const children = fixedChunk(parent.text, childSize, childOverlap);

    for (const childText of children) {
      childChunks.push({
        text: childText,
        metadata: {
          parentId: parent.id,
          titlePath: parent.titlePath,
        },
      });
    }
  }

  return { parentChunks, childChunks };
}

// ─── 检索流程（伪代码骨架） ───

/**
 * 检索时：先搜 child，再回查 parent
 *
 * @param {string} query - 用户查询
 * @param {object} vectorStore - 向量数据库实例
 *   （占位，生产环境替换为 Pinecone / Weaviate / Milvus / Chroma）
 * @returns {Promise<Array<{id: string, titlePath: string, text: string}>>}
 */
async function retrieve(query, vectorStore) {
  // Step 1: 在 child chunks 中做向量搜索
  const matchedChildren = await vectorSearch(query, vectorStore);
  // matchedChildren: Array<{text, metadata: {parentId, titlePath}}>

  // Step 2: 去重得到唯一的 parent ID
  const parentIds = [...new Set(matchedChildren.map((c) => c.metadata.parentId))];

  // Step 3: 从 store 中加载完整 parent chunk 返回给 LLM
  return loadParents(parentIds, vectorStore);
}

/** 向量搜索（占位） */
async function vectorSearch(query, store) {
  // 生产环境：queryEmbedding = await embed(query)
  //            return store.search(queryEmbedding, topK=5)
  return [];
}

/** 按 ID 加载 parent chunks（占位） */
async function loadParents(parentIds, store) {
  // 生产环境：return store.getByIds(parentIds)
  return [];
}

// ─── 索引流程（伪代码骨架） ───

/**
 * 建索引：child 进向量库做搜索，parent 进 KV store 做回查
 */
function index(childChunks, parentChunks) {
  console.log(`[index] Indexing ${childChunks.length} child chunks for search...`);
  console.log(`[index] Storing ${parentChunks.length} parent chunks for retrieval...`);

  // 生产环境：
  //   vectorStore.upsert(childChunks.map(c => ({
  //     id: generateId(),
  //     vector: await embed(c.text),
  //     metadata: c.metadata,
  //   })))
  //
  //   docStore.upsert(parents)
}

// ─── 使用示例 ───

if (require.main === module) {
  const sample = `# RAG Architecture

## Chunking

Chunking splits documents into smaller pieces before indexing.

### Fixed-Size Chunking

The simplest approach: split by token count with overlap.
It's fast but can break sentences in the middle.

### Semantic Chunking

Semantic chunking uses embedding similarity to find natural boundaries.
It's more accurate but slower due to embedding computation.

## Retrieval

After chunking and indexing, the retrieval step finds relevant chunks.
Common methods include cosine similarity and maximal marginal relevance.

### Hybrid Search

Hybrid search combines sparse (BM25) and dense (vector) retrieval.
This approach often yields better results than either method alone.`;

  const { parentChunks, childChunks } = parentChildChunk(sample, 30, 10);

  console.log(`Parent chunks: ${parentChunks.length}`);
  parentChunks.forEach((p) => {
    console.log(`  [${p.id}] ${p.titlePath} (${p.text.split(/\s+/).length} tokens)`);
  });

  console.log(`\nChild chunks: ${childChunks.length}`);
  childChunks.forEach((c, i) => {
    console.log(`  ${i}: parent=${c.metadata.parentId} title="${c.metadata.titlePath}" → "${c.text.slice(0, 60)}..."`);
  });

  // 模拟检索流程
  console.log("\n--- Retrieval flow ---");
  console.log("1. query → embed → vector search on child chunks");
  console.log("2. matched child → extract parentId");
  console.log("3. dedupe parentIds → load parent chunks → send to LLM");
}

module.exports = { parentChildChunk, retrieve, index, splitBySection };
