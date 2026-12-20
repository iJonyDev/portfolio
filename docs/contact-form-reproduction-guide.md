# Guía de Reproducción — Formulario de Contacto

Esta guía documenta la implementación completa del formulario de contacto para reproducirla en cualquier proyecto similar.

## Resumen del flujo

```
Formulario frontend (index.html) 
  → Validación client-side (index.js) 
    → fetch POST /api/contact 
      → Serverless Function (api/contact.js) 
        ├── Supabase INSERT (persistencia)
        └── Resend send email (notificación)
```

---

## 1. Estructura HTML del formulario

Coloca el siguiente `HTML` en tu página:

```html
<form id="contact-form" action="/api/contact" method="POST" novalidate
      aria-labelledby="contact-form-title"
      class="contact-form bg-background p-4 p-xl-5 rounded-4 shadow-sm border border-card position-relative">
    <h3 id="contact-form-title" class="fs-4 fw-bold mb-4">Envíame un mensaje</h3>

    <!-- Honeypot anti-spam -->
    <div class="hp-field" aria-hidden="true">
        <label for="website">Sitio web</label>
        <input type="text" id="website" name="website" tabindex="-1" autocomplete="off">
    </div>

    <div class="row g-3">
        <div class="col-12 col-md-6">
            <label for="name" class="form-label text-muted small fw-bold">Nombre completo <span class="text-primary">*</span></label>
            <input type="text" class="form-control" id="name" name="name" required minlength="2" maxlength="120" autocomplete="name" enterkeyhint="next" placeholder="Ej. María García" data-error="name-error">
            <div id="name-error" class="error-msg"><span role="img" aria-label="Error">⚠</span><span>Introduce tu nombre (mínimo 2 caracteres).</span></div>
        </div>

        <div class="col-12 col-md-6">
            <label for="email" class="form-label text-muted small fw-bold">Correo Electrónico <span class="text-primary">*</span></label>
            <input type="email" class="form-control" id="email" name="email" required maxlength="180" autocomplete="email" inputmode="email" enterkeyhint="next" autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="ejemplo@correo.com" data-error="email-error">
            <div id="email-error" class="error-msg"><span role="img" aria-label="Error">⚠</span><span>Introduce un correo válido con el formato nombre@dominio.com.</span></div>
        </div>

        <div class="col-12">
            <label for="subject" class="form-label text-muted small fw-bold">Asunto <span class="text-primary">*</span></label>
            <input type="text" class="form-control" id="subject" name="subject" required minlength="3" maxlength="160" enterkeyhint="next" placeholder="¿En qué te puedo ayudar?" data-error="subject-error">
            <div id="subject-error" class="error-msg"><span role="img" aria-label="Error">⚠</span><span>Indica un asunto (mínimo 3 caracteres).</span></div>
        </div>

        <div class="col-12">
            <label for="message" class="form-label text-muted small fw-bold">Mensaje <span class="text-primary">*</span></label>
            <textarea class="form-control" id="message" name="message" rows="4" required minlength="10" maxlength="3000" enterkeyhint="send" placeholder="Describe los detalles de tu consulta..." data-error="message-error"></textarea>
            <div id="message-error" class="error-msg"><span role="img" aria-label="Error">⚠</span><span>Escribe un mensaje de al menos 10 caracteres.</span></div>
        </div>

        <div class="col-12">
            <div id="form-status" class="form-status" role="status" aria-live="polite" hidden></div>
        </div>

        <div class="col-12 mt-3 text-end">
            <button type="submit" id="contact-submit" class="btn btn-primary text-dark fw-bold px-5 py-2 rounded-3 w-100 w-md-auto shadow d-inline-flex align-items-center justify-content-center gap-2" style="min-height: 48px;">
                <span class="submit-label">Enviar Mensaje</span>
                <i class="bi bi-send-fill" aria-hidden="true"></i>
            </button>
        </div>
    </div>
</form>
```

### Elementos clave

| Elemento | Propósito |
|---|---|
| **Honeypot** (`#website`) | Campo oculto (`tabindex="-1"`). Los bots lo completan y se descarta el envío. Los humanos reales nunca lo ven. |
| **`novalidate`** | Desactiva la validación nativa del navegador para usar nuestra lógica JS personalizada. |
| **`data-error`** | Cada `<input>` tiene un atributo que referencia su div de error. Se usa para vincular `aria-describedby`. |
| **`aria-live="polite"`** | El cuadro de estado anuncia cambios al lector de pantalla sin interrumpir. |
| **`enterkeyhint`** | Mejora UX móvil: `next` en campos intermedios, `send` en el textarea. |

---

## 2. Lógica de validación JavaScript

Copia esta función e invócala desde `DOMContentLoaded`:

