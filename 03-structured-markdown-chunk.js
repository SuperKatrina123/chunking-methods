/**
 * 03 — Structured / Markdown Chunking（结构化切分）
 *
 * 关键区别：不是对原始字符串下刀，而是先把文档解析成带层级的节点树，
 * 再按节点切分。这样每个 chunk 天然携带标题路径等结构信息。
 *
 * 核心流程：
 *  1. parseMarkdownByHeadings → 按 # 层级把文档拆成 section 节点
 *  2. 每个 section 作为一个 chunk，metadata 带上 titlePath 和层级
 *  3. 若某个 section 仍然过大，回退到 recursiveSplit 做二次切分
 *
 * 适用场景：技术文档、API 文档、任何有标题层级的 Markdown
 */

// ─── 文档解析 ───

/**
 * 按 Markdown 标题行解析为 section 数组
 * 每个 section 包含：headingPath（面包屑路径）、level（标题层级）、content（正文）
 *
 * @param {string} markdown - 原始 Markdown 文本
 * @returns {Array<{headingPath: string[], level: number, content: string}>}
 */
function parseMarkdownByHeadings(markdown) {
  const lines = markdown.split("\n");
  const sections = [];
  const headingStack = []; // 维护标题面包屑

  let currentLines = [];
  let currentLevel = 0;

  for (const line of lines) {
    const match = line.match(/^(#{1,6})\s+(.+)/);
    if (match) {
      // 遇到标题 → 提交上一个 section
      if (currentLines.length > 0) {
        sections.push({
          headingPath: [...headingStack],
          level: currentLevel,
          content: currentLines.join("\n").trim(),
        });
      }

      const level = match[1].length;
      const title = match[2].trim();

      // 维护面包屑：弹出所有 >= 当前层级的标题
      while (headingStack.length >= level) {
        headingStack.pop();
      }
      headingStack.push(title);

      currentLines = [line];
      currentLevel = level;
    } else {
      currentLines.push(line);
    }
  }

  // 收尾最后一个 section
  if (currentLines.length > 0) {
    sections.push({
      headingPath: [...headingStack],
      level: currentLevel,
      content: currentLines.join("\n").trim(),
    });
  }

  return sections;
}

// ─── 核心逻辑 ───

/**
 * 按 Markdown 结构切分
 *
 * @param {string} markdown - 原始 Markdown 文本
 * @param {number} [maxTokens=800] - 单个 chunk 最大 token 数，超过则二次切分
 * @returns {Array<{text: string, metadata: object}>}
 */
function markdownChunk(markdown, maxTokens = 800) {
  const sections = parseMarkdownByHeadings(markdown);

  const chunks = [];
  for (const section of sections) {
    const tokenCount = estimateTokens(section.content);

    if (tokenCount <= maxTokens) {
      // 可以直接作为一个 chunk
      chunks.push({
        text: section.content,
        metadata: {
          titlePath: section.headingPath,       // e.g. ["RAG", "Chunking", "父子 Chunk"]
          headingLevel: section.level,
          sourceType: "markdown",
          tokenCount,
        },
      });
    } else {
      // section 太大 → 二次切分，但保留标题上下文
      const subChunks = fixedChunkWithContext(section.content, maxTokens);
      for (const sub of subChunks) {
        chunks.push({
          text: sub,
          metadata: {
            titlePath: section.headingPath,
            headingLevel: section.level,
            sourceType: "markdown",
            isSubChunk: true,
          },
        });
      }
    }
  }

  return chunks;
}

// ─── 辅助函数 ───

function estimateTokens(text) {
  return text.trim() ? text.split(/\s+/).length : 0;
}

/**
 * 简单固定大小切分（用于超大 section 的二次处理）
 */
function fixedChunkWithContext(text, size) {
  const tokens = text.split(/\s+/);
  const chunks = [];
  for (let i = 0; i < tokens.length; i += size) {
    chunks.push(tokens.slice(i, i + size).join(" "));
  }
  return chunks;
}

// ─── 使用示例 ───

if (require.main === module) {
  const sample = `# RAG

## Chunking

Chunking is the process of splitting documents into smaller pieces.

### Fixed-Size

The simplest approach — split by token count with overlap.

### Recursive

Recursive splitting respects natural document boundaries.

## Embedding

After chunking, each chunk is embedded into a vector.

### Models

Common embedding models include text-embedding-3-small and bge-large.`;

  const result = markdownChunk(sample, 50);
  console.log(`Total chunks: ${result.length}`);
  result.forEach((c, i) => {
    console.log(`\nChunk ${i}:`);
    console.log(`  Title path: ${c.metadata.titlePath.join(" > ")}`);
    console.log(`  Level: ${c.metadata.headingLevel}`);
    console.log(`  Text: "${c.text.slice(0, 80)}..."`);
  });
}

module.exports = { markdownChunk, parseMarkdownByHeadings };
