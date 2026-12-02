import React, { useState, useEffect, useCallback, useRef } from 'react'
import ReactDOM from 'react-dom'
import s from './lightbox.module.styl'
import StarRating from './rating'
import { formatImageNoteEntry, handleImageLoadError } from './helper'

export default function Lightbox({ images = [], initialIndex = 0, onClose, onUpdateRating, onUpdateCaption, onDeleteImage, onReplaceImage }) {
    const [index, setIndex] = useState(initialIndex)
    const [zoom, setZoom] = useState(1)
    const [offset, setOffset] = useState({ x: 0, y: 0 })
    const [isDragging, setIsDragging] = useState(false)
    const [isEditingCaption, setIsEditingCaption] = useState(false)
    const [editCaptionValue, setEditCaptionValue] = useState('')
    const [isCropping, setIsCropping] = useState(false)
    const [cropAspect, setCropAspect] = useState(1)
    const [cropZoom, setCropZoom] = useState(1)
    const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 })
    const [cropImageSize, setCropImageSize] = useState(null)
    const [cropError, setCropError] = useState('')
    const [savedCrop, setSavedCrop] = useState(null)

    const dragStartRef = useRef({ x: 0, y: 0 })
    const touchStartRef = useRef({ x: 0, y: 0, time: 0 })
    const pinchDistanceRef = useRef(null)
    const imageFrameRef = useRef(null)
    const imageRef = useRef(null)
    const cropStartRef = useRef(null)

    const total = images.length
    const current = images[index] || {}
    const cropFrameWidth = typeof window === 'undefined'
        ? 640
        : Math.min(window.innerWidth * 0.88, window.innerHeight * 0.58 * cropAspect, 960)
    const cropFrameHeight = cropFrameWidth / cropAspect
    const cropImageScale = cropImageSize
        ? Math.max(cropFrameWidth / cropImageSize.width, cropFrameHeight / cropImageSize.height)
        : 1

    useEffect(() => {
        setIsCropping(false)
        setCropZoom(1)
        setCropOffset({ x: 0, y: 0 })
        setCropImageSize(null)
        setCropError('')
    }, [index])

    const cropPointerDown = (e) => {
        if (!isCropping || !imageFrameRef.current || e.target.closest('button')) return
        e.preventDefault()
        e.stopPropagation()
        cropStartRef.current = { x: e.clientX, y: e.clientY, offset: cropOffset }
        e.currentTarget.setPointerCapture?.(e.pointerId)
    }

    const cropPointerMove = (e) => {
        if (!isCropping || !cropStartRef.current || !imageFrameRef.current || !imageRef.current) return
        const frame = imageFrameRef.current.getBoundingClientRect()
        const source = imageRef.current
        const coverScale = Math.max(frame.width / source.naturalWidth, frame.height / source.naturalHeight)
        const maxX = Math.max(0, (source.naturalWidth * coverScale * cropZoom - frame.width) / 2)
        const maxY = Math.max(0, (source.naturalHeight * coverScale * cropZoom - frame.height) / 2)
        const start = cropStartRef.current
        setCropOffset({
            x: Math.max(-maxX, Math.min(maxX, start.offset.x + e.clientX - start.x)),
            y: Math.max(-maxY, Math.min(maxY, start.offset.y + e.clientY - start.y))
        })
    }

    const cropPointerUp = (e) => {
        if (cropStartRef.current) e.stopPropagation()
        cropStartRef.current = null
    }

    const saveCrop = async () => {
        const image = imageRef.current
        const frame = imageFrameRef.current
        if (!image || !frame || !image.naturalWidth) {
            setCropError('Wait for the photo to finish loading, then try again.')
            return
        }
        try {
            const sourceImage = new Image()
            sourceImage.crossOrigin = 'anonymous'
            await new Promise((resolve, reject) => {
                sourceImage.onload = resolve
                sourceImage.onerror = reject
                sourceImage.src = image.currentSrc || image.src
            })
            const canvas = document.createElement('canvas')
            const coverScale = Math.max(frame.clientWidth / sourceImage.naturalWidth, frame.clientHeight / sourceImage.naturalHeight)
            const visibleWidth = frame.clientWidth / (coverScale * cropZoom)
            const visibleHeight = frame.clientHeight / (coverScale * cropZoom)
            const sourceX = Math.max(0, Math.min(sourceImage.naturalWidth - visibleWidth, (sourceImage.naturalWidth - visibleWidth) / 2 - cropOffset.x / (coverScale * cropZoom)))
            const sourceY = Math.max(0, Math.min(sourceImage.naturalHeight - visibleHeight, (sourceImage.naturalHeight - visibleHeight) / 2 - cropOffset.y / (coverScale * cropZoom)))
            // Upscale small crops for cleaner display while avoiding extreme canvas sizes.
            const outputScale = Math.min(2, 2400 / Math.max(visibleWidth, visibleHeight))
            canvas.width = Math.max(1, Math.round(visibleWidth * outputScale))
            canvas.height = Math.max(1, Math.round(visibleHeight * outputScale))
            const context = canvas.getContext('2d')
            context.imageSmoothingQuality = 'high'
            context.drawImage(sourceImage, sourceX, sourceY, visibleWidth, visibleHeight, 0, 0, canvas.width, canvas.height)
            const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
            if (!onReplaceImage) throw new Error('Image saving is unavailable.')
            const oldUrl = current.originalUrl || current.url
            onReplaceImage(current, dataUrl)
            setSavedCrop({ oldUrl, newUrl: dataUrl, image: current })
            setIsCropping(false)
            setCropError('')
        } catch (error) {
            setCropError('This image could not be cropped. The source may block image editing.')
        }
    }

    const undoCrop = (e) => {
        e.stopPropagation()
        if (!savedCrop || !onReplaceImage) return
        onReplaceImage({
            ...savedCrop.image,
            originalUrl: savedCrop.newUrl,
            url: savedCrop.newUrl,
            rawMatch: savedCrop.image.rawMatch ? formatImageNoteEntry(savedCrop.newUrl, savedCrop.image.caption || savedCrop.image.title || '', savedCrop.image.rating || 0) : ''
        }, savedCrop.oldUrl)
        setSavedCrop(null)
    }

    // Reset zoom and caption editing when switching images
    useEffect(() => {
        setZoom(1)
        setOffset({ x: 0, y: 0 })
        setIsEditingCaption(false)
    }, [index])

    const goPrev = useCallback((e) => {
        if (e) e.stopPropagation()
        setIndex(i => (i > 0 ? i - 1 : total - 1))
    }, [total])

    const goNext = useCallback((e) => {
        if (e) e.stopPropagation()
        setIndex(i => (i < total - 1 ? i + 1 : 0))
    }, [total])

    const zoomIn = useCallback((e) => {
        if (e) e.stopPropagation()
        setZoom(z => Math.min(3, +(z + 0.5).toFixed(1)))
    }, [])

    const zoomOut = useCallback((e) => {
        if (e) e.stopPropagation()
        setZoom(z => {
            const next = Math.max(1, +(z - 0.5).toFixed(1))
            if (next === 1) setOffset({ x: 0, y: 0 })
            return next
        })
    }, [])

    const resetZoom = useCallback((e) => {
        if (e) e.stopPropagation()
        setZoom(1)
        setOffset({ x: 0, y: 0 })
    }, [])

    // Keyboard navigation
    useEffect(() => {
        const onKeyDown = (e) => {
            if (isEditingCaption) {
                if (e.key === 'Escape') setIsEditingCaption(false)
                return
            }
            if (e.key === 'Escape') {
                onClose()
            } else if (e.key === 'ArrowLeft') {
                goPrev()
            } else if (e.key === 'ArrowRight') {
                goNext()
            } else if (e.key === '+' || e.key === '=') {
                zoomIn()
            } else if (e.key === '-') {
                zoomOut()
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [onClose, goPrev, goNext, zoomIn, zoomOut, isEditingCaption])

    // Touch events for mobile pinch-to-zoom and swiping left/right
    const onTouchStart = (e) => {
        if (isCropping) return
        if (e.touches.length === 2) {
            // Prevent whole-page zooming on mobile
            if (e.cancelable) e.preventDefault()
            const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            )
            pinchDistanceRef.current = { dist, initialZoom: zoom }
            return
        }

        if (e.touches.length === 1) {
            touchStartRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
                time: Date.now()
            }
            if (zoom > 1) {
                dragStartRef.current = {
                    x: e.touches[0].clientX - offset.x,
                    y: e.touches[0].clientY - offset.y
                }
            }
        }
    }

    const onTouchMove = (e) => {
        if (isCropping) return
        // Pinch-to-zoom scaling
        if (e.touches.length === 2 && pinchDistanceRef.current) {
            if (e.cancelable) e.preventDefault()
            const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            )
            const factor = dist / (pinchDistanceRef.current.dist || 1)
            const nextZoom = Math.min(3.5, Math.max(1, +(pinchDistanceRef.current.initialZoom * factor).toFixed(2)))
            setZoom(nextZoom)
            return
        }

        // Dragging when zoomed
        if (zoom > 1 && e.touches.length === 1) {
            setOffset({
                x: e.touches[0].clientX - dragStartRef.current.x,
                y: e.touches[0].clientY - dragStartRef.current.y
            })
        }
    }

    const onTouchEnd = (e) => {
        if (isCropping) return
        if (pinchDistanceRef.current) {
            pinchDistanceRef.current = null
            if (zoom <= 1) setOffset({ x: 0, y: 0 })
            return
        }

        if (zoom === 1 && e.changedTouches.length === 1) {
            const deltaX = e.changedTouches[0].clientX - touchStartRef.current.x
            const deltaY = e.changedTouches[0].clientY - touchStartRef.current.y
            const deltaTime = Date.now() - touchStartRef.current.time

            if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) && deltaTime < 400) {
                if (deltaX < 0) {
                    goNext()
                } else {
                    goPrev()
                }
            } else if (deltaY > 100 && Math.abs(deltaY) > Math.abs(deltaX) * 1.5) {
                onClose()
            }
        }
    }

    // Mouse drag for zoomed image
    const onMouseDown = (e) => {
        if (zoom > 1) {
            e.preventDefault()
            setIsDragging(true)
            dragStartRef.current = {
                x: e.clientX - offset.x,
                y: e.clientY - offset.y
            }
        }
    }

    const onMouseMove = (e) => {
        if (isDragging && zoom > 1) {
            setOffset({
                x: e.clientX - dragStartRef.current.x,
                y: e.clientY - dragStartRef.current.y
            })
        }
    }

    const onMouseUp = () => {
        setIsDragging(false)
    }

    // Double click to toggle zoom
    const onDoubleClick = (e) => {
        e.stopPropagation()
        if (zoom > 1) {
            resetZoom()
        } else {
            setZoom(2)
        }
    }

    const handleSaveCaption = (e) => {
        if (e) {
            e.preventDefault()
            e.stopPropagation()
        }
        if (onUpdateCaption) {
            onUpdateCaption(current, editCaptionValue.trim())
        }
        setIsEditingCaption(false)
    }

    if (typeof document === 'undefined') return null

    return ReactDOM.createPortal(
        <div 
            className={s.overlay} 
            onClick={onClose}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}>
            
            {/* Top Bar */}
            <div className={s.topbar} onClick={e => e.stopPropagation()}>
                <div className={s.titleArea}>
                    <span className={s.counter}>{index + 1} / {total}</span>
                    
                    {!isEditingCaption ? (
                        <>
                            <span 
                                className={s.alt} 
                                title={current.caption || current.title || current.url}>
                                {current.caption ? `“${current.caption}”` : (current.title || current.source || 'Photo')}
                            </span>
                            {onUpdateCaption && (
                                <button
                                    type='button'
                                    className={s.inlineEditBtn}
                                    onClick={() => {
                                        setEditCaptionValue(current.caption || '')
                                        setIsEditingCaption(true)
                                    }}
                                    title='Edit caption or title'>
                                    ✏️
                                </button>
                            )}
                        </>
                    ) : (
                        <form className={s.lightboxCaptionForm} onSubmit={handleSaveCaption}>
                            <input
                                type='text'
                                autoFocus
                                value={editCaptionValue}
                                onChange={e => setEditCaptionValue(e.target.value)}
                                placeholder='Photo title or caption...'
                            />
                            <button type='submit' className={s.captionSaveBtn}>Save</button>
                            <button type='button' className={s.captionCancelBtn} onClick={() => setIsEditingCaption(false)}>✕</button>
                        </form>
                    )}

                    {/* Star Rating in Lightbox Header */}
                    <div style={{ marginLeft: '10px' }}>
                        <StarRating
                            rating={current.rating || 0}
                            size='small'
                            showText={true}
                            onChange={(score) => onUpdateRating && onUpdateRating(current, score)}
                        />
                    </div>
                </div>

                <div className={s.actions}>
                    {onReplaceImage && !isCropping && (
                        <button type='button' className={s.toolButton} onClick={(e) => { e.stopPropagation(); setZoom(1); setOffset({ x: 0, y: 0 }); setCropZoom(1); setCropOffset({ x: 0, y: 0 }); setCropAspect(1); setCropError(''); setIsCropping(true) }} title='Crop this photo'>✂️ Crop</button>
                    )}
                    {savedCrop && <button type='button' className={s.toolButton} onClick={undoCrop} title='Restore the photo from before the crop'>↶ Undo</button>}
                    {onDeleteImage && (
                        <button
                            type='button'
                            className={s.toolButton}
                            onClick={(e) => {
                                e.stopPropagation()
                                if (window.confirm('Delete this photo attachment? (🗑️)')) {
                                    onDeleteImage(current)
                                    if (total <= 1) {
                                        onClose()
                                    } else {
                                        goNext()
                                    }
                                }
                            }}
                            title='Delete photo (🗑️)'
                            style={{ color: '#ff3b30' }}>
                            🗑️ Delete
                        </button>
                    )}
                    <a
                        href={current.originalUrl || current.url}
                        target='_blank'
                        rel='noreferrer'
                        className={s.toolButton}
                        title='Open original in new tab'>
                        ↗ Open Original
                    </a>
                    <button
                        type='button'
                        className={s.closeButton}
                        onClick={onClose}
                        title='Close (Esc)'>
                        ✕
                    </button>
                </div>
            </div>

            {/* Main Stage */}
            <div 
                className={s.body} 
                onClick={e => {
                    if (e.target === e.currentTarget && zoom === 1) onClose()
                }}>
                {total > 1 && (
                    <button
                        type='button'
                        className={s.navPrev}
                        onClick={goPrev}
                        title='Previous Image'>
                        ‹
                    </button>
                )}

                <div className={s.stage} onMouseDown={!isCropping ? onMouseDown : undefined} onDoubleClick={!isCropping ? onDoubleClick : undefined}>
                    {isCropping ? (
                        <div
                            className={s.cropViewport}
                            ref={imageFrameRef}
                            style={{ aspectRatio: cropAspect, width: cropFrameWidth }}
                            onClick={e => e.stopPropagation()}
                            onPointerDown={cropPointerDown}
                            onPointerMove={cropPointerMove}
                            onPointerUp={cropPointerUp}
                            onPointerCancel={cropPointerUp}>
                            <img
                                key={current.url}
                                src={current.url}
                                alt={current.caption || current.title || 'Photo crop preview'}
                                className={s.cropImage}
                                ref={imageRef}
                                referrerPolicy='no-referrer'
                                style={cropImageSize ? {
                                    width: cropImageSize.width * cropImageScale,
                                    height: cropImageSize.height * cropImageScale,
                                    transform: `translate3d(calc(-50% + ${cropOffset.x}px), calc(-50% + ${cropOffset.y}px), 0) scale(${cropZoom})`
                                } : {
                                    transform: `translate3d(-50%, -50%, 0) scale(${cropZoom})`
                                }}
                                onLoad={e => {
                                    const { naturalWidth, naturalHeight } = e.currentTarget
                                    if (naturalWidth && naturalHeight) setCropImageSize({ width: naturalWidth, height: naturalHeight })
                                }}
                                onError={(e) => handleImageLoadError(e, current)}
                            />
                            <div className={s.cropGuides} aria-hidden='true'><span /><span /></div>
                        </div>
                    ) : (
                        <div className={s.imageFrame} ref={imageFrameRef}>
                            <img
                                key={current.url}
                                src={current.url}
                                alt={current.caption || current.title || 'Note Image'}
                                className={s.image}
                                ref={imageRef}
                                referrerPolicy='no-referrer'
                                style={{
                                    transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
                                    cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in'
                                }}
                                onError={(e) => handleImageLoadError(e, current)}
                            />
                        </div>
                    )}
                </div>

                {total > 1 && (
                    <button
                        type='button'
                        className={s.navNext}
                        onClick={goNext}
                        title='Next Image'>
                        ›
                    </button>
                )}
            </div>

            {/* Bottom Controls */}
            <div className={s.bottombar} onClick={e => e.stopPropagation()}>
                {isCropping ? (
                    <>
                        <div className={s.cropOptions}>
                            <span className={s.cropHint}>Move photo inside the frame</span>
                            {[['Square', 1], ['4:3', 4 / 3], ['16:9', 16 / 9], ['Original', (imageRef.current?.naturalWidth || 1) / (imageRef.current?.naturalHeight || 1)]].map(([label, ratio]) => (
                                <button key={label} type='button' className={`${s.toolButton} ${Math.abs(cropAspect - ratio) < 0.01 ? s.cropOptionActive : ''}`} onClick={() => { setCropAspect(ratio); setCropOffset({ x: 0, y: 0 }) }}>{label}</button>
                            ))}
                            <label className={s.cropZoomControl}>Zoom <input type='range' min='1' max='4' step='0.05' value={cropZoom} onChange={e => setCropZoom(Number(e.target.value))} /> {Math.round(cropZoom * 100)}%</label>
                        </div>
                        {cropError && <span className={s.cropError}>{cropError}</span>}
                        <button type='button' className={s.toolButton} onClick={saveCrop}>Save crop</button>
                        <button type='button' className={s.toolButton} onClick={() => { setIsCropping(false); setCropError('') }}>Cancel</button>
                    </>
                ) : (
                <>
                <button
                    type='button'
                    className={s.toolButton}
                    onClick={zoomOut}
                    disabled={zoom <= 1}
                    title='Zoom Out (-)'>
                    −
                </button>
                <span className={s.zoomBadge}>{Math.round(zoom * 100)}%</span>
                <button
                    type='button'
                    className={s.toolButton}
                    onClick={zoomIn}
                    disabled={zoom >= 3}
                    title='Zoom In (+)'>
                    +
                </button>
                {zoom > 1 && (
                    <button
                        type='button'
                        className={s.toolButton}
                        onClick={resetZoom}
                        title='Reset Zoom'>
                        Reset
                    </button>
                )}
                {/* Interactive Star Rating in Bottombar */}
                <div style={{ marginLeft: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', opacity: 0.8 }}>Rate:</span>
                    <StarRating
                        rating={current.rating || 0}
                        size='medium'
                        showText={true}
                        onChange={(score) => onUpdateRating && onUpdateRating(current, score)}
                    />
                </div>
                </>
                )}
            </div>
        </div>,
        document.body
    )
}
