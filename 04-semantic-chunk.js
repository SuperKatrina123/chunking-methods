/**
 * 04 — Semantic Chunking（语义切分）
 *
 * 不靠"规则"（大小、分隔符、标题），而是靠"含义"来切分：
 *  1. 先把文本切成句子
 *  2. 对每个句子做 embedding
 *  3. 计算相邻句子之间的 cosine 相似度
 *  4. 找到「语义断层」——相似度骤降的位置，这些就是切分边界
 *
 * 适用场景：对话记录、文章、任何"主题会自然切换"的长文本
 * 局限：依赖 embedding 模型质量 + 计算开销大（需要 encode 所有句子）
 */

// ─── 占位函数（生产环境替换） ───

/**
 * 按句子边界切分文本。
 * 简易版用正则匹配句末标点。生产环境可用 sentence-splitter 等库。
 *
 * @param {string} text
 * @returns {string[]}
 */
function splitIntoSentences(text) {
  // 匹配中英文句末标点后面跟空格或换行的位置
  const sentences = text.split(/(?<=[。！？.!?\n])\s*/);
  return sentences.filter((s) => s.trim().length > 0);
}

/**
 * 对句子数组做 embedding，返回等长向量数组。
 * 占位实现：返回随机向量。生产环境替换为 OpenAI / Cohere / bge 等。
 *
 * @param {string[]} sentences
 * @returns {Promise<number[][]>}
 */
async function embed(sentences) {
  // 占位：每个句子返回一个 3 维随机向量
  // 生产环境：await openai.embeddings.create({ input: sentences, model: "text-embedding-3-small" })
  return sentences.map(() => [
    Math.random(),
    Math.random(),
    Math.random(),
  ]);
}

/**
 * 余弦相似度
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number} [-1, 1]，越接近 1 越相似
 */
function cosine(a, b) {
  const dot = a.reduce((sum, ai, i) => sum + ai * b[i], 0);
  const normA = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
  const normB = Math.sqrt(b.reduce((s, v) => s + v * v, 0));
  return dot / (normA * normB);
}

// ─── 核心逻辑 ───

/**
 * 语义切分：在 embedding 相似度断崖处切分
 *
 * @param {string} text - 输入文本
 * @param {number} [threshold=0.72] - 相似度阈值，低于此值处断句
 * @returns {Promise<string[]>} - 切分后的 chunk 数组
 */
async function semanticChunk(text, threshold = 0.72) {
  // Step 1: 拆成句子
  const sentences = splitIntoSentences(text);
  if (sentences.length <= 1) return [text];

  // Step 2: 逐句做 embedding
  const vectors = await embed(sentences);

  // Step 3: 扫描相邻句子相似度，在"断崖"处切分
  const chunks = [];
  let current = [sentences[0]];

  for (let i = 1; i < sentences.length; i++) {
    const similarity = cosine(vectors[i - 1], vectors[i]);

    if (similarity < threshold) {
      // 语义断层 → 切分
      chunks.push(current.join(""));
      current = [sentences[i]];
    } else {
      // 语义连续 → 继续拼接
      current.push(sentences[i]);
    }
  }

  // 收尾
  if (current.length) {
    chunks.push(current.join(""));
  }

  return chunks;
}

// ─── 批量版本（一次 embedding 调用，性能更好） ───

/**
 * 带 metadata 的语义切分（用于生产环境的完整版本）
 *
 * @param {string} text
 * @param {number} [threshold=0.72]
 * @param {number} [minChunkTokens=50] - 最小 chunk 大小，避免过碎
 * @param {number} [maxChunkTokens=2000] - 最大 chunk 大小，过长时二次切分
 * @returns {Promise<Array<{text: string, metadata: {chunkIndex: number, sentenceCount: number}}>>}
 */
async function semanticChunkWithMetadata(text, threshold = 0.72, minChunkTokens = 50, maxChunkTokens = 2000) {
  const rawChunks = await semanticChunk(text, threshold);

  // 后处理：合并过小的 chunk，拆分过大的 chunk
  const result = [];
  let buffer = "";
  let sentenceCount = 0;

  for (const chunk of rawChunks) {
    const tokens = chunk.split(/\s+/).length;

    if (tokens < minChunkTokens && result.length > 0) {
      // 太短 → 合并到上一个 chunk
      result[result.length - 1].text += chunk;
      result[result.length - 1].metadata.sentenceCount += 1;
    } else if (tokens > maxChunkTokens) {
      // 太长 → 按句子二次切分
      const subSentences = splitIntoSentences(chunk);
      let subBuffer = "";
      for (const s of subSentences) {
        if ((subBuffer + s).split(/\s+/).length > maxChunkTokens && subBuffer) {
          result.push({ text: subBuffer, metadata: { chunkIndex: result.length, sentenceCount: 1 } });
          subBuffer = s;
        } else {
          subBuffer += s;
        }
      }
      if (subBuffer) result.push({ text: subBuffer, metadata: { chunkIndex: result.length, sentenceCount: 1 } });
    } else {
      if (buffer) {
        result.push({ text: buffer, metadata: { chunkIndex: result.length, sentenceCount } });
      }
      buffer = chunk;
      sentenceCount = 1;
    }
  }

  if (buffer) {
    result.push({ text: buffer, metadata: { chunkIndex: result.length, sentenceCount } });
  }

  return result;
}

// ─── 使用示例 ───

if (require.main === module) {
  const sample = `RAG systems need good chunking strategies.
Chunking splits documents into smaller pieces for retrieval.
There are many different approaches to chunking.

Bananas are a great source of potassium.
They grow in tropical climates around the world.
Monkeys love eating bananas in the jungle.

Vector databases store embeddings efficiently.
They support similarity search with cosine distance.
Pinecone and Weaviate are popular choices.`;

  (async () => {
    console.log("Input sentences:", splitIntoSentences(sample).length);
    const chunks = await semanticChunk(sample, 0.72);
    console.log(`\nSemantic chunks (threshold=0.72): ${chunks.length}`);
    chunks.forEach((c, i) => {
      console.log(`  Chunk ${i}: "${c.slice(0, 80)}..."`);
    });

    console.log("\n--- With metadata ---");
    const withMeta = await semanticChunkWithMetadata(sample, 0.72);
    withMeta.forEach((c) => {
      console.log(`  Chunk ${c.metadata.chunkIndex}: ${c.metadata.sentenceCount} sentences → "${c.text.slice(0, 60)}..."`);
    });
  })();
}

module.exports = { semanticChunk, semanticChunkWithMetadata, splitIntoSentences, embed, cosine };
