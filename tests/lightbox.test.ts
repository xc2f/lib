import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  LIGHTBOX_MAX_INITIAL_RASTER_UPSCALE,
  LIGHTBOX_MAX_ZOOM,
  LIGHTBOX_MIN_ZOOM,
  clampLightboxPan,
  clampLightboxZoom,
  computeLightboxBaseSize,
  getDoubleTapZoom,
  getNextLightboxZoom,
  zoomLightboxAtPoint,
} from '../src/lib/lightbox.ts'

describe('ImageLightbox sizing, zoom, and pan math', () => {
  it('scales small wide raster flowcharts up toward viewport width instead of leaving them tiny', () => {
    const size = computeLightboxBaseSize({
      naturalWidth: 720,
      naturalHeight: 110,
      viewportWidth: 1920,
      viewportHeight: 1080,
      isSvg: false,
    })

    assert.ok(size)
    // Previously left at 720px; now upscaled up to 2.5x (~1766px or 1800px)
    assert.ok(size.width >= 1700, `expected wide diagram to fill viewport, got ${size.width}`)
    assert.ok(size.width <= Math.round(1920 * 0.92))
    assert.equal(Math.round((size.width / size.height) * 10), Math.round((720 / 110) * 10))
  })

  it('caps initial raster upscaling so tiny icons are not blown up across a 4K display', () => {
    const size = computeLightboxBaseSize({
      naturalWidth: 120,
      naturalHeight: 120,
      viewportWidth: 2560,
      viewportHeight: 1440,
      isSvg: false,
    })

    assert.ok(size)
    assert.equal(size.width, Math.round(120 * LIGHTBOX_MAX_INITIAL_RASTER_UPSCALE))
    assert.equal(size.height, Math.round(120 * LIGHTBOX_MAX_INITIAL_RASTER_UPSCALE))
  })

  it('scales wide SVGs crisply to fill the viewport without a 960px cap', () => {
    const size = computeLightboxBaseSize({
      naturalWidth: 700,
      naturalHeight: 110,
      viewportWidth: 2560,
      viewportHeight: 1440,
      isSvg: true,
    })

    assert.ok(size)
    assert.equal(size.width, Math.round(2560 * 0.92))
    assert.ok(size.width > 2000)
  })

  it('shrinks oversized images to fit within the available viewport box', () => {
    const size = computeLightboxBaseSize({
      naturalWidth: 2400,
      naturalHeight: 1600,
      viewportWidth: 1440,
      viewportHeight: 900,
      isSvg: false,
      hasCaption: true,
    })

    assert.ok(size)
    assert.ok(size.width <= Math.round(1440 * 0.92))
    assert.ok(size.height <= Math.round(900 * 0.76))
  })

  it('steps zoom cleanly within [min, max] bounds', () => {
    assert.equal(clampLightboxZoom(0.1), LIGHTBOX_MIN_ZOOM)
    assert.equal(clampLightboxZoom(99), LIGHTBOX_MAX_ZOOM)

    assert.equal(getNextLightboxZoom(1, 'in'), 1.25)
    assert.equal(getNextLightboxZoom(1.25, 'in'), 1.5)
    assert.equal(getNextLightboxZoom(1, 'out'), 0.75)
    assert.equal(getNextLightboxZoom(LIGHTBOX_MAX_ZOOM, 'in'), LIGHTBOX_MAX_ZOOM)
    assert.equal(getNextLightboxZoom(LIGHTBOX_MIN_ZOOM, 'out'), LIGHTBOX_MIN_ZOOM)
  })

  it('keeps the focal point anchored while zooming and clamps pan within bounds', () => {
    const res = zoomLightboxAtPoint({
      currentZoom: 1,
      nextZoom: 2,
      panX: 0,
      panY: 0,
      focalOffsetX: 300,
      focalOffsetY: 0,
      baseWidth: 1600,
      baseHeight: 260,
      stageWidth: 1920,
      stageHeight: 1080,
    })

    assert.equal(res.zoom, 2)
    // Zooming 2x toward +300px should shift pan left by -300px
    assert.equal(res.x, -300)
    // Image height (520px) still fits in 1080px stage, so Y pan remains centered
    assert.equal(res.y, 0)

    // Panning beyond edges clamps cleanly
    const clamped = clampLightboxPan({
      panX: -5000,
      panY: 5000,
      renderedWidth: 3200,
      renderedHeight: 520,
      stageWidth: 1920,
      stageHeight: 1080,
    })
    assert.equal(clamped.x, -((3200 - 1920) / 2 + 48))
    assert.equal(clamped.y, 0)
  })

  it('picks a legible double-tap zoom for ultra-wide diagrams squeezed on mobile screens', () => {
    // 800x120 flowchart on 390x844 mobile portrait -> baseHeight ~54px
    const mobileBase = computeLightboxBaseSize({
      naturalWidth: 800,
      naturalHeight: 120,
      viewportWidth: 390,
      viewportHeight: 844,
      isSvg: false,
    })
    assert.ok(mobileBase)
    const mobileTarget = getDoubleTapZoom(mobileBase.height)
    assert.ok(mobileTarget >= 3.5 && mobileTarget <= 4, `got ${mobileTarget}`)

    // Normal photo or desktop wide diagram keeps standard 2x double-click/tap
    assert.equal(getDoubleTapZoom(260), 2)
    assert.equal(getDoubleTapZoom(500), 2)
  })
})
