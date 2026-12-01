// ─── SON1KVERSE — Envío de correo transaccional ───────────────────────────────
// Proveedor por entorno. En tests y desarrollo local se usa "console": el
// mensaje se registra (sin cuerpo ni enlaces) y no se envía nada. En producción
// se exige Resend con configuración completa.

import { config } from '../config/index.js'
import { logger } from '../lib/logger.js'
import { ProviderError } from '../core/errors.js'

export type EmailMessage = {
  to: string
  subject: string
  text: string
  html?: string
}

export class EmailConfigurationError extends Error {
  constructor(reason: string) {
    super(`Configuración de correo inválida: ${reason}`)
    this.name = 'EmailConfigurationError'
  }
}

const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const EMAIL_TIMEOUT_MS = 10_000

function assertMessage(message: EmailMessage): void {
  if (message.to.trim() === '' || !message.to.includes('@')) {
    throw new EmailConfigurationError('destinatario inválido')
  }
  if (message.subject.trim() === '') {
    throw new EmailConfigurationError('asunto vacío')
  }
}

// Se valida ANTES de tocar la red: un proveedor mal configurado nunca debe
// intentar enviar ni dejar escapar el contenido del mensaje en un error.
function assertProviderConfig(): void {
  if (config.EMAIL_PROVIDER === 'console') return

  if (config.EMAIL_PROVIDER !== 'resend') {
    throw new EmailConfigurationError('EMAIL_PROVIDER no soportado')
  }
  if ((config.EMAIL_API_KEY ?? '').trim() === '') {
    throw new EmailConfigurationError('EMAIL_API_KEY no está configurada')
  }
  if (config.EMAIL_FROM.trim() === '') {
    throw new EmailConfigurationError('EMAIL_FROM no está configurado')
  }
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  assertMessage(message)
  assertProviderConfig()

  if (config.EMAIL_PROVIDER === 'console') {
    // Nunca se registra el cuerpo: puede contener tokens de un solo uso.
    logger.info(
      { to: message.to, subject: message.subject, textLength: message.text.length },
      '[email] mensaje registrado en consola (EMAIL_PROVIDER=console)',
    )
    return
  }

  let response: Response
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.EMAIL_API_KEY ?? ''}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: config.EMAIL_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html === undefined ? {} : { html: message.html }),
      }),
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    })
  } catch (error) {
    if (error instanceof ProviderError) throw error
    const name = error instanceof Error ? error.name : ''
    const reason = name === 'TimeoutError' || name === 'AbortError'
      ? 'timeout'
      : 'fallo de red'
    throw new ProviderError('resend', reason)
  }

  if (!response.ok) {
    // No se incluye el cuerpo de la respuesta: podría reflejar el payload.
    throw new ProviderError('resend', `HTTP ${response.status}`)
  }
}
