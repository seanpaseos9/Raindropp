const START = '<!-- raindropp-collage-images:start -->'
const END = '<!-- raindropp-collage-images:end -->'

export function splitCollageSources(note = '') {
    const source = typeof note === 'string' ? note : ''
    const start = source.indexOf(START)
    const end = start >= 0 ? source.indexOf(END, start + START.length) : -1
    if (start < 0 || end < 0) return { mainNote: source, collageNote: '' }

    const collageNote = source.slice(start + START.length, end).replace(/^\r?\n|\r?\n$/g, '')
    const mainNote = `${source.slice(0, start)}${source.slice(end + END.length)}`.trimEnd()
    return { mainNote, collageNote }
}

export function combineCollageSources(mainNote = '', collageNote = '') {
    const cleanMain = (mainNote || '').trimEnd()
    const cleanCollage = (collageNote || '').trim()
    if (!cleanCollage) return cleanMain
    return `${cleanMain}${cleanMain ? '\n\n' : ''}${START}\n${cleanCollage}\n${END}`
}

export function extractCollageSourceUrls(collageNote = '') {
    const urls = []
    String(collageNote || '').split(/\r?\n/).forEach(line => {
        const markdown = line.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+|data:image\/[^\s)]+)\)/i)
        const raw = markdown ? markdown[1] : (line.match(/https?:\/\/[^\s<>"']+|data:image\/[^\s<>"']+/i) || [])[0]
        if (!raw) return
        const url = raw.trim().replace(/[),.;!?]+$/, '')
        if (url && !urls.includes(url)) urls.push(url)
    })
    return urls
}
