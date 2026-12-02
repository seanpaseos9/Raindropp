import s from './view.module.styl'
import React from 'react'
import getThumbUri from '~data/modules/format/thumb'
import getScreenshotUri from '~data/modules/format/screenshot'
import getFaviconUri from '~data/modules/format/favicon'
import size from './size'
import Preloader from '~co/common/preloader'
import { transformImageUrl } from '~co/bookmarks/edit/form/carousel/helper'

//cache thumb/screenshot uri
const thumbs = {}
const getUri = (uri, mode='', domain)=>{
    if (!thumbs[uri])
        switch (mode) {
            case 'screenshot':
                thumbs[uri] = getScreenshotUri(uri)
                break

            case 'favicon':
                thumbs[uri] = domain ? getFaviconUri(domain) : getThumbUri(uri)
                break
        
            default:
                thumbs[uri] = getThumbUri(uri)
                break
        }
    return thumbs[uri]
}

//pixel density
const dpr = {
    grid: (window.devicePixelRatio||1)+1,
    masonry: (window.devicePixelRatio||1)+1,
    default: window.devicePixelRatio||1
}

//main component
export default class BookmarkItemCover extends React.PureComponent {
    static defaultProps = {
        cover:  '',
        link:   '', //required
        view:   'list',
        indicator:false
    }

    state = {
        loaded: this.props.indicator ? false : true
    }

    objectUrls = new Set()
    mounted = false

    componentDidMount() {
        this.mounted = true
    }

    componentDidUpdate(prevProps) {
        if (prevProps.cover !== this.props.cover)
            this.revokeObjectUrls()
    }

    componentWillUnmount() {
        this.mounted = false
        this.revokeObjectUrls()
    }

    revokeObjectUrls = () => {
        this.objectUrls.forEach(url => URL.revokeObjectURL(url))
        this.objectUrls.clear()
    }

    withRefreshKey = url => {
        const { refreshKey } = this.props
        const isRaindropAsset = url && /(?:^|\/\/)(?:[^/]+\.)?(?:rdl\.ink|up\.raindrop\.io)(?:\/|$)/i.test(url)
        if (!url || !refreshKey || url.startsWith('data:') || !isRaindropAsset) return url
        return `${url}${url.includes('?') ? '&' : '?'}cover_refresh=${encodeURIComponent(refreshKey)}`
    }

    onImageLoadStart = ()=>
        this.setState({ loaded: false })

    onImageLoadSuccess = ()=>
        this.setState({ loaded: true })

