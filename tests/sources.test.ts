import assert from 'node:assert/strict'
import test from 'node:test'

import { getArticleSourceByKey, resolveArticleSource } from '../src/lib/sources.ts'

test('resolves all foundational and academic preset source URLs to predefined labels', () => {
  const cases: Array<[string, string, string]> = [
    ['https://cp-algorithms.com/graph/dijkstra.html', 'cp-algorithms', 'CP-Algorithms'],
    [
      'https://github.com/cp-algorithms/cp-algorithms/blob/main/src/graph/dijkstra.md',
      'cp-algorithms',
      'CP-Algorithms',
    ],
    ['https://www.reedbeta.com/blog/quick-and-easy-gpu-random-numbers-in-d3d11/', 'reedbeta', 'Nathan Reed'],
    ['https://betterexplained.com/articles/an-intuitive-guide-to-exponential-functions-e/', 'betterexplained', 'BetterExplained'],
    ['https://www.math3ma.com/blog/what-is-entropy-really', 'math3ma', 'Math3ma'],
    ['https://mathwithbaddrawings.com/2024/01/01/sample/', 'mwbd', 'Math with Bad Drawings'],
    ['https://eli.thegreenplace.net/2024/some-post/', 'eli', 'Eli Bendersky'],
    ['https://jvns.ca/blog/2024/01/01/how-dns-works/', 'jvns', 'Julia Evans'],
    ['https://samwho.dev/load-balancing/', 'samwho', 'Sam Rose'],
    ['https://www.redblobgames.com/pathfinding/a-star/introduction.html', 'redblob', 'Red Blob Games'],
    ['https://lilianweng.github.io/posts/2023-06-23-agent/', 'lillog', 'Lil’Log'],
    ['https://gregorygundersen.com/blog/2021/04/16/variational-inference/', 'gundersen', 'Gregory Gundersen'],
    ['https://blog.demofox.org/2024/01/01/blue-noise/', 'demofox', 'Demofox'],
    ['https://bartwronski.com/2024/01/01/filtering/', 'wronski', 'Bart Wronski'],
    ['https://plus.maths.org/content/some-article', 'plus', 'Plus Magazine'],
    ['https://www.quantamagazine.org/some-math-story/', 'quanta', 'Quanta Magazine'],
    ['https://physicsworld.com/a/some-physics-story/', 'physicsworld', 'Physics World'],
  ]

  for (const [url, expectedKey, expectedLabel] of cases) {
    const resolved = resolveArticleSource(url)
    assert.deepEqual(resolved, {
      key: expectedKey,
      label: expectedLabel,
      predefined: true,
    })
    assert.deepEqual(getArticleSourceByKey(expectedKey), {
      key: expectedKey,
      label: expectedLabel,
      predefined: true,
    })
  }
})
