import s from './index.module.styl'
import React from 'react'
import t from '~t'
import getThumbUri from '~data/modules/format/thumb'

import Modal, { Header, Content } from '~co/overlay/modal'
import Button from '~co/common/button'
import Icon from '~co/common/icon'
import PickerFile from '~co/picker/file/element'
import PickerLink from '~co/picker/link'
import Preloader from '~co/common/preloader'
import CollageEditor from './collage'

export default class PickerImage extends React.Component {
    static defaultProps = {
        items: [], //[{ link }]
        collageSources: [], //[{ link }], saved in the bookmark's separate Collage images note
        carouselSources: [], //[{ link }], image links already shown in the note carousel
        selected: '', //link
        onLink: undefined, //async
        onFile: undefined, //async
        onScreenshot: undefined, //async
        onCollage: undefined, //async, receives a composed image file
        onClose: undefined
    }

    addLink = React.createRef()

    state = {
        addLink: false,
        screenshot_loading: false,
        collageMode: false,
        collageItems: [],
        editingCollage: false,
        collageLimit: false,
        collageSaving: false
    }

    onAddLinkClick = ()=>
        this.setState({ addLink: true })

    onAddLinkClose = ()=>
        this.setState({ addLink: false })

    onLink = async(link)=>{
        if (this.state.collageMode) {
            this.setState(({ collageItems }) => ({
                collageItems: collageItems.some(item => item.link === link) ? collageItems : [...collageItems, { link }]
            }))
            return
        }
        await this.props.onLink(link)
        this.props.onClose()
    }

    onFile = async(file)=>{
        if (this.state.collageMode) {
            const link = await new Promise((resolve, reject) => {
                const reader = new FileReader()
                reader.onload = () => resolve(reader.result)
                reader.onerror = reject
                reader.readAsDataURL(file)
            })
            this.setState(({ collageItems }) => ({ collageItems: [...collageItems, { link }] }))
            return
        }
        await this.props.onFile(file)
        this.props.onClose()
    }

    toggleCollageMode = () => {
        if (this.state.collageSaving) return
        this.setState(({ collageMode }) => ({
            collageMode: !collageMode,
            collageItems: collageMode ? [] : [...(this.props.collageSources || [])].slice(0, 10),
            editingCollage: false,
            addLink: false,
            collageLimit: false
        }))
    }

    toggleCollageImage = (link) => {
        this.setState(({ collageItems }) => {
            if (collageItems.some(item => item.link === link)) {
                return { collageItems: collageItems.filter(item => item.link !== link), collageLimit: false }
            }
            if (collageItems.length >= 10) return { collageLimit: true }
            return { collageItems: [...collageItems, { link }], collageLimit: false }
        })
    }

    saveCollage = async(file) => {
        try {
            await this.props.onCollage(file)
            this.props.onClose()
        } catch (error) {
            this.setState({ collageSaving: false })
            throw error
        }
    }

    deleteCoverChoice = async(link) => {
        try {
            await this.props.onDelete(link)
        } catch (error) {
            // The bookmark editor reports save failures; keep the picker open for recovery.
        }
    }

    close = () => {
        if (this.state.collageSaving) return
        this.props.onClose()
    }

    onScreenshotClick = async()=>{
        if (this.state.screenshot_loading)
            return

        this.setState({ screenshot_loading: true })
        await this.props.onScreenshot()
        this.setState({ screenshot_loading: false })

        this.props.onClose()
    }