    onImageError = (e) => {
        const { cover } = this.props
        const img = e.target
        if (!img) return
        if ((img.currentSrc || img.src || '').includes('wsrv.nl')) img.dataset.triedWsrv = 'true'

        // A <picture><source> can keep selecting a failed optimized URL even
        // after img.src changes. Clear it before trying the original/proxies.
        img.parentElement?.querySelector('source')?.removeAttribute('srcset')

        // Older uploaded covers may resolve to the authenticated Raindrop file API.
        if (cover && !img.dataset.triedRaindropFile) {
            const direct = cover.match(/https?:\/\/[^\s<>"']+/i)?.[0] || cover
            const transformed = transformImageUrl(direct, true)
            if (transformed?.source === 'Raindrop' && transformed.url) {
                img.dataset.triedRaindropFile = 'true'
                img.dataset.triedDirect = 'true'
                const source = img.parentElement?.querySelector('source')
                source?.removeAttribute('srcset')
                let token = null
                try {
                    token = window.localStorage?.getItem('raindrop_token')
                } catch (e) {}

                if (token) {
                    fetch(transformed.url, {
                        headers: { Authorization: `Bearer ${token}` }
                    })
                    .then(response => response.ok ? response.blob() : null)
                    .then(blob => {
                        if (blob && this.mounted) {
                            const url = URL.createObjectURL(blob)
                            this.objectUrls.add(url)
                            img.src = url
                        }
                        else if (!blob) img.src = this.withRefreshKey(transformed.fallbackUrl || transformed.url)
                    })
                    .catch(() => { if (this.mounted) img.src = this.withRefreshKey(transformed.fallbackUrl || transformed.url) })
                } else {
                    img.src = this.withRefreshKey(transformed.fallbackUrl || transformed.url)
                }
                return
            }
        }

        // 1. Try raw direct cover if it was routed through rdl.ink
        if (cover && cover !== '<screenshot>' && !img.dataset.triedDirect) {
            img.dataset.triedDirect = 'true'
            let directUrl = cover
            const match = cover.match(/https?:\/\/[^\s<>"]+/i)
            if (match) directUrl = match[0]
            const transformed = transformImageUrl(directUrl, true)
            img.src = this.withRefreshKey(transformed ? transformed.url : directUrl)
            return
        }

        // 2. Try weserv image proxy
        if (cover && cover.startsWith('http') && !img.dataset.triedProxy) {
            img.dataset.triedProxy = 'true'
            const clean = cover.match(/https?:\/\/[^\s<>"]+/i)?.[0] || cover
            img.src = this.withRefreshKey(`https://images.weserv.nl/?url=${encodeURIComponent(clean)}`)
            return
        }

        // Alternate public edge for sources the first proxy cannot fetch.
        if (cover && cover.startsWith('http') && !img.dataset.triedWsrv) {
            img.dataset.triedWsrv = 'true'
            const clean = cover.match(/https?:\/\/[^\s<>\"]+/i)?.[0] || cover
            img.src = this.withRefreshKey(`https://wsrv.nl/?url=${encodeURIComponent(clean)}`)
            return
        }

        if (this.props.indicator) {
            this.onImageLoadSuccess()
        }
    }

    renderImage = ()=>{
        const { cover, view, link, domain, coverSize, indicator, refreshKey, ...etc } = this.props
        let { width, height, ar } = size(view, coverSize) //use height only for img element
        let uri

        switch(view){
            //simple always have a favicon
            case 'simple':
                if (link)
                    uri = getUri(link, 'favicon', domain)
                break

            //in other view modes we show a thumbnail or screenshot
            default:
                if (cover && cover!='<screenshot>') {
                    let cleanCover = cover
                    const match = cover.match(/https?:\/\/[^\s<>"]+/i)
                    if (match) cleanCover = match[0]
                    const transformed = transformImageUrl(cleanCover, true)
                    const isMyReadingMangaImage = /^https?:\/\/(?:[^/]+\.)?myreadingmanga\.info\//i.test(cleanCover)
                    // Keep the public upload URL as the render source so rdl.ink can make a
                    // small cover thumbnail. The private API file endpoint is not public.
                    const finalCover = isMyReadingMangaImage
                        ? `https://wsrv.nl/?url=${encodeURIComponent(cleanCover)}&w=1200&output=webp`
                        : transformed?.source === 'Raindrop'
                        ? (transformed.fallbackUrl || transformed.url)
                        : (transformed ? transformed.url : cleanCover)
                    // For data: URLs or CDN/social URLs, skip the rdl.ink proxy to avoid double-proxying
                    const isCdnUrl = (
                        finalCover.startsWith('data:') ||
                        /encrypted-tbn\d*\.gstatic\.com/i.test(finalCover) ||
                        finalCover.includes('images.weserv.nl') ||
                        finalCover.includes('wsrv.nl') ||
                        finalCover.includes('drive.google.com/thumbnail') ||
                        finalCover.includes('drive.usercontent.google.com') ||
                        finalCover.includes('googleusercontent.com') ||
                        /tse\d*\.explicit\.bing\.net/i.test(finalCover) ||
                        /cdn-men\.aznude\.com/i.test(finalCover) ||
                        /pbs\.twimg\.com|twimg\.com/i.test(finalCover) ||
                        /fbcdn\.net|scontent\./i.test(finalCover) ||
                        /imgur\.com/i.test(finalCover) ||
                        /cloudinary\.com|imagedelivery\.net/i.test(finalCover) ||
                        /pinimg\.com/i.test(finalCover) ||
                        /discordapp\.com|discordapp\.net/i.test(finalCover) ||
                        /imgbb\.com|postimg\.cc|ibb\.co/i.test(finalCover)
                    )
                    if (isCdnUrl) {
                        uri = finalCover
                    } else {
                        uri = getUri(finalCover)
                    }
                }
                else if (link)
                    uri = getUri(link, 'screenshot')
                break
        }

        let mode
        switch(view) {
            case 'grid':
            case 'masonry':
                mode = 'fillmax'
                break

            default:
                mode = 'crop'
                break
        }

        // Skip rdl.ink thumb proxy for: data: blobs, weserv proxy URLs, Google Drive CDN,
        // and any social/CDN image URL that is already a direct image host.
        // These fail when double-proxied through rdl.ink.
        const isDirectUri = uri && (
            uri.startsWith('data:') ||
            /encrypted-tbn\d*\.gstatic\.com/i.test(uri) ||
            uri.includes('images.weserv.nl') ||
            uri.includes('wsrv.nl') ||
            uri.includes('drive.google.com/thumbnail') ||
            uri.includes('drive.usercontent.google.com') ||
            uri.includes('googleusercontent.com') ||
            /tse\d*\.explicit\.bing\.net/i.test(uri) ||
            /cdn-men\.aznude\.com/i.test(uri) ||
            /pbs\.twimg\.com|twimg\.com/i.test(uri) ||
            /fbcdn\.net|scontent\./i.test(uri) ||
            /imgur\.com/i.test(uri) ||
            /cloudinary\.com/i.test(uri) ||
            /imagedelivery\.net/i.test(uri) ||
            /pinimg\.com/i.test(uri) ||
            /discordapp\.com|discordapp\.net/i.test(uri) ||
            /mangadex\.org|webtoons\.com/i.test(uri) ||
            /imgbb\.com|postimg\.cc|ibb\.co/i.test(uri)
        )
        const srcUrl = this.withRefreshKey(isDirectUri ? uri : (uri && `${uri}?mode=${mode}&fill=solid&width=${width||''}&ar=${ar||''}&dpr=${dpr[view]||dpr.default}`))
        const srcSetUrl = isDirectUri
            ? (uri ? this.withRefreshKey(uri) : undefined)
            : this.withRefreshKey(uri && `${uri}?mode=${mode}&fill=solid&format=webp&width=${width||''}&ar=${ar||''}&dpr=${dpr[view]||dpr.default}`)

        return (
            <>
                <source
                    srcSet={isDirectUri ? undefined : srcSetUrl}
                    type='image/webp' />

                <img 
                    tabIndex='-1'
                    className={s.image}
                    data-ar={ar}
                    width={width}
                    height={height}
                    alt=' '
                    referrerPolicy='no-referrer'
                    {...etc}
                    src={srcUrl}
                    loading='eager'
                    fetchpriority='high'
                    decoding='async'
                    //type='image/jpeg'
                    onLoadStart={indicator ? this.onImageLoadStart : undefined}
                    onLoad={indicator ? this.onImageLoadSuccess : undefined}
                    onError={this.onImageError} />
            </>
        )
    }

    render() {
        const { className='', view, indicator } = this.props
        const { loaded } = this.state

        return (
            <picture 
                role='img'
                className={s.wrap+' '+s[view]+' '+className}>
                {this.renderImage()}
                {!loaded && indicator && <div className={s.preloader}><Preloader /></div>}
            </picture>
        )
    }
}
