-- Revista "Los 100 de Rafa 2026" (24 dic 2026): bucket PRIVADO para el PDF. Solo el servidor crea enlaces firmados que
-- vencen; nadie puede listar ni abrir los archivos directamente. Se puede correr más de una vez.
-- Los correos usan las tablas que ya existen: waitlist_signups (origen top100-rafa-2026) y guide_requests (fecha).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('revistas', 'revistas', false, 20971520, array['application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
