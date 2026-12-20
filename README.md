# Portfolio — Jonathan Quishpe

**Visión Técnica · Acción Comercial**

Portfolio profesional de Jonathan Quishpe: Arquitectura, Desarrollo y Negocio. Proyecto web con tema claro/oscuro dinámico, formulario de contacto con backend serverless, validación accesible y persistencia en Supabase.

## Stack

| Capa | Tecnología |
|---|---|
| **Frontend** | HTML5, CSS3 (Bootstrap 5), JavaScript vanilla |
| **Backend** | Vercel Serverless Function (`api/contact.js`) |
| **Base de datos** | Supabase (PostgreSQL + PostgREST) |
| **Email** | Resend API |
| **Hosting** | [Vercel](https://vercel.com) |

## Funcionalidades

- **Tema claro/oscuro** sin FOUC, respeta preferencia del sistema y se sincroniza entre pestañas.
- **Navegación activa**: tracking visual de la sección visible vía `IntersectionObserver`.
- **Formulario de contacto**: validación accesible (`:user-invalid` + fallback), honeypot anti-spam, anuncio por `aria-live`, envío asíncrono con feedback visual.
- **Rendimiento**: imágenes en WebP con `<picture>`, `loading="lazy"`, fonts con `preconnect`.
- **SEO & metadatos**: `lang="es"`, Open Graph, Twitter Card, favicon SVG inline.
- **Accesibilidad**: skip link, `aria-label`, contraste cuidado, roles semánticos.

## Estructura

```
.
├── index.html          # Página principal
├── index.css           # Estilos personalizados
├── index.js            # Lógica interactiva
├── api/contact.js      # Serverless Function (POST /api/contact)
├── css/bootstrap.min.css
├── js/bootstrap.min.js
├── docs/               # Assets de proyecto y documentación
│   ├── DEPLOYMENT.md   # Guía de despliegue completo
│   └── *.webp / *.jpg  # Imágenes optimizadas
├── supabase/schema.sql # Esquema BD (tabla contact_messages)
├── .env.example        # Variables de entorno requeridas
├── vercel.json         # Configuración de despliegue
├── .mcp.json           # Configuración MCP (Nexo Palace)
└── .commandcode/       # Herramientas Command Code
```

## Despliegue

Ver [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) para instrucciones completas de configuración con Supabase, Resend y Vercel.

Resumen rápido:

1. Crea proyecto en **Supabase**, ejecuta [`supabase/schema.sql`](supabase/schema.sql).
2. Obtén `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` desde Project Settings → API.
3. Crea cuenta en **Resend**, genera una API Key.
4. Duplica `.env.example` a `.env.local` y añade tus valores.
5. Importa este repositorio en **Vercel**, configura las variables de entorno y despliega.

## Uso local

Este es un sitio estático que no requiere build ni dependencias externas para el frontend. Simplemente abre `index.html` en un navegador. La funcionalidad del formulario de contacto requiere las variables de entorno configuradas en Vercel o un servidor local que proxye `api/contact.js`.

## Herramientas del proyecto

- **Nexo-Palace**: memoria de proyecto activa (índice híbrido semántico + léxico, grafo de trazabilidad). Registrado como servidor MCP vía Nexo-Palace.
- **Command Code**: arnés de desarrollo con tools de MCP integradas.

## Licencia

MIT
