import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import {
  INLINE_MARKDOWN_TOKEN_RE,
  resolveInitialEmbedHeight,
  stripInlineMarkdown,
} from '../src/lib/markdown.ts'
import {
  pauseOtherAudioElements,
  rehypeAudioTableColspan,
  remarkSafeAudio,
} from '../src/lib/markdownAudio.ts'

function renderMarkdown(md: string): string {
  return renderToStaticMarkup(
    React.createElement(
      ReactMarkdown,
      {
        remarkPlugins: [remarkGfm, remarkSafeAudio],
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
})
