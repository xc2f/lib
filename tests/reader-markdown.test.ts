import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'

import {
  escapeNonMathDollars,
  extractCollapsibleCalloutParts,
  extractStandaloneCodeFromCallout,
  getFigureBackdropClasses,
  getFigureDisplayProfile,
  getFigureSizingClasses,
  getInlineImageClasses,
  INLINE_MARKDOWN_TOKEN_RE,
  isCollapsibleCalloutBlock,
  normalizeLatexDelimiters,
  parseFigureWidthPercentHint,
  parseStandaloneVideoMarkdown,
  parseStandaloneVideosMarkdown,
  resolveDistinctSecondaryMarkdown,
  resolveInitialEmbedHeight,
  resolveStandaloneFigureBlock,
  stripInlineMarkdown,
} from '../src/lib/markdown.ts'
import { formatCodeLanguageLabel } from '../src/lib/codeLanguage.ts'
import { resolveFootnoteNumbers } from '../src/lib/footnotes.ts'
import {
  pauseOtherAudioElements,
  rehypeAudioTableColspan,
  remarkSafeAudio,
  stripDuplicateAudioFromMarkdown,
} from '../src/lib/markdownAudio.ts'
import { remarkSafeInlineHtml } from '../src/lib/markdownInlineHtml.ts'
import { highlightCode } from '../src/lib/shiki.ts'
import { resolveHeadingAnchors } from '../src/lib/utils.ts'

function renderMarkdown(md: string): string {
  return renderToStaticMarkup(
    React.createElement(
      ReactMarkdown,
      {
        remarkPlugins: [remarkGfm, remarkSafeAudio, remarkSafeInlineHtml],
        rehypePlugins: [rehypeAudioTableColspan],
      },
      md,
    ),
  )
}

