/**
 * 02 — Recursive Character Splitting（递归字符切分）
 *
 * 核心思路：优先按「自然边界」拆分（标题 → 段落 → 句子 → 字符），
 * 如果某一段仍然超过 maxSize，才降到下一级分隔符继续拆。
 * 最后兜底用 fixed-size 硬切。
 *
 * 类似 LangChain 的 RecursiveCharacterTextSplitter，
 * 但这里关注的是算法骨架而非框架封装。
 *
 * 分隔符优先级（从粗到细）：
 *  Markdown 标题 → 换段落 → 换行 → 句号 → 逗号 → 空格 → 字符级 fallback
 */

// ─── 占位函数 ───

/**
 * 估算 token 数。简易版按空格 split.length 算。
 * 生产环境用真正的 tokenizer。
 */
function tokenCount(text) {
  return text.trim() ? text.split(/\s+/).length : 0;
}

/**
 * 按分隔符切分，并保留分隔符（简化：不保留）
 */
function splitBy(text, separator) {
  if (!separator) {
    // 兜底：字符级切分
    return text.split("");
  }
  return text.split(separator).filter(Boolean);
}

// ─── 核心逻辑 ───

/**
 * 分隔符优先级表 —— 从"最想保留的边界"到"最不想要的边界"
 */
const SEPARATORS = [
  "\n## ",   // H2 标题
  "\n### ",  // H3 标题
  "\n\n",    // 段落间空行
  "\n",      // 换行
  "。",      // 中文句号
  ". ",      // 英文句号 + 空格
  "，",      // 中文逗号
  ", ",      // 英文逗号 + 空格
  " ",       // 空格
  "",        // 兜底 → 字符级
];

/**
 * 递归切分
 * @param {string} text - 输入文本
 * @param {number} [maxSize=800] - 每个 chunk 的最大 token 数
 * @param {number} [level=0] - 当前使用的分隔符层级
 * @returns {string[]} - 切分后的文本数组
 */
function recursiveSplit(text, maxSize = 800, level = 0) {
  // 基线：已经足够小，直接返回
  if (tokenCount(text) <= maxSize) return [text];

  const sep = SEPARATORS[level];
  if (sep === undefined) {
    // 所有分隔符都用完了 → 兜底硬切
    return fixedChunkFallback(text, maxSize);
  }

  const parts = splitBy(text, sep);
  const chunks = [];
  let buffer = "";

  for (const part of parts) {
    const candidate = buffer ? buffer + sep + part : part;

    if (tokenCount(candidate) <= maxSize) {
      // 还能装下，继续拼
      buffer = candidate;
    } else {
      // 装不下了 → 先提交 buffer，再递归拆当前 part
      if (buffer) chunks.push(buffer.trim());
      chunks.push(...recursiveSplit(part, maxSize, level + 1));
      buffer = "";
    }
  }

  // 收尾：提交最后一段
  if (buffer) chunks.push(buffer.trim());
  return chunks;
}

/**
 * 兜底硬切（当所有分隔符都无法满足时）
 */
function fixedChunkFallback(text, size) {
  const tokens = text.split(/\s+/);
  const chunks = [];
  for (let i = 0; i < tokens.length; i += size) {
    chunks.push(tokens.slice(i, i + size).join(" "));
  }
  return chunks;
}

// ─── 使用示例 ───

if (require.main === module) {
  const sample = `## Introduction

This is a long document about chunking strategies.

## Chapter 1: Fixed-Size

Fixed-size chunking is the simplest approach. It splits text into equal-sized pieces.

### How it works

The algorithm slides a window across the token sequence. Each window becomes one chunk.

## Chapter 2: Recursive Splitting

Recursive splitting tries to respect natural boundaries first. It descends through a hierarchy of separators.`.repeat(5);

  const result = recursiveSplit(sample, 100);
  console.log(`Total chunks: ${result.length}`);
  result.forEach((c, i) => {
    console.log(`Chunk ${i} (${tokenCount(c)} tokens): "${c.slice(0, 80)}..."`);
  });
}

module.exports = { recursiveSplit, SEPARATORS, tokenCount };