```javascript
/**
 * Inicializa validación accesible y envío asíncrono del formulario de contacto.
 */
function initContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;

    const statusBox = document.getElementById('form-status');
    const submitBtn = document.getElementById('contact-submit');
    const submitLabel = submitBtn?.querySelector('.submit-label');
    const controls = [...form.querySelectorAll('input:not([name="website"]), textarea')];
    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');

    // Región silenciosa para anuncios por screen reader.
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);

    let announceTimer;
    let announcedField;
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const dirtyFallback = new WeakMap();

    // --- Helpers internos ---
    const linkError = (el, shown) => {
        const errorId = el.dataset.error;
        if (!errorId) return;
        const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== errorId);
        if (shown) ids.push(errorId);
        el.setAttribute('aria-describedby', ids.length ? ids.join(' ') : '');
    };

    const spokenText = node => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll('[aria-hidden]').forEach(n => n.remove());
        copy.querySelectorAll('[role="img"][aria-label]').forEach(n => n.replaceWith(`${n.getAttribute('aria-label')}: `));
        return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = el => {
        const error = document.getElementById(el.dataset.error);
        if (!error) return;
        const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
        clearTimeout(announceTimer);
        announcer.textContent = '';
        announcedField = el;
        announceTimer = setTimeout(() => announcer.textContent = label + spokenText(error), 500);
    };

    const isControlInvalid = el => supportsUserInvalid ? el.matches(':user-invalid') : !el.validity.valid && Boolean(dirtyFallback.get(el)?.hasBlurred);

    const syncAria = (el, shouldAnnounce = false) => {
        if (!controls.includes(el)) return;
        if (!supportsUserInvalid) {
            const state = dirtyFallback.get(el);
            if (state?.hasBlurred) {
                el.classList.toggle('user-invalid-fallback', !el.validity.valid);
                el.classList.toggle('user-valid-fallback', el.validity.valid);
            }
        }
        const invalid = isControlInvalid(el);
        if (invalid) {
            if (shouldAnnounce && !announced.has(el)) { announceError(el); announced.add(el); }
            el.setAttribute('aria-invalid', 'true');
            linkError(el, true);
            flagged.add(el);
        } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
            el.setAttribute('aria-invalid', 'false');
            linkError(el, false);
            flagged.delete(el);
            announced.delete(el);
            if (announcedField === el) { clearTimeout(announceTimer); announcer.textContent = ''; }
        }
    };

    // --- Handlers ---
    form.addEventListener('blur', event => {
        if (!controls.includes(event.target)) return;
        if (!supportsUserInvalid) dirtyFallback.set(event.target, Object.assign(dirtyFallback.get(event.target) || {}, { hasBlurred: true }));
        syncAria(event.target, true);
    }, true);

    form.addEventListener('input', event => {
        if (!controls.includes(event.target)) return;
        if (!supportsUserInvalid) dirtyFallback.set(event.target, Object.assign(dirtyFallback.get(event.target) || {}, { hasInteracted: true }));
        if (event.target.hasAttribute('aria-invalid')) syncAria(event.target, false);
    });

    form.addEventListener('invalid', event => {
        if (!controls.includes(event.target)) return;
        if (!supportsUserInvalid) dirtyFallback.set(event.target, { hasInteracted: true, hasBlurred: true });
        announced.add(event.target);
        syncAria(event.target, false);
    }, true);

    form.addEventListener('reset', () => setTimeout(() => controls.forEach(el => { dirtyFallback.delete(el); syncAria(el, false); })));

    form.addEventListener('submit', async event => {
        event.preventDefault();
        controls.forEach(el => { if (typeof el.value === 'string') el.value = el.value.trim(); });

        if (!form.checkValidity()) {
            const firstInvalid = controls.find(el => !el.validity.valid);
            controls.forEach(el => {
                if (!el.validity.valid) {
                    if (!supportsUserInvalid) dirtyFallback.set(el, { hasInteracted: true, hasBlurred: true });
                    announced.add(el);
                    syncAria(el, false);
                }
            });
            firstInvalid?.focus();
            return;
        }

        const formData = new FormData(form);
        const payload = {
            name: String(formData.get('name') || ''),
            email: String(formData.get('email') || ''),
            subject: String(formData.get('subject') || ''),
            message: String(formData.get('message') || ''),
            website: String(formData.get('website') || ''),
        };

        if (submitBtn) submitBtn.disabled = true;
        if (submitLabel) submitLabel.textContent = 'Enviando...';

        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(payload),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || 'No se pudo enviar el mensaje.');
            form.reset();
            setStatus('success', result.message || '¡Gracias! Me pondré en contacto contigo pronto.');
        } catch (error) {
            setStatus('error', error.message || 'Error al enviar. Prueba por correo directo.');
        } finally {
            if (submitBtn) submitBtn.disabled = false;
            if (submitLabel) submitLabel.textContent = 'Enviar Mensaje';
        }
    });
}
```

### Decisiones técnicas