    renderItem = ({ link })=>{
        const selected = this.state.collageItems.some(item => item.link === link)
        const src = link.startsWith('data:') ? link : `${getThumbUri(link)}?mode=crop&width=128&height=96&dpr=${window.devicePixelRatio||1}`
        return (
            <div key={link} className={s.itemWrap}>
                <button
                    type='button'
                    className={`${s.item} ${selected ? s.itemSelected : ''}`}
                    autoFocus={!this.state.collageMode && this.props.selected == link}
                    onClick={() => this.state.collageMode ? this.toggleCollageImage(link) : this.onLink(link)}>
                    <img src={src} alt='' />
                    {selected && <span className={s.check}>✓</span>}
                </button>
                {!this.state.collageMode && this.props.onDelete && (
                    <button type='button' className={s.deleteItem} aria-label='Remove this image from the cover choices' title='Remove from cover choices' onClick={event => { event.stopPropagation(); this.deleteCoverChoice(link) }}>
                        <Icon name='trash' />
                    </button>
                )}
            </div>
        )
    }

    render() {
        const { items, collageSources = [] } = this.props
        const { screenshot_loading, collageMode, collageItems, editingCollage } = this.state
        const screenshotExists = items.some(({screenshot})=>screenshot)

        return (
            <Modal onClose={this.close} closable={!this.state.collageSaving} className={collageMode ? s.collageModal : undefined}>
                <Header title={t.s('cover')} data-no-shadow className={collageMode ? s.collageHeader : undefined}>
                    <Button variant='link' title='Make a collage from image links' disabled={this.state.collageSaving} onClick={this.toggleCollageMode}>
                        {collageMode ? 'Cancel collage' : 'Collage'}
                    </Button>
                    {!collageMode && <>
                        <Button
                            ref={this.addLink}
                            variant='link'
                            title={t.s('add')+' URL…'}
                            onClick={this.onAddLinkClick}>
                            <Icon name='add' />
                        </Button>

                        <Button
                            as='label'
                            variant='link'
                            title={t.s('uploadFile')}>
                            <PickerFile onFile={this.onFile}>
                                <Icon name='upload' />
                            </PickerFile>
                        </Button>
                    </>}
                </Header>

                <Content>
                    {editingCollage ? (
                        <CollageEditor
                            images={collageItems}
                            onSave={this.saveCollage}
                            onSavingChange={collageSaving => this.setState({ collageSaving })}
                            onCancel={() => this.setState({ editingCollage: false })}
                            onReorder={collageItems => this.setState({ collageItems })}
                            onRemove={index => this.setState(({ collageItems }) => ({ collageItems: collageItems.filter((_, i) => i !== index) }))} />
                    ) : (
                    <>
                    <div className={s.items}>
                        {(collageMode ? collageSources : items).map(this.renderItem)}

                        {!screenshotExists && !collageMode ? (
                            <Button 
                                className={s.item}
                                title={t.s('clickToMakeScreenshot')}
                                onClick={this.onScreenshotClick}>
                                {screenshot_loading ? <Preloader /> : t.s('screenshot')}
                            </Button>
                        ) : null}

                        {this.state.addLink ? (
                            <PickerLink 
                                pin={this.addLink}
                                onClose={this.onAddLinkClose}
                                onLink={this.onLink} />
                        ) : null}
                    </div>
                    {collageMode && (
                        <>
                            {collageItems.length > 0 && (
                                <div className={s.selectedPreview}>
                                    <strong>Live collage preview</strong>
                                    <div className={s.previewGrid}>
                                        {collageItems.map((image, index) => (
                                            <div key={`${image.link}-${index}`}>
                                                <img src={image.link.startsWith('data:') ? image.link : `${getThumbUri(image.link)}?mode=crop&width=640&height=480`} alt={`Selected collage photo ${index + 1}`} />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <div className={s.collageFooter}>
                                <span>{collageItems.length} / 10 images selected{this.state.collageLimit ? ' · Maximum is 10' : ''}</span>
                                <Button variant='primary' disabled={collageItems.length < 2} onClick={() => this.setState({ editingCollage: true })}>Arrange collage</Button>
                            </div>
                            {collageSources.length === 0 && <p className={s.collageEmpty}>Add image URLs to the Collage images note first. Those saved links will appear here.</p>}
                        </>
                    )}
                    </>
                    )}
                </Content>
            </Modal>
        )
    }
}
