import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import FlashVoice from './FlashVoice.vue'

const startSession = vi.hoisted(() => vi.fn())

vi.mock('@elevenlabs/client', () => ({ VoiceConversation: { startSession } }))

describe('Flash voice grille', () => {
  it('starts and ends a voice session from the same control', async () => {
    const endSession = vi.fn().mockResolvedValue(undefined)
    startSession.mockResolvedValueOnce({ endSession })
    const voice = mount(FlashVoice)
    expect(voice.get('button').text()).toBe('Speak here')

    await voice.get('button').trigger('click')
    await flushPromises()
    expect(startSession).toHaveBeenCalledWith(expect.objectContaining({ connectionType: 'webrtc' }))
    expect(voice.get('button').text()).toBe('End call')
    expect(voice.find('elevenlabs-convai').exists()).toBe(false)

    await voice.get('button').trigger('click')
    await flushPromises()
    expect(endSession).toHaveBeenCalledTimes(1)
    expect(voice.get('button').text()).toBe('Speak here')
    voice.unmount()
  })

  it('closes a connection that finishes opening after the player starts a round', async () => {
    const endSession = vi.fn().mockResolvedValue(undefined)
    let connected!: (session: { endSession: typeof endSession }) => void
    startSession.mockReturnValueOnce(new Promise((resolve) => { connected = resolve }))
    const voice = mount(FlashVoice)
    await voice.get('button').trigger('click')
    await flushPromises()
    voice.unmount()

    connected({ endSession })
    await flushPromises()
    expect(endSession).toHaveBeenCalledTimes(1)
  })
})
