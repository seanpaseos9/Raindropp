import React, { useEffect, useMemo, useRef, useState } from 'react'
import s from './collage.module.styl'
import getThumbUri from '~data/modules/format/thumb'
import { ResizeObserver } from '~modules/browser'

const layouts = [
    { id: 'mosaic', label: 'Mosaic' },
    { id: 'sideFeature', label: 'Side feature' },
    { id: 'topFeature', label: 'Top feature' },
    { id: 'splitVertical', label: 'Split vertical' },
    { id: 'splitHorizontal', label: 'Split horizontal' },
    { id: 'grid2', label: '2 × grid' },
    { id: 'grid3', label: '3 × grid' },
    { id: 'grid4', label: '4 columns' },
    { id: 'rows', label: 'Rows' },
    { id: 'columns', label: 'Columns' },
    { id: 'leftRail', label: 'Left rail' },
    { id: 'rightRail', label: 'Right rail' },
    { id: 'diagonal', label: 'Diagonal' },
    { id: 'diamonds', label: 'Diamonds' },
    { id: 'circles', label: 'Circles' },
    { id: 'filmstrip', label: 'Filmstrip' }
]

const sourceCandidates = item => {
    const link = typeof item === 'string' ? item : item?.link
    if (!link) return []
    if (link.startsWith('data:')) return [link]
    return [...new Set([`${getThumbUri(link)}?width=2400&format=webp`, item?.canvasUrl, link].filter(Boolean))]
}
const sourceUrl = item => sourceCandidates(item)[0]

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const pointerDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const maxPanForZoom = value => Math.max(0, (value - 1) / 2)

function gridCells(count, columns, shape) {
    const cols = Math.min(columns, count)
    const rows = Math.ceil(count / cols)
    return Array.from({ length: count }, (_, i) => ({
        x: (i % cols) / cols,
        y: Math.floor(i / cols) / rows,
        w: 1 / cols,
        h: 1 / rows,
        shape
    }))
}

function getCells(layout, count) {
    if (layout === 'grid2') return gridCells(count, 2)
    if (layout === 'grid3') return gridCells(count, 3)
    if (layout === 'grid4') return gridCells(count, 4)
    if (layout === 'rows') return Array.from({ length: count }, (_, i) => ({ x: 0, y: i / count, w: 1, h: 1 / count }))
    if (layout === 'columns') return Array.from({ length: count }, (_, i) => ({ x: i / count, y: 0, w: 1 / count, h: 1 }))
    if (layout === 'splitVertical' || layout === 'sideFeature' || layout === 'leftRail' || layout === 'rightRail') {
        if (count <= 1) return [{ x: 0, y: 0, w: 1, h: 1 }]
        const rail = layout === 'leftRail' || layout === 'rightRail'
        const primary = rail ? 0.3 : (layout === 'splitVertical' ? 0.5 : 0.62)
        const heroOnLeft = layout !== 'rightRail'
        const heroX = heroOnLeft ? 0 : 1 - primary
        const secondaryX = heroOnLeft ? primary : 0
        const secondaryWidth = 1 - primary
        return [
            { x: heroX, y: 0, w: primary, h: 1 },
            ...Array.from({ length: count - 1 }, (_, i) => ({ x: secondaryX, y: i / (count - 1), w: secondaryWidth, h: 1 / (count - 1) }))
        ]
    }
    if (layout === 'splitHorizontal' || layout === 'topFeature') {
        if (count <= 1) return [{ x: 0, y: 0, w: 1, h: 1 }]
        const primary = layout === 'topFeature' ? 0.62 : 0.5
        return [
            { x: 0, y: 0, w: 1, h: primary },
            ...Array.from({ length: count - 1 }, (_, i) => ({ x: i / (count - 1), y: primary, w: 1 / (count - 1), h: 1 - primary }))
        ]
    }
    if (layout === 'diamonds') return gridCells(count, count <= 4 ? 2 : 3, 'diamond')
    if (layout === 'circles') return gridCells(count, count <= 4 ? 2 : 3, 'circle')
    if (layout === 'diagonal') {
        if (count === 1) return [{ x: 0, y: 0, w: 1, h: 1 }]
        if (count === 2) return [
            { x: 0, y: 0, w: 1, h: 1, shape: 'triangleTop' },
            { x: 0, y: 0, w: 1, h: 1, shape: 'triangleBottom' }
        ]
        const sideCount = count - 2
        return [
            { x: 0, y: 0, w: 0.62, h: 1, shape: 'triangleTop' },
            { x: 0, y: 0, w: 0.62, h: 1, shape: 'triangleBottom' },
            ...Array.from({ length: sideCount }, (_, i) => ({ x: 0.62, y: i / sideCount, w: 0.38, h: 1 / sideCount }))
        ]
    }
    if (layout === 'feature' || layout === 'filmstrip') {
        if (count === 1) return [{ x: 0, y: 0, w: 1, h: 1 }]
        // Keep every photo large enough to inspect when a full 10-photo collage is selected.
        if (count > 5 && layout === 'feature') return gridCells(count, 3)
        const featureWidth = layout === 'feature' ? 0.62 : 0.72
        return [
            { x: 0, y: 0, w: featureWidth, h: 1 },
            ...Array.from({ length: count - 1 }, (_, i) => ({ x: featureWidth, y: i / (count - 1), w: 1 - featureWidth, h: 1 / (count - 1) }))
        ]
    }
    if (layout === 'mosaic') {
        if (count <= 2) return gridCells(count, 2)
        if (count === 3) return [
            { x: 0, y: 0, w: 0.6, h: 1 },
            { x: 0.6, y: 0, w: 0.4, h: 0.5 },
            { x: 0.6, y: 0.5, w: 0.4, h: 0.5 }
        ]
        if (count > 5) return gridCells(count, 3)
        const bottomCount = count - 2
        return [
            { x: 0, y: 0, w: 0.58, h: 0.62 },
            { x: 0.58, y: 0, w: 0.42, h: 0.62 },
            ...Array.from({ length: bottomCount }, (_, i) => ({ x: i / bottomCount, y: 0.62, w: 1 / bottomCount, h: 0.38 }))
        ]
    }
    return gridCells(count, count <= 4 ? 2 : 3)
}

