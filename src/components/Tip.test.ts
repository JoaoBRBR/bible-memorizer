import { describe, expect, it } from 'vitest'
import { useSettings } from '../store'

describe('tip views', () => {
  it('counts per game and can be reset', () => {
    const s = useSettings.getState()
    s.resetTips()
    s.bumpTip('order'); s.bumpTip('order'); s.bumpTip('type')
    expect(useSettings.getState().tipViews).toEqual({ order: 2, type: 1 })
    useSettings.getState().resetTips()
    expect(useSettings.getState().tipViews).toEqual({})
  })
})
