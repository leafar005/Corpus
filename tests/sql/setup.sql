-- Entorno efímero para los contratos SQL. No se conecta a un proyecto Supabase.
create role authenticated;
create role anon;
create role service_role bypassrls;
create role supabase_admin;
create schema auth;
create schema storage;
create schema extensions;
create schema realtime;
create table realtime.messages(extension text);
alter table realtime.messages enable row level security;
grant usage on schema realtime to authenticated;
grant select,insert on realtime.messages to authenticated;
create function realtime.topic() returns text language sql stable as $$
  select current_setting('realtime.topic', true)
$$;
create table auth.users(id uuid primary key,email text, raw_user_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users on delete cascade,created_at timestamptz default now());
create table storage.objects(id uuid, bucket_id text, name text, owner uuid,owner_id text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
create table storage.buckets(id text primary key,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
create function auth.uid() returns uuid stable language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.role() returns text stable language sql as $$ select current_user::text $$;
grant usage on schema auth,public to anon,authenticated,service_role;
alter default privileges in schema public grant select,insert,update,delete on tables to authenticated,anon;
create publication supabase_realtime;
