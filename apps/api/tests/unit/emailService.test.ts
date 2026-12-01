import { beforeEach, describe, expect, it, vi } from 'vitest'

const cfg = vi.hoisted(() => ({
  EMAIL_PROVIDER: 'console' as string,
  EMAIL_API_KEY: '' as string | undefined,
  EMAIL_FROM: 'SON1KVERSE <no-reply@test>',
}))

const loggerMock = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}))

vi.mock('../../src/config/index.js', () => ({ config: cfg }))
vi.mock('../../src/lib/logger.js', () => ({ logger: loggerMock }))

import { ProviderError } from '../../src/core/errors.js'
import {
  EmailConfigurationError,
  sendEmail,
} from '../../src/services/EmailService.js'

function message(text = 'contenido') {
  return { to: 'user@test.dev', subject: 'Asunto', text }
}

beforeEach(() => {
  cfg.EMAIL_PROVIDER = 'console'
  cfg.EMAIL_API_KEY = ''
  cfg.EMAIL_FROM = 'SON1KVERSE <no-reply@test>'
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('EmailService — proveedor console', () => {
  it('registra el mensaje sin cuerpo, token ni enlace y no toca la red', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const token = 'token-super-secreto'
    await sendEmail(message(`Verifica aquí: https://app.test/verify-email?token=${token}`))

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(loggerMock.info).toHaveBeenCalledTimes(1)

    const logged = JSON.stringify(loggerMock.info.mock.calls)
    expect(logged).not.toContain(token)
    expect(logged).not.toContain('verify-email')
    expect(logged).toContain('user@test.dev')
  })
})

describe('EmailService — proveedor Resend', () => {
  beforeEach(() => {
    cfg.EMAIL_PROVIDER = 'resend'
    cfg.EMAIL_API_KEY = 're_test_key'
  })

  it('envía la petición con timeout y payload controlado', async () => {
    const fetchSpy = vi.fn(async () => ({ ok: true, status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)

    await sendEmail({ ...message('hola'), html: '<p>hola</p>' })

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.signal).toBeDefined()

    const body = JSON.parse(String(init.body))
    expect(body).toMatchObject({
      from: cfg.EMAIL_FROM,
      to: ['user@test.dev'],
      subject: 'Asunto',
      text: 'hola',
      html: '<p>hola</p>',
    })
  })

  it('valida la configuración antes de intentar enviar', async () => {
    cfg.EMAIL_API_KEY = ''
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    await expect(sendEmail(message())).rejects.toBeInstanceOf(EmailConfigurationError)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('convierte una respuesta HTTP no exitosa en un error controlado', async () => {
    const fetchSpy = vi.fn(async () => ({ ok: false, status: 422 }))
    vi.stubGlobal('fetch', fetchSpy)

    await expect(sendEmail(message())).rejects.toBeInstanceOf(ProviderError)
  })

  it('convierte un timeout en un error controlado', async () => {
    const timeout = new Error('aborted')
    timeout.name = 'TimeoutError'
    vi.stubGlobal('fetch', vi.fn(async () => { throw timeout }))

    await expect(sendEmail(message())).rejects.toMatchObject({
      code: 'PROVIDER_ERROR',
      message: expect.stringContaining('timeout'),
    })
  })

  it('no registra el cuerpo del mensaje cuando el proveedor falla', async () => {
    const token = 'token-super-secreto'
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))

    await expect(
      sendEmail(message(`enlace https://app.test/reset?token=${token}`)),
    ).rejects.toBeInstanceOf(ProviderError)

    const logged = JSON.stringify([
      ...loggerMock.info.mock.calls,
      ...loggerMock.warn.mock.calls,
      ...loggerMock.error.mock.calls,
    ])
    expect(logged).not.toContain(token)
    expect(logged).not.toContain('reset?token')
  })
})

describe('EmailService — configuración inválida', () => {
  it('rechaza un proveedor no soportado sin llamar a fetch', async () => {
    cfg.EMAIL_PROVIDER = 'smtp'
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    await expect(sendEmail(message())).rejects.toBeInstanceOf(EmailConfigurationError)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('rechaza un destinatario inválido', async () => {
    await expect(
      sendEmail({ to: 'sin-arroba', subject: 'Asunto', text: 'x' }),
    ).rejects.toBeInstanceOf(EmailConfigurationError)
  })
})
