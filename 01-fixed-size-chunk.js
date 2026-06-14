/**
 * 01 — Fixed-Size Chunking（固定大小 + Overlap）
 *
 * 最朴素的分块方式：把文本按 token 切成固定大小的窗口，
 * 相邻窗口之间有 overlap（重叠），保证边界信息不丢失。
 *
 * 核心逻辑：
 *  1. tokenize → 把文本变成 token 数组
 *  2. 滑动窗口遍历，步长 = size - overlap
 *  3. 每个窗口 detokenize 回文本，附上 token 位置 metadata
 *
 * 适用场景：简单文本、日志、无结构的纯文本
 * 局限：无视语义边界，可能在句子/段落中间硬切
 */

// ─── 占位函数（生产环境替换为真正的 tokenizer） ───

/**
 * 把文本转为 token 数组。这里用按空格 split 做简陋模拟，
 * 真实场景替换为 tiktoken / HuggingFace tokenizer / sentencepiece。
 */
function tokenize(text) {
  return text.split(/\s+/);
}

/**
 * 把 token 数组拼回文本。
 */
function detokenize(tokens) {
  return tokens.join(" ");
}

// ─── 核心逻辑 ───

/**
 * 固定大小分块 + overlap
 * @param {string} text - 输入文本
 * @param {number} [size=500] - 每个 chunk 的目标 token 数
 * @param {number} [overlap=50] - 相邻 chunk 之间的重叠 token 数
 * @returns {Array<{text: string, metadata: {startToken: number, endToken: number}}>}
 */
function fixedChunk(text, size = 500, overlap = 50) {
  const tokens = tokenize(text);
  const chunks = [];

  // 步长 = size - overlap，保证相邻窗口有 overlap 个 token 重合
  for (let start = 0; start < tokens.length; start += size - overlap) {
    const end = Math.min(start + size, tokens.length);
    chunks.push({
      text: detokenize(tokens.slice(start, end)),
      metadata: {
        startToken: start,
        endToken: end,
      },
    });
  }

  return chunks;
}

// ─── 使用示例 ───

if (require.main === module) {
  const sample = "The quick brown fox jumps over the lazy dog. "
    .repeat(20);
  const result = fixedChunk(sample, 10, 3);
  console.log(`Total chunks: ${result.length}`);
  result.forEach((c, i) => {
    console.log(`Chunk ${i}: tokens [${c.metadata.startToken}-${c.metadata.endToken}] → "${c.text.slice(0, 60)}..."`);
  });
}

module.exports = { fixedChunk, tokenize, detokenize };