describe('Lib reader Markdown audio & table rendering', () => {
  it('renders safe <audio> controls inside GFM tables and restores colSpan on spanning description rows', () => {
    const md = [
      '| Phonon | Kokoro |',
      '| --- | --- |',
      '| Phonon 4.5M 9 voices vs Kokoro: Sample text | |',
      '| <audio controls style="width:100%" preload="none" src="https://huggingface.co/datasets/gradium/phonon-blog-assets/resolve/main/phonon-small/phonon.mp3"></audio> | <audio controls style="width:100%" preload="none" src="https://huggingface.co/datasets/gradium/phonon-blog-assets/resolve/main/phonon-small/kokoro.mp3"></audio> |',
    ].join('\n')

    const html = renderMarkdown(md)
    assert.match(
      html,
      /<tr><td colSpan="2">Phonon 4\.5M 9 voices vs Kokoro: Sample text<\/td><\/tr>/,
    )
    assert.match(
      html,
      /<audio src="https:\/\/huggingface\.co\/datasets\/gradium\/phonon-blog-assets\/resolve\/main\/phonon-small\/phonon\.mp3" controls="" preload="none"><\/audio>/,
    )
    assert.match(
      html,
      /<audio src="https:\/\/huggingface\.co\/datasets\/gradium\/phonon-blog-assets\/resolve\/main\/phonon-small\/kokoro\.mp3" controls="" preload="none"><\/audio>/,
    )
  })

  it('supports standalone <audio> and nested <source> tags, while rejecting unsafe schemes and code spans', () => {
    const md = [
      '<audio controls preload="metadata"><source src="https://example.com/demo.mp3" type="audio/mpeg" /></audio>',
      '',
      '<audio controls src="javascript:alert(1)"></audio>',
      '',
      '<audio controls src="http://insecure.example.com/a.mp3"></audio>',
      '',
      'Inline code `<audio controls src="https://example.com/code.mp3"></audio>` stays code.',
    ].join('\n')

    const html = renderMarkdown(md)
    assert.match(
      html,
      /<audio src="https:\/\/example\.com\/demo\.mp3" controls="" preload="metadata"><\/audio>/,
    )
    assert.doesNotMatch(html, /<audio[^>]*javascript:/i)
    assert.doesNotMatch(html, /<audio[^>]*insecure\.example\.com/)
    assert.match(
      html,
      /<code>&lt;audio controls src=&quot;https:\/\/example\.com\/code\.mp3&quot;&gt;&lt;\/audio&gt;<\/code>/,
    )
  })

  it('does not merge empty trailing cells in non-audio data tables', () => {
    const md = [
      '| Model | Notes |',
      '| --- | --- |',
      '| Phonon 4.5M | |',
      '| Phonon 6.8M | Compact |',
    ].join('\n')

    const html = renderMarkdown(md)
    assert.doesNotMatch(html, /colSpan/)
    assert.match(html, /<tr><td>Phonon 4\.5M<\/td><td><\/td><\/tr>/)
  })

  it('pauses other playing audio elements without pausing the active one', () => {
    const pausedCalls: string[] = []
    const makeAudio = (id: string, paused: boolean) => ({
      paused,
      pause() {
        this.paused = true
        pausedCalls.push(id)
      },
    })

    const active = makeAudio('active', false)
    const playingOther = makeAudio('playing-other', false)
    const alreadyPaused = makeAudio('already-paused', true)

    pauseOtherAudioElements(active, [active, playingOther, alreadyPaused])

    assert.deepEqual(pausedCalls, ['playing-other'])
    assert.equal(active.paused, false)
    assert.equal(playingOther.paused, true)
  })

  it('strips duplicate standalone or prose <audio> players from secondary bilingual markdown while preserving table rows and distinct audio', () => {
    const standalone =
      '<audio controls preload="none" src="https://example.com/ace-step-1.5.mp3"></audio>'
    assert.equal(stripDuplicateAudioFromMarkdown(standalone, standalone), '')

    const sourceTagPrimary =
      '<audio controls><source src="https://example.com/ace-step-1.5.mp3" type="audio/mpeg" /></audio>'
    assert.equal(stripDuplicateAudioFromMarkdown(standalone, sourceTagPrimary), '')

    const proseZh =
      '试听生成结果：\n\n<audio controls src="https://example.com/ace-step-1.5.mp3"></audio>'
    const proseEn =
      'Listen to the generated sample:\n\n<audio controls src="https://example.com/ace-step-1.5.mp3"></audio>'
    assert.equal(
      stripDuplicateAudioFromMarkdown(proseEn, proseZh),
      'Listen to the generated sample:',
    )

    const distinctEn =
      '<audio controls src="https://example.com/other-sample.mp3"></audio>'
    assert.equal(stripDuplicateAudioFromMarkdown(distinctEn, standalone), distinctEn)

    const tableZh = [
      '| 模型 | 示例 |',
      '| --- | --- |',
      '| ACE-Step | <audio controls src="https://example.com/ace-step-1.5.mp3"></audio> |',
    ].join('\n')
    const tableEn = [
      '| Model | Sample |',
      '| --- | --- |',
      '| ACE-Step | <audio controls src="https://example.com/ace-step-1.5.mp3"></audio> |',
    ].join('\n')
    assert.equal(stripDuplicateAudioFromMarkdown(tableEn, tableZh), tableEn)
  })

  it('suppresses identical or media-duplicate secondary bilingual markdown across paragraphs, headings, and pinned cards', () => {
    assert.equal(
      resolveDistinctSecondaryMarkdown('ACE-Step 1.5', '  ACE-Step 1.5  '),
      '',
    )
    assert.equal(
      resolveDistinctSecondaryMarkdown(
        '```python\nprint("hi")\n```',
        '```python\nprint("hi")\n```',
      ),
      '',
    )
    assert.equal(
      resolveDistinctSecondaryMarkdown(
        'Listen:\n\n<audio controls src="https://example.com/a.mp3"></audio>\n\n![chart](https://example.com/c.png)',
        '试听：\n\n<audio controls src="https://example.com/a.mp3"></audio>\n\n![图](https://example.com/c.png)',
      ),
      'Listen:',
    )
    assert.equal(
      resolveDistinctSecondaryMarkdown('Hello world', '你好世界'),
      'Hello world',
    )
  })
})

