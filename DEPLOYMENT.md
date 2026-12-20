# Guía de Despliegue (Vercel + Supabase + Resend)

## 1. Base de datos en Supabase
1. Crea un proyecto en [Supabase](https://supabase.com/).
2. Abre **SQL Editor** y ejecuta el contenido de [`supabase/schema.sql`](supabase/schema.sql).
3. Ve a **Project Settings → API** y copia:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` key (secreta, **nunca** la expongas en el frontend) → `SUPABASE_SERVICE_ROLE_KEY`

## 2. Servicio de correo con Resend
1. Crea una cuenta en [Resend](https://resend.com/) y genera una API Key → `RESEND_API_KEY`.
2. Para pruebas iniciales puedes usar `CONTACT_FROM_EMAIL=Portfolio <onboarding@resend.dev>` enviando hacia el mismo correo con el que registraste Resend (`CONTACT_TO_EMAIL`).
3. En producción con dominio propio, verifica tu dominio en Resend (registros DNS `SPF` y `DKIM`) y cambia `CONTACT_FROM_EMAIL` a una dirección de tu dominio (ej. `Contacto <contacto@tudominio.com>`).

## 3. Despliegue en Vercel
1. Importa este repositorio en [Vercel](https://vercel.com/).
2. No requiere comando de build ni framework especial (sitio estático + Serverless Function en `api/contact.js`).
3. En **Project Settings → Environment Variables**, añade todas las variables definidas en [`.env.example`](.env.example).
4. Despliega y prueba enviando un mensaje desde la sección **Contacto**. Verás el registro guardado en Supabase (`contact_messages`) y recibirás el correo en `CONTACT_TO_EMAIL`.

---

## Registro de Auditoría y Decisiones Técnicas

### Hallazgos iniciales resueltos
- **Contenido y enlaces**: corregido `mailto:contact@example.com` → `mailto:jjquimal@alu.upo.es`, erratas (*Desarrollador*, *Últimos Proyectos*), enlace real a LinkedIn en contacto, año dinámico (`#current-year`), y eliminados el enlace muerto `01 — 06 / #` y las métricas placeholder (`120+` / `50K+`).
- **SEO y semántica**: `lang="es"`, metadatos `description`, Open Graph, Twitter Card, favicon SVG, consolidación a un único `<h1>` (`#main-content`) y eliminación de `onsubmit` inline.
- **Accesibilidad y contraste**: *skip link*, `aria-label` diferenciados en `<nav>` y controles con icono, `rel="noopener noreferrer"` en enlaces externos, y ajuste de contraste en modo claro (`--primary-text-light: #8a5624`, `--text-muted-light: #475569`, `--input-border-light: #64748b`).
- **Rendimiento**: imágenes convertidas a WebP (`docs/*.webp`) con fallback en `<picture>`, `fetchpriority="high"` en el retrato hero, `loading="lazy"` en proyectos y miniatura de YouTube, carga de `css/bootstrap.min.css` y eliminación de `js/bootstrap.bundle.js` sin uso.

### Decisiones de arquitectura
- **Tema claro/oscuro sin FOUC**: `<meta name="color-scheme" content="light dark">` con script síncrono inicial en `<head>`, tokens `light-dark()` + fallbacks `[data-bs-theme]`, y sincronización entre pestañas (`storage`) y sistema (`matchMedia`).
- **Validación accesible del formulario**: `:user-invalid` + fallback `WeakMap`, sincronización de `aria-invalid` y `aria-describedby` vía `data-error`, región `aria-live="polite"`, campo *honeypot* (`website`) y bloqueo del botón durante el `fetch`.
- **Backend de contacto**: Serverless Function en [`api/contact.js`](api/contact.js) con `fetch` nativo (cero dependencias externas) que valida/sanea entradas, escapa HTML, persiste en Supabase (`public.contact_messages` con RLS activado en [`supabase/schema.sql`](supabase/schema.sql)) y envía notificaciones por Resend con `reply_to` al remitente.
