import s from './index.module.styl'
import React from 'react'
import { connect } from 'react-redux'
import { makeCollection } from '~data/selectors/collections'
import { makeStatus } from '~data/selectors/bookmarks'

import Header, { Title as TitleWrap } from '~co/common/header'
import Icon from './icon'
import Title from './title'
import Open from './open'
import More from './more'
import Sort from './sort'
import ReadFilter from './readFilter'
import RatingFilter from './ratingFilter'
import View from './view'
import Export from '../../export/button'

class BookmarksHeader extends React.Component {
    static defaultProps = {
        spaceId: 0,
        compact: false,
    }

    render() {
        let { status } = this.props

        return (
            <Header 
                className={s.header}
                data-solid
                data-is-header>
                <Icon {...this.props} />

                <TitleWrap className={s.collectionTitle}>
                    <Title {...this.props} />
                </TitleWrap>

                <div className={s.actions}>
                    <Open
                        className={s.open}
                        {...this.props} />
                    <ReadFilter {...this.props} />
                    <RatingFilter {...this.props} />
                    <Sort {...this.props} />
                    <View {...this.props} />
                    {status.main == 'loaded' ? <Export {...this.props} /> : null}
                    <More {...this.props} />
                </div>
            </Header>
        )
    }
}

export default connect(
	() => {
        const getCollection = makeCollection()
        const getStatus = makeStatus()
    
        return (state, { spaceId })=>({
            collection: getCollection(state, spaceId),
            status: getStatus(state, spaceId),
        })
    }
)(BookmarksHeader)