describe('Lib inline Markdown bracketed citation links', () => {
  it('keeps outer square brackets outside the link in [[Orsini, 2026](url)]', () => {
    const input = 'inspired by [[Orsini, 2026](https://kyutai.org/blog/2026-10-20-pocket-tts-small/)].'
    const matches = [...input.matchAll(INLINE_MARKDOWN_TOKEN_RE)]
    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.[4], 'Orsini, 2026')
    assert.equal(matches[0]?.[5], 'https://kyutai.org/blog/2026-10-20-pocket-tts-small/')

    assert.equal(
      stripInlineMarkdown(input),
      'inspired by [Orsini, 2026].',
    )
  })

  it('adds a vertical buffer to explicit iframe heights to avoid minor scrollbars in narrower columns', () => {
    assert.equal(resolveInitialEmbedHeight(undefined), 600)
    assert.equal(resolveInitialEmbedHeight(440), 504)
    assert.equal(resolveInitialEmbedHeight(400), 464)
    assert.equal(resolveInitialEmbedHeight(2400), 2400)
  })

  it('resolves untranslated captioned figures so they render as pinnable FigureBlockView', () => {
    const resolved = resolveStandaloneFigureBlock(
      '',
      '![](https://cdn.example.com/Fig1_Desktopv1_s2.svg)\n*Mark Belan/Quanta Magazine*',
    )
    assert.ok(resolved)
    assert.equal(resolved.src, 'https://cdn.example.com/Fig1_Desktopv1_s2.svg')
    assert.equal(resolved.zhCaption, 'Mark Belan/Quanta Magazine')
    assert.equal(resolved.enCaption, undefined)

    // Bilingual captioned figure preserves both zh and en captions
    const bilingual = resolveStandaloneFigureBlock(
      '![](https://cdn.example.com/Fig1.svg)\n*图注中文*',
      '![](https://cdn.example.com/Fig1.svg)\n*Figure caption*',
    )
    assert.ok(bilingual)
    assert.equal(bilingual.zhCaption, '图注中文')
    assert.equal(bilingual.enCaption, 'Figure caption')

    // Non-figure prose returns null
    assert.equal(resolveStandaloneFigureBlock('', 'Just a normal paragraph.'), null)
  })

  it('uses w-full sizing for viewBox-only SVGs without explicit dimensions to prevent w-fit collapse', () => {
    const svgLoaded = getFigureSizingClasses({
      isSvg: true,
      hasDimensions: false,
      isLoading: false,
    })
    assert.equal(svgLoaded.wrapperWidthClass, 'w-full')
    assert.equal(svgLoaded.imageWidthClass, 'w-full')

    const rasterLoaded = getFigureSizingClasses({
      isSvg: false,
      hasDimensions: false,
      isLoading: false,
    })
    assert.equal(rasterLoaded.wrapperWidthClass, 'w-fit max-w-full')
    assert.equal(rasterLoaded.imageWidthClass, 'w-auto')
  })

  it('does not treat Turndown-escaped bracketed link labels like \\[HTML\\], \\[PDF\\], or \\[link\\] as display math', () => {
    const input =
      'Graph Kernels [\\[HTML\\]](http://jmlr.org/papers/v11/vishwanathan10a.html) · [\\[PDF\\]](https://example.com/a.pdf) · [\\[link\\]](https://doi.org/10.1145/123)'
    const out = normalizeLatexDelimiters(input)
    assert.equal(out, input)
  })

  it('excludes closing curly braces from bare URL matching in BibTeX-like text', () => {
    const input = 'note = {https://distill.pub/2021/understanding-gnns},'
    const matches = [...input.matchAll(INLINE_MARKDOWN_TOKEN_RE)]
    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.[6], 'https://distill.pub/2021/understanding-gnns')
  })

  it('parses links with Turndown-escaped square brackets like [\\[HTML\\]](url)', () => {
    const input = 'Graph Kernels [\\[HTML\\]](http://jmlr.org/papers/v11/vishwanathan10a.html)'
    const matches = [...input.matchAll(INLINE_MARKDOWN_TOKEN_RE)]
    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.[4], '\\[HTML\\]')
    assert.equal(matches[0]?.[5], 'http://jmlr.org/papers/v11/vishwanathan10a.html')
  })

  it('recognizes inline footnote refs immediately followed by a colon and refs nested inside footnotes', () => {
    const inlineInput = '- SortPool[^cite-sortpool]: Sort vertices of the graph.'
    const matches = [...inlineInput.matchAll(INLINE_MARKDOWN_TOKEN_RE)]
    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.[3], 'cite-sortpool')

    const numbers = resolveFootnoteNumbers([
      { blockType: 'biParagraph', zh: '', en: 'Intro[^fn-1] and SortPool[^cite-sortpool]: pooling.' },
      { blockType: 'biParagraph', zh: '', en: '[^fn-1]: See also[^cite-patchysan].' },
      { blockType: 'biParagraph', zh: '', en: '[^cite-patchysan]: Learning CNNs for Graphs.' },
      { blockType: 'biParagraph', zh: '', en: '[^cite-sortpool]: SortPool paper.' },
    ])
    assert.equal(numbers['fn-1'], 1)
    assert.equal(numbers['cite-sortpool'], 2)
    assert.equal(numbers['cite-patchysan'], 3)
  })

  it('parses and strips nested italic inside bold emphasis like **a diagram is *a functor*.**', () => {
    const input = '**a diagram is *a functor*.**'
    const matches = [...input.matchAll(INLINE_MARKDOWN_TOKEN_RE)]
    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.[8], 'a diagram is *a functor*.')

    // Nested pass inside the bold body should match the inner italic cleanly
    const innerMatches = [...(matches[0]?.[8] ?? '').matchAll(INLINE_MARKDOWN_TOKEN_RE)]
    assert.equal(innerMatches.length, 1)
    assert.equal(innerMatches[0]?.[9], 'a functor')

    // Adjacent bold spans must remain separate (no greedy crossing)
    const adjacent = '**first** and **second**'
    const adjMatches = [...adjacent.matchAll(INLINE_MARKDOWN_TOKEN_RE)]
    assert.equal(adjMatches.length, 2)
    assert.equal(adjMatches[0]?.[8], 'first')
    assert.equal(adjMatches[1]?.[8], 'second')

    // TOC / plain-text stripping removes both outer bold and inner italic markers
    assert.equal(stripInlineMarkdown(input), 'a diagram is a functor.')
  })

  it('parses bounded #lib-w=NN figure width percentage hints from image URLs', () => {
    assert.equal(
      parseFigureWidthPercentHint('https://public.xc2f.com/prod/lib/three.webp#lib-w=30'),
      30,
    )
    assert.equal(
      parseFigureWidthPercentHint('https://public.xc2f.com/prod/lib/diagram.webp#lib-theme=dark&lib-w=60'),
      60,
    )
    assert.equal(
      parseFigureWidthPercentHint('https://public.xc2f.com/prod/lib/chart.webp'),
      null,
    )
    assert.equal(
      parseFigureWidthPercentHint('https://public.xc2f.com/prod/lib/chart.webp#lib-w=100'),
      null,
    )
    assert.equal(
      parseFigureWidthPercentHint('https://public.xc2f.com/prod/lib/tiny.webp#lib-w=10'),
      null,
    )
  })

  it('classifies uncaptioned banners, portraits, and modest near-square illustrations while keeping captioned/SVG/wide figures full size', () => {
    // Ultra-wide uncaptioned banner (Qualia 1720x223) -> borderless + max-w-[560px]
    const banner = getFigureDisplayProfile({
      naturalWidth: 1720,
      naturalHeight: 223,
      isSvg: false,
      hasCaption: false,
    })
    assert.equal(banner.variant, 'banner')
    assert.equal(banner.borderless, true)
    assert.equal(banner.wrapperExtraClass, 'max-w-[560px]')

    // Uncaptioned portrait spot (414x686) -> compact portrait height cap
    const portrait = getFigureDisplayProfile({
      naturalWidth: 414,
      naturalHeight: 686,
      isSvg: false,
      hasCaption: false,
    })
    assert.equal(portrait.variant, 'compact-portrait')
    assert.equal(portrait.imageMaxHeightClass, 'max-h-[300px] sm:max-h-[340px]')

    // Uncaptioned modest near-square spot (900x745) -> compact square height cap
    const spot = getFigureDisplayProfile({
      naturalWidth: 900,
      naturalHeight: 745,
      isSvg: false,
      hasCaption: false,
    })
    assert.equal(spot.variant, 'compact-square')
    assert.equal(spot.imageMaxHeightClass, 'max-h-[320px] sm:max-h-[360px]')

    // Wide hero photo (2560x1440), captioned portrait, and SVG stay default full size
    assert.equal(
      getFigureDisplayProfile({
        naturalWidth: 2560,
        naturalHeight: 1440,
        isSvg: false,
        hasCaption: false,
      }).variant,
      'default',
    )
    assert.equal(
      getFigureDisplayProfile({
        naturalWidth: 414,
        naturalHeight: 686,
        isSvg: false,
        hasCaption: true,
      }).variant,
      'default',
    )
    assert.equal(
      getFigureDisplayProfile({
        naturalWidth: 760,
        naturalHeight: 491,
        isSvg: true,
        hasCaption: false,
      }).variant,
      'default',
    )

    // Tall vertical flowcharts/diagrams (e.g. GitHub DNS Client-Flow 543x1206 or 1086x2412)
    // must NOT be squished to compact-portrait (340px tall -> 153px wide) or capped at 540px tall
    const tallDiagram = getFigureDisplayProfile({
      naturalWidth: 543,
      naturalHeight: 1206,
      isSvg: false,
      hasCaption: false,
    })
    assert.equal(tallDiagram.variant, 'tall-diagram')
    assert.equal(tallDiagram.wrapperExtraClass, 'max-w-[540px]')
    assert.equal(tallDiagram.imageMaxHeightClass, 'max-h-none')

    const tallCaptionedDiagram = getFigureDisplayProfile({
      naturalWidth: 1086,
      naturalHeight: 2412,
      isSvg: false,
      hasCaption: true,
    })
    assert.equal(tallCaptionedDiagram.variant, 'tall-diagram')
    assert.equal(tallCaptionedDiagram.imageMaxHeightClass, 'max-h-none')

    // Large regular portrait screenshots (1000x1400) stay default instead of compact-portrait
    assert.equal(
      getFigureDisplayProfile({
        naturalWidth: 1000,
        naturalHeight: 1400,
        isSvg: false,
        hasCaption: false,
      }).variant,
      'default',
    )
  })

  it('strips Markdown link targets when generating heading anchors so slugs are not doubled', () => {
    const anchors = resolveHeadingAnchors([
      {
        blockType: 'biHeading',
        level: 'h2',
        zh: '[Why we built two learning loops](#why-we-built-two-learning-loops)',
        en: '[Why we built two learning loops](#why-we-built-two-learning-loops)',
      },
      {
        blockType: 'biHeading',
        level: 'h3',
        zh: '[Does it work?](#does-it-work)',
        en: '[Does it work?](#does-it-work)',
      },
      {
        blockType: 'biHeading',
        level: 'h2',
        anchor: 'initial-probleminitial-problem',
        zh: '[Initial problem](#initial-problem)',
        en: '[Initial problem](#initial-problem)',
      },
    ])

    assert.equal(anchors.get(0), 'why-we-built-two-learning-loops')
    assert.equal(anchors.get(1), 'does-it-work')
    assert.equal(anchors.get(2), 'initial-problem')
  })

  it('keeps distinct sibling <video> tags separate instead of collapsing them into a light/dark pair', () => {
    const distinctPair = [
      '<video autoplay loop muted playsinline controls aria-label="Espresso pours from a spout into a white cup" src="https://huggingface.co/datasets/huggingface/documentation-images/resolve/main/blog/diffusersjs/wan-espresso.mp4"></video>',
      '<video autoplay loop muted playsinline controls aria-label="A tabby and white cat walks through grass toward the camera" src="https://huggingface.co/datasets/huggingface/documentation-images/resolve/main/blog/diffusersjs/wan-cat.mp4"></video>',
    ].join('\n')

    const distinctVideos = parseStandaloneVideosMarkdown(distinctPair)
    assert.ok(distinctVideos)
    assert.equal(distinctVideos.length, 2)
    assert.equal(distinctVideos[0]?.src, 'https://huggingface.co/datasets/huggingface/documentation-images/resolve/main/blog/diffusersjs/wan-espresso.mp4')
    assert.equal(distinctVideos[0]?.darkSrc, undefined)
    assert.equal(distinctVideos[0]?.ariaLabel, 'Espresso pours from a spout into a white cup')
    assert.equal(distinctVideos[1]?.src, 'https://huggingface.co/datasets/huggingface/documentation-images/resolve/main/blog/diffusersjs/wan-cat.mp4')
    assert.equal(distinctVideos[1]?.darkSrc, undefined)
    assert.equal(distinctVideos[1]?.ariaLabel, 'A tabby and white cat walks through grass toward the camera')
    assert.equal(parseStandaloneVideoMarkdown(distinctPair), null)

    const themePair = [
      '<video class="block dark:hidden" autoplay loop muted playsinline aria-label="Demo" src="https://huggingface.co/demo-light.mp4"></video>',
      '<video class="hidden dark:block" autoplay loop muted playsinline aria-label="Demo" src="https://huggingface.co/demo-dark.mp4"></video>',
    ].join('\n')

    const pairedVideos = parseStandaloneVideosMarkdown(themePair)
    assert.ok(pairedVideos)
    assert.equal(pairedVideos.length, 1)
    assert.equal(pairedVideos[0]?.src, 'https://huggingface.co/demo-light.mp4')
    assert.equal(pairedVideos[0]?.darkSrc, 'https://huggingface.co/demo-dark.mp4')
    assert.equal(parseStandaloneVideoMarkdown(themePair)?.darkSrc, 'https://huggingface.co/demo-dark.mp4')

    const sizedVideo = parseStandaloneVideoMarkdown(
      '<video width="672" height="378" controls src="https://betterexplained.com/media/demo.mp4"></video>',
    )
    assert.equal(sizedVideo?.width, 672)
    assert.equal(sizedVideo?.height, 378)

    const percentSizedVideo = parseStandaloneVideoMarkdown(
      '<video width="100%" controls src="https://betterexplained.com/media/demo.mp4"></video>',
    )
    assert.equal(percentSizedVideo?.width, undefined)
    assert.equal(percentSizedVideo?.height, undefined)

    const captionedAutoplayVideo = parseStandaloneVideoMarkdown(
      '<video src="https://code.blender.org/wp-content/uploads/2026/12/03_storytools_ldr.mp4" width="1144" height="570" autoplay loop muted playsinline controls></video>\n*Storyboard from Love, Death & Robots: How Zeke got religion*',
    )
    assert.ok(captionedAutoplayVideo)
    assert.equal(
      captionedAutoplayVideo.src,
      'https://code.blender.org/wp-content/uploads/2026/12/03_storytools_ldr.mp4',
    )
    assert.equal(captionedAutoplayVideo.width, 1144)
    assert.equal(captionedAutoplayVideo.height, 570)
    assert.equal(captionedAutoplayVideo.autoPlay, true)
    assert.equal(captionedAutoplayVideo.loop, true)
    assert.equal(captionedAutoplayVideo.muted, true)
    assert.equal(captionedAutoplayVideo.playsInline, true)
    assert.equal(captionedAutoplayVideo.controls, true)
    assert.equal(
      captionedAutoplayVideo.caption,
      'Storyboard from Love, Death & Robots: How Zeke got religion',
    )

    const captionedThemePair = parseStandaloneVideoMarkdown(
      `${themePair}\n*Interactive light and dark demo*`,
    )
    assert.ok(captionedThemePair)
    assert.equal(captionedThemePair.src, 'https://huggingface.co/demo-light.mp4')
    assert.equal(captionedThemePair.darkSrc, 'https://huggingface.co/demo-dark.mp4')
    assert.equal(captionedThemePair.caption, 'Interactive light and dark demo')
  })

  it('unwraps standalone code-only note callouts while preserving real note/warning callouts', () => {
    const genericCodeCallout = extractStandaloneCodeFromCallout(
      'note',
      '',
      '**Code**\n\n```js\nimport { Generator } from "@huggingface/diffusers";\n```',
    )
    assert.deepEqual(genericCodeCallout, {
      language: 'js',
      code: 'import { Generator } from "@huggingface/diffusers";',
      caption: undefined,
    })

    const namedCodeCallout = extractStandaloneCodeFromCallout(
      'note',
      '**完整生成脚本**\n\n```js\nconst pipe = await init();\n```',
      '**Full generation script**\n\n```js\nconst pipe = await init();\n```',
    )
    assert.deepEqual(namedCodeCallout, {
      language: 'js',
      code: 'const pipe = await init();',
      caption: '完整生成脚本',
    })

    const noteWithProseAndCode = extractStandaloneCodeFromCallout(
      'note',
      '',
      'Run the command below to install:\n\n```bash\nnpm i @huggingface/diffusers\n```',
    )
    assert.equal(noteWithProseAndCode, null)

    const warningWithCode = extractStandaloneCodeFromCallout(
      'warning',
      '',
      '**Code**\n\n```js\nrmSync("/tmp/cache");\n```',
    )
    assert.equal(warningWithCode, null)
  })

  it('extracts collapsible callout summaries and detects explicit or legacy code-example details blocks', () => {
    const sample = '**Example: CPU offload**\n\nWith offloading:\n\n```js\npipe.enable_model_cpu_offload();\n```'
    const parts = extractCollapsibleCalloutParts(sample)
    assert.equal(parts.summary, 'Example: CPU offload')
    assert.equal(parts.body, 'With offloading:\n\n```js\npipe.enable_model_cpu_offload();\n```')

    const multiBold = '**First** and **Second**\n\nBody text'
    assert.equal(extractCollapsibleCalloutParts(multiBold).summary, null)

    assert.equal(
      isCollapsibleCalloutBlock({ variant: 'note', collapsible: true, zh: 'Plain body' }),
      true,
    )
    assert.equal(
      isCollapsibleCalloutBlock({ variant: 'note', collapsible: false, en: sample }),
      false,
    )
    assert.equal(
      isCollapsibleCalloutBlock({ variant: 'note', en: sample }),
      true,
    )
    assert.equal(
      isCollapsibleCalloutBlock({
        variant: 'note',
        en: '**Heads up**\n\nThis is a regular note without code blocks.',
      }),
      false,
    )
  })

  it('gives single-variant transparent raster diagrams a light paper backdrop in dark mode and lightbox without padding opaque images', () => {
    const raster = getFigureBackdropClasses({
      isSvg: false,
      isDarkVariant: false,
      isLoading: false,
    })
    assert.equal(raster.wrapperClass, '')
    assert.equal(raster.imageClass, 'dark:bg-[#f4f1ea]')
    assert.equal(raster.lightboxImageClass, 'bg-[#f4f1ea]')

    const darkVariant = getFigureBackdropClasses({
      isSvg: false,
      isDarkVariant: true,
      isLoading: false,
    })
    assert.equal(darkVariant.wrapperClass, '')
    assert.equal(darkVariant.imageClass, '')
    assert.equal(darkVariant.lightboxImageClass, '')

    const loading = getFigureBackdropClasses({
      isSvg: false,
      isDarkVariant: false,
      isLoading: true,
    })
    assert.equal(loading.wrapperClass, '')
    assert.equal(loading.imageClass, '')

    const svg = getFigureBackdropClasses({
      isSvg: true,
      isDarkVariant: false,
      isLoading: false,
    })
    assert.equal(svg.wrapperClass, 'dark:bg-[#f4f1ea] dark:p-3')
    assert.equal(svg.imageClass, '')
    assert.equal(svg.lightboxImageClass, 'bg-[#f4f1ea] p-4')
  })

  it('uses cursor-pointer instead of cursor-zoom-in when an inline image is wrapped inside a link', () => {
    const standaloneImg = getInlineImageClasses({ isSvg: false, isInsideLink: false })
    assert.match(standaloneImg, /\bcursor-zoom-in\b/)
    assert.doesNotMatch(standaloneImg, /\bcursor-pointer\b/)
    assert.doesNotMatch(standaloneImg, /\bdark:p-2\b/)

    const linkedImg = getInlineImageClasses({ isSvg: false, isInsideLink: true })
    assert.match(linkedImg, /\bcursor-pointer\b/)
    assert.doesNotMatch(linkedImg, /\bcursor-zoom-in\b/)

    const linkedSvg = getInlineImageClasses({ isSvg: true, isInsideLink: true })
    assert.match(linkedSvg, /\bcursor-pointer\b/)
    assert.match(linkedSvg, /\bdark:p-2\b/)
    assert.doesNotMatch(linkedSvg, /\bcursor-zoom-in\b/)
  })

  it('escapes currency dollar amounts so remark-math does not parse them as broken inline LaTeX while preserving real math', () => {
    const currencyProse =
      "Apple's R&D expense for fiscal 2023 (year ended 2023-09-30) was **$29.915B** from its 10-K at the SEC. Spain's 2023 R&D expenditure was **1.49%** of a **$1,619B** GDP—about **$24.2B**—from the World Bank WDI. So yes, by roughly **$5.7B**."

    const escaped = escapeNonMathDollars(currencyProse)
    const html = renderToStaticMarkup(
      React.createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm, remarkMath],
          rehypePlugins: [[rehypeKatex, { throwOnError: false, strict: false }]],
        },
        escaped,
      ),
    )

    assert.doesNotMatch(html, /katex/)
    assert.match(html, /<strong>\$29\.915B<\/strong>/)
    assert.match(html, /<strong>\$1,619B<\/strong>/)
    assert.match(html, /<strong>\$24\.2B<\/strong>/)
    assert.match(html, /<strong>\$5\.7B<\/strong>/)

    // Currency ranges and mixed currency + real inline math on the same line
    const mixed =
      'The GPU costs $500 ($10-$20/hr) and achieves $2^n$ speedup with $6.28 \\times 10^{12}$ ops.'
    const escapedMixed = escapeNonMathDollars(mixed)
    const mixedHtml = renderToStaticMarkup(
      React.createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm, remarkMath],
          rehypePlugins: [[rehypeKatex, { throwOnError: false, strict: false }]],
        },
        escapedMixed,
      ),
    )

    assert.doesNotMatch(mixedHtml, /katex-error/)
    assert.match(mixedHtml, /\$500/)
    assert.match(mixedHtml, /\$10-\$20\/hr/)
    assert.match(mixedHtml, /class="katex"/)
    assert.match(mixedHtml, /2\^n/)
    assert.match(mixedHtml, /6\.28 \\times 10\^\{12\}/)

    // Code spans and display math blocks must remain untouched
    const withCodeAndDisplay = 'Use `$10` and `$20`, or:\n\n$$\nx = $10 + $20\n$$'
    assert.equal(escapeNonMathDollars(withCodeAndDisplay), withCodeAndDisplay)
  })

  it('renders safe inline <sub> and <sup> tags in GFM tables and prose without enabling raw HTML', () => {
    const md = [
      '| Protocol | System | n<sub>B</sub> | Accuracy |',
      '| --- | --- | --- | --- |',
      '| Debate | Solo<sup>*</sup> | 4 | 0.812 |',
      '',
      'Water is H<sub>2</sub>O and 2<sup>10</sup> = 1024. Unsafe <sub onclick="alert(1)">x</sub> strips attrs, `<sub class="raw">code</sub>` stays code, and <script>alert(1)</script> is dropped.',
    ].join('\n')

    const html = renderMarkdown(md)
    assert.match(html, /<th>n<sub>B<\/sub><\/th>/)
    assert.match(html, /<td>Solo<sup>\*<\/sup><\/td>/)
    assert.match(html, /H<sub>2<\/sub>O/)
    assert.match(html, /2<sup>10<\/sup>/)
    assert.match(html, /Unsafe <sub>x<\/sub>/)
    assert.doesNotMatch(html, /onclick/i)
    assert.doesNotMatch(html, /<script/i)
    assert.match(html, /<code>&lt;sub class=&quot;raw&quot;&gt;code&lt;\/sub&gt;<\/code>/)
  })

  it('highlights PowerShell code blocks instead of falling back to plain text', async () => {
    assert.equal(formatCodeLanguageLabel('powershell'), 'PowerShell')
    assert.equal(formatCodeLanguageLabel('ps1'), 'PowerShell')
    assert.equal(formatCodeLanguageLabel('pwsh'), 'PowerShell')
    const html = await highlightCode('winget install llama.cpp\n$env:PATH += ";C:\\tools"', 'powershell')
    assert.match(html, /<span style="color:/)
    assert.match(html, /--shiki-dark:/)
  })
})