function clipCell(ctx, cell, x, y, width, height, radius) {
    if (cell.shape === 'circle') {
        ctx.beginPath()
        ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2)
        ctx.closePath()
    } else if (cell.shape === 'diamond') {
        ctx.beginPath()
        ctx.moveTo(x + width / 2, y)
        ctx.lineTo(x + width, y + height / 2)
        ctx.lineTo(x + width / 2, y + height)
        ctx.lineTo(x, y + height / 2)
        ctx.closePath()
    } else if (cell.shape === 'triangleTop' || cell.shape === 'triangleBottom') {
        ctx.beginPath()
        if (cell.shape === 'triangleTop') {
            ctx.moveTo(x, y)
            ctx.lineTo(x + width, y)
            ctx.lineTo(x + width, y + height)
        } else {
            ctx.moveTo(x, y)
            ctx.lineTo(x, y + height)
            ctx.lineTo(x + width, y + height)
        }
        ctx.closePath()
    } else {
        roundedRect(ctx, x, y, width, height, radius)
    }
    ctx.clip()
}

function cssShape(shape) {
    if (shape === 'circle') return { borderRadius: '50%' }
    if (shape === 'diamond') return { clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' }
    if (shape === 'triangleTop') return { clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }
    if (shape === 'triangleBottom') return { clipPath: 'polygon(0 0, 0 100%, 100% 100%)' }
    return {}
}

function roundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + width, y, x + width, y + height, r)
    ctx.arcTo(x + width, y + height, x, y + height, r)
    ctx.arcTo(x, y + height, x, y, r)
    ctx.arcTo(x, y, x + width, y, r)
    ctx.closePath()
}

