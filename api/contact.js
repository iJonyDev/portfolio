const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Escapes HTML special characters to prevent markup injection in notification emails.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Strips CR/LF characters from single-line fields to guard against header injection.
 * @param {unknown} value
 * @returns {string}
 */
function sanitizeSingleLine(value) {
    return typeof value === 'string' ? value.replace(/[\r\n]+/g, ' ').trim() : '';
}

/**
 * Normalizes and validates the contact payload.
 * @param {Record<string, unknown>} raw
 */
function validatePayload(raw) {
    const website = sanitizeSingleLine(raw?.website);
    if (website) {
        return { isSpam: true };
    }

    const name = sanitizeSingleLine(raw?.name);
    const email = sanitizeSingleLine(raw?.email).toLowerCase();
    const subject = sanitizeSingleLine(raw?.subject);
    const message = typeof raw?.message === 'string' ? raw.message.trim() : '';

    if (name.length < 2 || name.length > 120) {
        return { error: 'El nombre debe tener entre 2 y 120 caracteres.' };
    }
    if (!EMAIL_REGEX.test(email) || email.length > 180) {
        return { error: 'Introduce una dirección de correo electrónico válida.' };
    }
    if (subject.length < 3 || subject.length > 160) {
        return { error: 'El asunto debe tener entre 3 y 160 caracteres.' };
    }
    if (message.length < 10 || message.length > 3000) {
        return { error: 'El mensaje debe tener entre 10 y 3000 caracteres.' };
    }

    return {
        isSpam: false,
        data: { name, email, subject, message },
    };
}

/**
 * Reads JSON body from Vercel req.body or raw Node request stream.
 * @param {import('http').IncomingMessage & { body?: unknown }} req
 */
async function readJsonBody(req) {
    if (req.body && typeof req.body === 'object') {
        return req.body;
    }
    if (typeof req.body === 'string') {
        return JSON.parse(req.body);
    }

    const chunks = [];
    let size = 0;
    const MAX_BYTES = 32 * 1024;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BYTES) {
            throw new Error('PAYLOAD_TOO_LARGE');
        }
        chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    return raw ? JSON.parse(raw) : {};
}

/**
 * Persists a contact entry in Supabase via PostgREST using the service role key.
 */
async function saveToSupabase({ name, email, subject, message, userAgent }) {
    const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, '');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
        return { configured: false, ok: false };
    }

    const response = await fetch(`${supabaseUrl}/rest/v1/contact_messages`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            Prefer: 'return=minimal',
        },
        body: JSON.stringify({
            name,
            email,
            subject,
            message,
            user_agent: userAgent ? userAgent.slice(0, 255) : null,
        }),
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        console.error('Supabase insert error:', response.status, detail);
        return { configured: true, ok: false };
    }

    return { configured: true, ok: true };
}

/**
 * Sends a notification email through Resend API.
 */
async function sendNotificationEmail({ name, email, subject, message }) {
    const apiKey = process.env.RESEND_API_KEY;
    const toEmail = process.env.CONTACT_TO_EMAIL;
    const fromEmail = process.env.CONTACT_FROM_EMAIL || 'Portfolio <onboarding@resend.dev>';

    if (!apiKey || !toEmail) {
        return { configured: false, ok: false };
    }

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeSubject = escapeHtml(subject);
    const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');

    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            from: fromEmail,
            to: [toEmail],
            reply_to: email,
            subject: `[Portfolio] ${subject}`,
            text: `Nuevo mensaje de contacto\n\nNombre: ${name}\nCorreo: ${email}\nAsunto: ${subject}\n\nMensaje:\n${message}`,
            html: `
                <div style="font-family: Inter, Arial, sans-serif; line-height: 1.6; color: #111827;">
                    <h2 style="margin-bottom: 12px;">Nuevo mensaje desde tu Portfolio</h2>
                    <p><strong>Nombre:</strong> ${safeName}</p>
                    <p><strong>Correo:</strong> <a href="mailto:${safeEmail}">${safeEmail}</a></p>
                    <p><strong>Asunto:</strong> ${safeSubject}</p>
                    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
                    <p style="white-space: pre-wrap;">${safeMessage}</p>
                </div>
            `,
        }),
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        console.error('Resend API error:', response.status, detail);
        return { configured: true, ok: false };
    }

    return { configured: true, ok: true };
}

/**
 * Vercel Serverless Function handler for POST /api/contact.
 */
async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ error: 'Método no permitido.' });
    }

    let body;
    try {
        body = await readJsonBody(req);
    } catch (error) {
        const status = error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
        return res.status(status).json({ error: 'Cuerpo de la solicitud inválido.' });
    }

    const validation = validatePayload(body);
    if (validation.isSpam) {
        return res.status(200).json({ ok: true, message: '¡Gracias! Mensaje recibido.' });
    }
    if (validation.error) {
        return res.status(400).json({ error: validation.error });
    }

    const userAgent = sanitizeSingleLine(req.headers['user-agent']);
    const [dbResult, mailResult] = await Promise.all([
        saveToSupabase({ ...validation.data, userAgent }),
        sendNotificationEmail(validation.data),
    ]);

    if (!dbResult.configured && !mailResult.configured) {
        const missing = [
            'SUPABASE_URL',
            'SUPABASE_SERVICE_ROLE_KEY',
            'RESEND_API_KEY',
            'CONTACT_TO_EMAIL',
        ].filter((key) => !process.env[key]);
        console.error('[contact] 503 - variables de entorno ausentes:', missing.join(', '));
        return res.status(503).json({
            error: 'El servicio de contacto no está configurado todavía en el servidor.',
        });
    }

    if (!dbResult.ok && !mailResult.ok) {
        return res.status(502).json({
            error: 'No se pudo procesar tu mensaje en este momento. Inténtalo de nuevo más tarde.',
        });
    }

    return res.status(200).json({
        ok: true,
        message: '¡Gracias! He recibido tu mensaje y me pondré en contacto contigo muy pronto.',
    });
}

module.exports = handler;
module.exports.validatePayload = validatePayload;
module.exports.escapeHtml = escapeHtml;