| Decisión | Motivo |
|---|---|
| **`:user-invalid` + fallback** | Firefox no soporta `:user-invalid`. Usamos un `WeakMap` para trackear manualmente si el usuario interactuó/blurreó. |
| **`announceError` con debounce** | Evita que el lector de pantalla lea mensajes duplicados al blurrear múltiples campos. |
| **`dirtyFallback`** | Solo muestra errores tras interacción real, no al cargar la página. |
| **`entrykeyhint`** | `next` en campos intermedios mueve al siguiente campo; `send` envía el formulario. Mejora UX en móvil. |

---

## 3. Serverless Function (`api/contact.js`)

La función acepta `POST /api/contact` y ejecuta dos operaciones en paralelo:

```javascript
// api/contact.js - Estructura principal
async function handler(req, res) {
    // 1. Leer y parsear cuerpo JSON
    const body = await readJsonBody(req);

    // 2. Validar honeypot anti-spam
    const validation = validatePayload(body);
    if (validation.isSpam) return res.status(200).json({ ok: true, message: 'Recibido.' });
    if (validation.error) return res.status(400).json({ error: validation.error });

    // 3. Ejecutar persistencia + email en paralelo
    const [dbResult, mailResult] = await Promise.all([
        saveToSupabase(validation.data),
        sendNotificationEmail(validation.data),
    ]);

    // 4. Respuesta según éxito
    if (!dbResult.ok && !mailResult.ok) return res.status(502).json({ error: 'Error temporal.' });
    return res.status(200).json({ ok: true, message: 'Recibido.' });
}
```

### Validaciones del payload

| Campo | Regla |
|---|---|
| `website` (honeypot) | Si tiene valor → spam ignorado (silencioso) |
| `name` | 2–120 chars, single-line (sin `\r\n`) |
| `email` | Regex `[^\s@]+@[^\s@]+\.[^\s@]{2,}`, min 5 chars |
| `subject` | 3–160 chars, single-line |
| `message` | 10–3000 chars |

### Sanitización y escape

- **Single-line**: `value.replace(/[\r\n]+/g, ' ')` previene header injection en emails SMTP.
- **Escape HTML**: `&`, `<`, `>`, `"`, `'` → entidades antes de construir el email HTML.

---

## 4. Base de datos (Supabase)

Ejecuta este SQL en el SQL Editor de Supabase:

```sql
create table if not exists public.contact_messages (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(name) between 2 and 120),
    email text not null check (char_length(email) between 5 and 180),
    subject text not null check (char_length(subject) between 3 and 160),
    message text not null check (char_length(message) between 10 and 3000),
    user_agent text,
    status text not null default 'new' check (status in ('new', 'read', 'archived')),
    created_at timestamptz not null default now()
);

create index if not exists idx_contact_messages_created_at on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;

-- ⚠️ IMPORTANTE: Sin políticas, el service_role no puede insert.
-- Grant manual necesario cuando RLS está activo sin políticas públicas:
GRANT INSERT ON public.contact_messages TO service_role;
```

### Nota sobre permisos

Con RLS activado y **sin políticas públicas**, el `service_role` key requiere privilegios explícitos via `GRANT`. La consola de Supabase suele crear políticas automáticas; si no las generaste, ejecuta el `GRANT` manualmente.

---

## 5. Variables de entorno necesarias

| Variable | Origen | Obligatorio |
|---|---|---|
| `SUPABASE_URL` | Project Settings → API → Project URL | Sí (persistencia) |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → Service Role Key | Sí (persistencia) |
| `RESEND_API_KEY` | resend.com → API Keys | Sí (notificación) |
| `CONTACT_FROM_EMAIL` | Tú mismo (formato `Portfolio <email>`) | No (default: `onboarding@resend.dev`) |
| `CONTACT_TO_EMAIL` | Tu email personal | Sí (notificación) |

---

## 6. Verificación end-to-end

1. Abre la página y navega hasta la sección **Contacto**.
2. Completa el formulario con valores válidos.
3. Verifica visualmente: botón se deshabilita, muestra "Enviando...", luego aparece mensaje de éxito verde.
4. Revisa la tabla `public.contact_messages` en Supabase Dashboard → Table Editor → debería aparecer un registro nuevo.
5. Revisa tu bandeja de entrada: llegó el email de notificación con los datos del formulario.
6. Envía un mensaje con `website` no vacío → debería completar con éxito (spam capturado).

---

## 7. Posibles errores y resolución

| Error | Causa | Solución |
|---|---|---|
| `403 permission denied for table` | RLS activo sin GRANT al service_role | Ejecutar `GRANT INSERT ON public.contact_messages TO service_role;` en Supabase |
| `503 servicio no configurado` | Faltan variables de entorno en Vercel | Añadir todas las vars en Project Settings → Environment Variables |
| `502 error procesar mensaje` | Fallaron ambas operaciones (DB + email) | Verificar que Supabase URL/key y Resend API key son correctas |
| Error de CORS | Frontend y backend en dominios distintos | En Vercel, asegurar que la función serverless está en el mismo proyecto |
| Spam recibido a pesar de honeypot | Bot avanzados omiten honeypots | Complementar con reCAPTCHA o Cloudflare Turnstile |
