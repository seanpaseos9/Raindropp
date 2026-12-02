import s from './note.module.styl'
import t from '~t'
import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react'
import links from '~config/links'

import { Text, Label } from '~co/common/form'
import Icon from '~co/common/icon'
import Button from '~co/common/button'
import { Confirm } from '~co/overlay/dialog'

import NoteImageCarousel from './carousel'
import { combineCollageSources, splitCollageSources } from './collageSources'
import { 
    extractImageUrls, 
    formatMultipleImageEntries, 
    updateImageCaptionInNote, 
    updateImageRatingInNote,
    removeImageFromNote,
    replaceImageSourceInNote
} from './carousel/helper'

export default function BookmarkEditFormNote({ autoFocus, item = {}, onCommit, onChange, onSave }) {    
    const [editingRaw, setEditingRaw] = useState(autoFocus === 'note')
    const note = item.note || ''
    const { mainNote, collageNote: storedCollageNote } = useMemo(() => splitCollageSources(note), [note])
    const [collageNote, setCollageNote] = useState(storedCollageNote)

    // Always keep a ref to the latest note to avoid stale closures during rapid or sequential additions
    const noteRef = useRef(mainNote)
    const collageNoteRef = useRef(storedCollageNote)
    useEffect(() => {
        noteRef.current = mainNote
        collageNoteRef.current = storedCollageNote
        setCollageNote(storedCollageNote)
    }, [mainNote, storedCollageNote])

    // Parse image links, titles, captions, and ratings from note and attached bookmark item
    const { hasImages, images, cleanText } = useMemo(() => {
        return extractImageUrls(mainNote || '', item)
    }, [mainNote, item])

    // Auto-collapse to carousel view whenever images appear (e.g. right after upload)
    useEffect(() => {
        if (hasImages) setEditingRaw(false)
    }, [hasImages])

    const onChangeField = useCallback(e => {
        const val = e.target.value
        noteRef.current = val
        onChange({ note: combineCollageSources(val, collageNoteRef.current) })
    }, [onChange])

    const onMarkdownClick = useCallback(e => {
        e.preventDefault()
        Confirm(t.s('note'), {
            description: t.s('markdownSupported'),
            cancel: t.s('howToUse')
        }).then(ok => {
            if (!ok) window.open(links.help['add-note'])
        })
    }, [])

    const handleBlur = useCallback((e) => {
        if (onCommit) onCommit(e)
        if (onSave) onSave()
        if (hasImages) {
            setEditingRaw(false)
        }
    }, [onCommit, onSave, hasImages])

    // Save and commit note changes immediately to Redux & storage/API
    const saveNote = useCallback((newNote) => {
        noteRef.current = newNote
        onChange({ note: combineCollageSources(newNote, collageNoteRef.current) })
        if (onSave) onSave()
        if (onCommit) onCommit()
    }, [onChange, onSave, onCommit])

    // Add 1, 2, or more photos simultaneously or sequentially
    const onAddImage = useCallback((urlInput, caption = '', rating = 0) => {
        const entries = formatMultipleImageEntries(urlInput, caption, rating)
        if (!entries || !entries.length) return

        const currentNote = noteRef.current || ''
        const appended = entries.join('\n')
        const newNote = currentNote.trim() ? `${currentNote.trim()}\n${appended}` : appended
        saveNote(newNote)
    }, [saveNote])

    // Update caption of an existing image
    const onUpdateCaption = useCallback((image, newCaption) => {
        const currentNote = noteRef.current || ''
        const newNote = updateImageCaptionInNote(currentNote, image, newCaption)
        saveNote(newNote)
    }, [saveNote])

    // Update star rating of an existing image
    const onUpdateRating = useCallback((image, newRating) => {
        const currentNote = noteRef.current || ''
        const newNote = updateImageRatingInNote(currentNote, image, newRating)
        saveNote(newNote)
    }, [saveNote])

    // Replace the source image in place so a crop stays in the same carousel position.
    const onReplaceImage = useCallback((image, newUrl) => {
        const currentNote = noteRef.current || ''
        let newNote = replaceImageSourceInNote(currentNote, image, newUrl)
        const targetUrl = image.originalUrl || image.url || ''
        let updatedMedia = Array.isArray(item.media) ? item.media.map(media => {
            const link = typeof media === 'string' ? media : media?.link
            if (link !== targetUrl) return media
            return typeof media === 'string' ? newUrl : { ...media, link: newUrl }
        }) : item.media
        const mediaChanged = Array.isArray(item.media) && updatedMedia.some((media, i) => media !== item.media[i])

        if (image.source === 'Cover' && (!newNote || newNote === currentNote) && !mediaChanged) {
            onChange({ cover: newUrl })
        } else if (newNote === currentNote && !mediaChanged) {
            newNote = currentNote.trim() ? `${currentNote.trim()}\n${formatMultipleImageEntries(newUrl, image.caption || image.title || '', image.rating || 0)[0]}` : formatMultipleImageEntries(newUrl, image.caption || image.title || '', image.rating || 0)[0]
            saveNote(newNote)
            return
        } else {
            noteRef.current = newNote
            onChange({ note: combineCollageSources(newNote, collageNoteRef.current), ...(mediaChanged ? { media: updatedMedia } : {}) })
        }
        if (onSave) onSave()
        if (onCommit) onCommit()
    }, [item, onChange, onSave, onCommit, saveNote])

    // Permanently remove an image attachment from note and media
    const onDeleteImage = useCallback((image) => {
        const currentNote = noteRef.current || ''
        const newNote = removeImageFromNote(currentNote, image)
        const targetUrl = image.originalUrl || image.url || ''
        let updatedMedia = item.media || []
        if (Array.isArray(updatedMedia)) {
            updatedMedia = updatedMedia.filter(m => {
                const link = typeof m === 'string' ? m : m?.link
                return link !== targetUrl
            })
        }
        noteRef.current = newNote
        onChange({ note: combineCollageSources(newNote, collageNoteRef.current), media: updatedMedia })
        if (onSave) onSave()
        if (onCommit) onCommit()
    }, [item, onChange, onSave, onCommit])

    // Hidden file input ref for the pre-carousel (no-images) state
    const initialFileInputRef = useRef(null)

    // Handle file uploads when no carousel exists yet.
    // Each file is added individually so base64 data URLs become separate Markdown image entries
    // and are reliably detected by extractImageUrls on the next render.
    const handleInitialFileUpload = useCallback((e) => {
        const files = Array.from(e.target.files || [])
        if (!files.length) return
        files.forEach(file => {
            const reader = new FileReader()
            reader.onload = (ev) => {
                const dataUrl = ev.target?.result
                if (dataUrl) {
                    const cleanName = file.name
                        ? file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ')
                        : 'Uploaded Photo'
                    onAddImage(dataUrl, cleanName, 0)
                }
            }
            reader.readAsDataURL(file)
        })
        e.target.value = ''
    }, [onAddImage])

    const handlePromptAddImage = useCallback(() => {
        const url = window.prompt('Paste image URL(s) or Google Drive link (separate multiple with newlines or commas):')
        if (url) {
            const caption = window.prompt('Optional title or caption for the photo(s):') || ''
            onAddImage(url, caption)
        }
    }, [onAddImage])

    const onCollageNoteChange = useCallback((e) => {
        const value = e.target.value
        collageNoteRef.current = value
        setCollageNote(value)
        onChange({ note: combineCollageSources(noteRef.current, value) })
    }, [onChange])

    const onCollageNoteBlur = useCallback(() => {
        if (onSave) onSave()
        if (onCommit) onCommit()
    }, [onSave, onCommit])

    return (
        <>
            {/* Standard label to maintain Raindrop grid layout */}
            <Label>{t.s('note')}</Label>

            <div className={s.noteContainer}>
                {/* Note actions toolbar */}
                <div className={s.topBar}>
                    {hasImages ? (
                        <button
                            type='button'
                            className={s.actionBtn}
                            onClick={() => setEditingRaw(prev => !prev)}
                            title='Switch between visual carousel and raw Markdown'>
                            {editingRaw ? '🖼️ View Carousel' : '✏️ Edit Raw Note'}
                        </button>
                    ) : (
                        <>
                            {/* Hidden file input — triggers device photo picker */}
                            <input
                                ref={initialFileInputRef}
                                type='file'
                                accept='image/jpeg,image/jpg,image/png,image/webp,image/gif,image/svg+xml,image/*'
                                multiple
                                style={{ display: 'none' }}
                                onChange={handleInitialFileUpload}
                            />
                            <button
                                type='button'
                                className={s.actionBtn}
                                onClick={() => initialFileInputRef.current && initialFileInputRef.current.click()}
                                title='Upload image files from your device'>
                                📁 Upload Photo(s)
                            </button>
                            <button
                                type='button'
                                className={s.actionBtn}
                                onClick={handlePromptAddImage}
                                title='Attach image links or Google Drive photos'>
                                📷 Attach URL
                            </button>
                        </>
                    )}
                </div>

                {/* Touch-swipeable carousel with captions, star ratings, and smooth scrolling */}
                {hasImages && (
                    <NoteImageCarousel 
                        images={images} 
                        onAddImage={onAddImage}
                        onUpdateCaption={onUpdateCaption}
                        onUpdateRating={onUpdateRating}
                        onDeleteImage={onDeleteImage}
                        onReplaceImage={onReplaceImage} />
                )}

                {/* Note text field or preview */}
                {hasImages && !editingRaw ? (
                    <div 
                        className={s.cleanNoteCard}
                        onClick={() => setEditingRaw(true)}
                        title='Click to edit note text'>
                        {cleanText ? (
                            <div className={s.cleanTextContent}>{cleanText}</div>
                        ) : (
                            <span className={s.emptyCleanText}>
                                (Photos only in note — click here to add text)
                            </span>
                        )}
                        <div className={s.collapsedBanner}>
                            <span>📷 {images.length} {images.length === 1 ? 'photo' : 'photos'} in carousel</span>
                            <span className={s.inlineEditBtn}>Click to edit text</span>
                        </div>
                    </div>
                ) : (
                    <Text 
                        className={s.note}
                        type='text'
                        autoFocus={autoFocus === 'note' || editingRaw}
                        name='note'
                        value={mainNote}
                        autoSize={true}
                        multiline={true}
                        minRows={3}
                        placeholder={t.s('note')}
                        onChange={onChangeField}
                        onBlur={handleBlur}>
                        <Button 
                            className={s.button} 
                            onClick={onMarkdownClick}
                            tabIndex='-1'
                            size='small'
                            title={t.s('markdownSupported')}>
                            <Icon name='markdown' />
                        </Button>
                    </Text>
                )}

                <div className={s.collageNoteSection}>
                    <label htmlFor='bookmark-collage-image-links'>Collage images</label>
                    <p>Keep image links here for collage covers. Add one image URL per line.</p>
                    <textarea
                        id='bookmark-collage-image-links'
                        value={collageNote}
                        rows={3}
                        placeholder='https://example.com/image-one.jpg&#10;https://example.com/image-two.jpg'
                        onChange={onCollageNoteChange}
                        onBlur={onCollageNoteBlur}
                    />
                </div>
            </div>
        </>
    )
}
