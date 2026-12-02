import styles from './cover.module.styl'
import React from 'react'
import t from '~t'
import { captureTab } from '~target'

import Cover from '~co/bookmarks/item/cover'
import Icon from '~co/common/icon'
import ImagePicker from '~co/picker/image'
import { transformImageUrl } from './carousel/helper'
import { extractCollageSourceUrls, splitCollageSources } from './collageSources'

export default class BookmarkEditFormCover extends React.Component {
    state = {
        modal: false,
        coverRefreshKey: 0
    }

    onModalOpen = (e)=>{
        e.preventDefault()
        this.setState({ modal: true })
    }

    onCoverUpload = async(file)=>{
        await this.props.onUploadCover(file)
        this.setState({ coverRefreshKey: Date.now() })
    }

    handlers = {
        onClose: ()=>
            this.setState({ modal: false }),

        onLink: async(link)=>{
            let cleanLink = (link || '').trim()
            const match = cleanLink.match(/https?:\/\/[^\s<>"]+/i) || cleanLink.match(/data:image\/[^\s<>"]+/i)
            if (match) cleanLink = match[0]

            const transformed = transformImageUrl(cleanLink, true)
            const finalLink = transformed ? (transformed.originalUrl || transformed.url) : cleanLink

            let media = [...(this.props.item.media || [])]

            if (!media.some(item=>item.link == finalLink))
                media = [ ...media, { link: finalLink } ]

            this.props.onChange({
                cover: finalLink,
                media
            })

            // Keep the picker open until the cover has been committed. Older bookmarks
            // can otherwise close the picker before their updated cover reaches the API.
            await this.props.onSave()
        },

        onScreenshot: async()=>{
            const screenshot = await captureTab(this.props.item.link)

            if (typeof screenshot == 'string')
                await this.handlers.onLink('<screenshot>')
            else
                await this.handlers.onFile(screenshot)
        },

        onFile: async(file)=>{
            return this.onCoverUpload(file)
        },

        onCollage: async(file)=>{
            return this.onCoverUpload(file)
        },

        onDelete: async(link)=>{
            const item = this.props.item || {}
            const media = (item.media || []).filter(image => image.link !== link)
            const currentCover = transformImageUrl(item.cover || '', true)
            const deletedCover = transformImageUrl(link, true)
            const currentSource = currentCover?.originalUrl || currentCover?.url || item.cover
            const deletedSource = deletedCover?.originalUrl || deletedCover?.url || link
            const sameCover = currentSource === deletedSource
            this.props.onChange({ media, ...(sameCover ? { cover: '' } : {}) })
            await this.props.onSave()
        }
    }

    render() {
        const { item = {} } = this.props
        const { cover, link, media, lastUpdate } = item
        const { coverRefreshKey } = this.state
        const { collageNote } = splitCollageSources(item.note || '')
        const collageSources = extractCollageSourceUrls(collageNote).map(link => ({ link }))
        return (
            <div className={styles.wrap}>
                <a 
                    href=''
                    className={styles.cover}
                    title={t.s('changeIcon')}
                    onClick={this.onModalOpen}>
                    <Cover 
                        cover={cover}
                        link={link}
                        refreshKey={coverRefreshKey || lastUpdate}
                        view='list' />

                    <span className={styles.more}>
                        <Icon name='arrow' />
                    </span>
                </a>

                {this.state.modal && (
                    <ImagePicker
                        items={media}
                        collageSources={collageSources}
                        selected={cover}
                        {...this.handlers} />
                )}
            </div>
        )
    }
}