function loadImage(item) {
    const sources = sourceCandidates(item)
    return sources.reduce((attempt, url) => attempt.catch(() => new Promise((resolve, reject) => {
        const image = new Image()
        const timeout = window.setTimeout(() => {
            image.src = ''
            reject(new Error('An image took too long to load. Check the connection or replace that photo.'))
        }, 12000)
        if (!url.startsWith('data:')) image.crossOrigin = 'anonymous'
        image.onload = () => {
            window.clearTimeout(timeout)
            resolve(image)
        }
        image.onerror = () => {
            window.clearTimeout(timeout)
            reject(new Error('One of these images could not be loaded for the collage.'))
        }
        image.src = url
    })), Promise.reject(new Error('One of these images could not be loaded for the collage.')))
}

export default function CollageEditor({ images = [], onSave, onCancel, onReorder, onRemove, onSavingChange }) {
    const [layout, setLayout] = useState('mosaic')
    const [aspect, setAspect] = useState('Portrait 3:4')
    // Edge-to-edge by default so the collage canvas is fully occupied by photos.
    const [spacing, setSpacing] = useState(0)
    const [roundness, setRoundness] = useState(0)
    const [background, setBackground] = useState('#ffffff')
    const [activeIndex, setActiveIndex] = useState(0)
    const [zoom, setZoom] = useState({})
    const [position, setPosition] = useState({})
    const [status, setStatus] = useState('')
    const [previewFailures, setPreviewFailures] = useState({})
    const [previewSourceIndex, setPreviewSourceIndex] = useState({})
    const [previewLoaded, setPreviewLoaded] = useState({})
    const previewRef = useRef(null)
    const artboardRef = useRef(null)
    const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 })
    const pointersRef = useRef(new Map())
    const gestureRef = useRef(null)

    useEffect(() => () => {
        // Pointer capture is released by the browser when the editor unmounts.
        pointersRef.current.clear()
        gestureRef.current = null
    }, [])

    const ratio = aspect === 'Square' ? 1 : (aspect === '4:3' ? 4 / 3 : aspect === 'Portrait 2:3' ? 2 / 3 : aspect === 'Portrait 3:4' ? 3 / 4 : 3 / 2)
    const cells = useMemo(() => getCells(layout, images.length), [layout, images.length])
    const activeKey = images[activeIndex]?.link
    const isSaving = status === 'Building collage…'

    useEffect(() => {
        setActiveIndex(index => Math.max(0, Math.min(index, images.length - 1)))
    }, [images.length])

    useEffect(() => {
        const artboard = artboardRef.current
        if (!artboard) return undefined
        const measure = () => {
            const maxWidth = Math.max(1, artboard.clientWidth - 16)
            const maxHeight = Math.max(1, artboard.clientHeight - 16)
            const width = Math.min(maxWidth, maxHeight * ratio)
            const height = width / ratio
            setPreviewSize(current => Math.abs(current.width - width) < 1 && Math.abs(current.height - height) < 1
                ? current
                : { width, height })
        }
        const observer = new ResizeObserver(measure)
        observer.observe(artboard)
        measure()
        return () => observer.disconnect()
    }, [ratio])

    const setPhotoZoom = (key, value) => {
        const nextZoom = clamp(value, 1, 3)
        setZoom(state => ({ ...state, [key]: nextZoom }))
        setPosition(state => {
            const maxPan = maxPanForZoom(nextZoom)
            const current = state[key] || { x: 0, y: 0 }
            return { ...state, [key]: { x: clamp(current.x, -maxPan, maxPan), y: clamp(current.y, -maxPan, maxPan) } }
        })
    }

    const onPointerDown = (e, index) => {
        if (isSaving) return
        e.preventDefault()
        setActiveIndex(index)
        const key = images[index]?.link
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY, key })
        if (pointersRef.current.size === 1) {
            gestureRef.current = { mode: 'pan', pointerId: e.pointerId, key, x: e.clientX, y: e.clientY, position: position[key] || { x: 0, y: 0 } }
        } else if (pointersRef.current.size === 2) {
            const points = [...pointersRef.current.values()]
            gestureRef.current = points[0].key === points[1].key
                ? { mode: 'pinch', key, distance: pointerDistance(points[0], points[1]), zoom: zoom[key] || 1 }
                : null
        }
        e.currentTarget.setPointerCapture?.(e.pointerId)
    }

    const onPointerMove = (e) => {
        if (isSaving) return
        if (!pointersRef.current.has(e.pointerId)) return
        const previousPoint = pointersRef.current.get(e.pointerId)
        pointersRef.current.set(e.pointerId, { ...previousPoint, x: e.clientX, y: e.clientY })
        const gesture = gestureRef.current
        if (!gesture || !previewRef.current) return
        if (gesture.mode === 'pinch' && pointersRef.current.size >= 2) {
            const points = [...pointersRef.current.values()]
            const nextZoom = gesture.zoom * pointerDistance(points[0], points[1]) / Math.max(gesture.distance, 1)
            setPhotoZoom(gesture.key, nextZoom)
            return
        }
        const drag = gesture
        const keyZoom = zoom[drag.key] || 1
        const maxPan = maxPanForZoom(keyZoom)
        const cell = e.currentTarget.getBoundingClientRect()
        const next = {
            x: clamp(drag.position.x + (e.clientX - drag.x) / Math.max(cell.width, 1), -maxPan, maxPan),
            y: clamp(drag.position.y + (e.clientY - drag.y) / Math.max(cell.height, 1), -maxPan, maxPan)
        }
        setPosition(value => ({ ...value, [drag.key]: next }))
    }

    const finishPan = e => {
        pointersRef.current.delete(e.pointerId)
        const remaining = [...pointersRef.current.entries()]
        const gesture = gestureRef.current
        if (remaining.length === 1) {
            const [pointerId, point] = remaining[0]
            const key = gesture?.key || point.key
            gestureRef.current = { mode: 'pan', pointerId, key, x: point.x, y: point.y, position: position[key] || { x: 0, y: 0 } }
        } else if (!remaining.length) {
            gestureRef.current = null
        }
    }

    const onWheelZoom = (e, key) => {
        if (isSaving) return
        e.preventDefault()
        setPhotoZoom(key, (zoom[key] || 1) * (e.deltaY < 0 ? 1.08 : 1 / 1.08))
    }

    const onPreviewError = (photo, key) => {
        const nextIndex = (previewSourceIndex[key] || 0) + 1
        if (nextIndex < sourceCandidates(photo).length)
            setPreviewSourceIndex(state => ({ ...state, [key]: nextIndex }))
        else
            setPreviewFailures(state => ({ ...state, [key]: true }))
    }

    const saveCollage = async () => {
        setStatus('Building collage…')
        onSavingChange(true)
        try {
            const loaded = await Promise.all(images.map(loadImage))
            const [width, height] = ratio >= 1 ? [1200, Math.round(1200 / ratio)] : [Math.round(1200 * ratio), 1200]
            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height
            const ctx = canvas.getContext('2d')
            ctx.fillStyle = background
            ctx.fillRect(0, 0, width, height)
            const gap = spacing * (Math.min(width, height) / 480)
            const radiusPx = roundness * (Math.min(width, height) / 480)

            cells.forEach((cell, i) => {
                const x = cell.x * width + gap / 2
                const y = cell.y * height + gap / 2
                const w = Math.max(1, cell.w * width - gap)
                const h = Math.max(1, cell.h * height - gap)
                const photo = images[i]
                const image = loaded[i]
                const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * (zoom[photo.link] || 1)
                const drawWidth = image.naturalWidth * scale
                const drawHeight = image.naturalHeight * scale
                const offset = position[photo.link] || { x: 0, y: 0 }
                ctx.save()
                clipCell(ctx, cell, x, y, w, h, radiusPx)
                ctx.drawImage(image, x + (w - drawWidth) / 2 + offset.x * w, y + (h - drawHeight) / 2 + offset.y * h, drawWidth, drawHeight)
                ctx.restore()
            })

            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.94))
            if (!blob) throw new Error('Could not render the collage image.')
            await onSave(new File([blob], 'bookmark-collage.jpg', { type: 'image/jpeg' }))
        } catch (error) {
            onSavingChange(false)
            setStatus(error.name === 'SecurityError'
                ? 'A source image blocks canvas export. Replace it with an uploaded image or a URL that allows image export.'
                : (error.message || 'Could not create the collage. Try another image.'))
        }
    }

    const moveActive = (direction) => {
        const next = Math.max(0, Math.min(images.length - 1, activeIndex + direction))
        if (next === activeIndex) return
        const nextImages = [...images]
        ;[nextImages[activeIndex], nextImages[next]] = [nextImages[next], nextImages[activeIndex]]
        onReorder(nextImages)
        setActiveIndex(next)
    }

    return (
        <div className={s.editor}>
            <div className={s.toolbar}>
                <button type='button' onClick={onCancel} disabled={status === 'Building collage…'}>← Images</button>
                <strong>Collage editor</strong>
                <button type='button' className={s.saveButton} onClick={saveCollage} disabled={images.length < 2 || isSaving} aria-busy={isSaving}>{isSaving ? status : 'Save as cover'}</button>
            </div>

            <div className={s.editorBody}>
                <section className={s.canvasColumn}>
                    <div className={s.previewArea}>
                    <div className={s.previewHeading}>
                        <strong>Final cover preview</strong>
                        <span>{images.length} photos · {layouts.find(item => item.id === layout)?.label}</span>
                    </div>
                    <div className={s.artboard} ref={artboardRef}>
                        <div className={s.preview} ref={previewRef} style={{ width: previewSize.width || 1, height: previewSize.height || 1, aspectRatio: ratio, background }}>
                            {cells.map((cell, i) => {
                                const photo = images[i]
                                const link = photo?.link
                                const offset = position[link] || { x: 0, y: 0 }
                                return (
                                    <div
                                        key={`${link}-${i}`}
                                        className={`${s.cell} ${activeIndex === i ? s.activeCell : ''}`}
                                        style={{ left: `${cell.x * 100}%`, top: `${cell.y * 100}%`, width: `${cell.w * 100}%`, height: `${cell.h * 100}%`, padding: `${spacing / 2}px`, borderRadius: `${roundness}px`, ...cssShape(cell.shape) }}
                                        onPointerDown={e => onPointerDown(e, i)}
                                        onPointerMove={onPointerMove}
                                        onPointerUp={finishPan}
                                        onPointerCancel={finishPan}
                                        onWheel={e => onWheelZoom(e, link)}>
                                        {previewFailures[link] ? (
                                            <div className={s.previewMissing}>Photo {i + 1} unavailable</div>
                                        ) : (
                                            <>
                                                <img src={sourceCandidates(photo)[previewSourceIndex[link] || 0]} alt={photo.title || `Collage photo ${i + 1}`} onLoad={() => setPreviewLoaded(value => ({ ...value, [link]: true }))} onError={() => { setPreviewLoaded(value => ({ ...value, [link]: false })); onPreviewError(photo, link) }} style={{ transform: `translate(${offset.x * 100}%, ${offset.y * 100}%) scale(${zoom[link] || 1})` }} />
                                                {!previewLoaded[link] && <div className={s.previewLoading}>Loading photo {i + 1}…</div>}
                                            </>
                                        )}
                                        <span className={s.photoNumber}>{i + 1}</span>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                    </div>
                </section>

                <aside className={s.sidePanel}>
                    <div className={s.templatePanel}>
                    <strong>Layouts</strong>
                    <div className={s.templateList}>
                        {layouts.map(template => {
                            const sampleCells = getCells(template.id, Math.min(Math.max(images.length, 2), 10))
                            return (
                                <button key={template.id} type='button' disabled={isSaving} className={`${s.templateButton} ${layout === template.id ? s.templateActive : ''}`} onClick={() => setLayout(template.id)}>
                                    <span className={s.templateDiagram}>
                                        {sampleCells.map((cell, i) => <img key={i} src={sourceUrl(images[i % images.length])} alt='' style={{ left: `${cell.x * 100}%`, top: `${cell.y * 100}%`, width: `${cell.w * 100}%`, height: `${cell.h * 100}%`, ...cssShape(cell.shape) }} />)}
                                    </span>
                                    <span>{template.label}</span>
                                </button>
                            )
                        })}
                    </div>
                    </div>

                    <div className={s.photoRail}>
                        {images.map((image, i) => (
                            <div key={`${image.link}-${i}`} className={activeIndex === i ? s.activePhoto : ''}>
                                <button type='button' className={s.photoThumb} disabled={isSaving} onClick={() => setActiveIndex(i)} title={`Edit photo ${i + 1}`}>
                                    <img src={sourceUrl(image)} alt={image.title || `Photo ${i + 1}`} />
                                </button>
                                <button type='button' className={s.removePhoto} disabled={isSaving} onClick={() => onRemove(i)} aria-label={`Remove photo ${i + 1}`} title='Remove from this collage'>×</button>
                            </div>
                        ))}
                    </div>

                    <div className={s.controls}>
                <div className={s.controlRow}>
                    <label>Canvas format</label>
                    {['Portrait 2:3', 'Portrait 3:4', 'Square', '4:3', '3:2'].map(item => <button key={item} type='button' disabled={isSaving} className={aspect === item ? s.selected : ''} onClick={() => setAspect(item)}>{item}</button>)}
                </div>
                <div className={s.controlRow}>
                    <label>Background</label>
                    {['#ffffff', '#17191f', '#e8d8c3', '#d7e8f2'].map(color => <button key={color} type='button' disabled={isSaving} className={`${s.colorButton} ${background === color ? s.selectedColor : ''}`} style={{ background: color }} title={color} aria-label={`Background ${color}`} onClick={() => setBackground(color)} />)}
                </div>
                <label className={s.slider}>Spacing · {spacing}px <input disabled={isSaving} aria-label='Collage spacing' type='range' min='0' max='24' value={spacing} onChange={e => setSpacing(Number(e.target.value))} /></label>
                <label className={s.slider}>Rounded corners · {roundness}px <input disabled={isSaving} aria-label='Rounded corners' type='range' min='0' max='28' value={roundness} onChange={e => setRoundness(Number(e.target.value))} /></label>
                <div className={`${s.controlRow} ${s.zoomControl}`}>
                    <label>Photo zoom</label>
                    <button type='button' disabled={isSaving} aria-label='Zoom out' onClick={() => setPhotoZoom(activeKey, (zoom[activeKey] || 1) - 0.1)}>−</button>
                    <input disabled={isSaving} aria-label='Photo zoom' type='range' min='1' max='3' step='0.05' value={zoom[activeKey] || 1} onChange={e => setPhotoZoom(activeKey, Number(e.target.value))} />
                    <button type='button' disabled={isSaving} aria-label='Zoom in' onClick={() => setPhotoZoom(activeKey, (zoom[activeKey] || 1) + 0.1)}>+</button>
                    <span>{Math.round((zoom[activeKey] || 1) * 100)}%</span>
                </div>
                <div className={s.adjustmentGroup}>
                    <div className={`${s.controlRow} ${s.positionControl}`}>
                        <label>Fine position</label>
                        {[[0, -1, 'Up'], [-1, 0, 'Left'], [1, 0, 'Right'], [0, 1, 'Down']].map(([dx, dy, label]) => (
                            <button key={label} type='button' disabled={isSaving} aria-label={`Nudge photo ${label.toLowerCase()}`} onClick={() => {
                                const maxPan = maxPanForZoom(zoom[activeKey] || 1)
                                const current = position[activeKey] || { x: 0, y: 0 }
                                setPosition(value => ({ ...value, [activeKey]: { x: clamp(current.x + dx * 0.03, -maxPan, maxPan), y: clamp(current.y + dy * 0.03, -maxPan, maxPan) } }))
                            }}>{label}</button>
                        ))}
                    </div>
                    <div className={s.controlRow}>
                        <label>Photo order</label>
                        <button type='button' disabled={isSaving || activeIndex <= 0} onClick={() => moveActive(-1)}>← Move left</button>
                        <button type='button' disabled={isSaving || activeIndex >= images.length - 1} onClick={() => moveActive(1)}>Move right →</button>
                        <span>Photo {activeIndex + 1} of {images.length}</span>
                    </div>
                </div>
                {status && status !== 'Building collage…' && <p className={s.error} role='alert'>{status}</p>}
                        <p className={s.hint}>Drag to pan · Pinch or scroll to zoom · Select a tile, then use the controls to refine it.</p>
                    </div>
                </aside>
            </div>
        </div>
    )
}
