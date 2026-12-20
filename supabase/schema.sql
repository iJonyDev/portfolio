-- Tabla para almacenar mensajes del formulario de contacto del portfolio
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

-- Índice para ordenar consultas por fecha en el panel de Supabase
create index if not exists idx_contact_messages_created_at
    on public.contact_messages (created_at desc);

-- Activar Row Level Security sin políticas públicas:
-- Solo el backend en Vercel (usando SUPABASE_SERVICE_ROLE_KEY) puede insertar o leer registros.
alter table public.contact_messages enable row level security;
