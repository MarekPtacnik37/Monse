-- Podoba databáze pro ukázkový web.
-- V projektu "Monse" už tabulka existuje, tam tento soubor NESPOUŠTĚJTE.
-- Slouží jako záloha pro založení nového projektu.

create table public.smeny (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  datum date not null,
  od time not null,
  "do" time not null,
  ordinace text not null,
  poznamka text
);

-- RLS nikdy nevypínat: hlídá, že každý vidí jen svoje směny.
alter table public.smeny enable row level security;

-- Nepřihlášený nesmí nic, přihlášený smí jen číst.
revoke all on public.smeny from anon, authenticated;
grant select on public.smeny to authenticated;

create policy "kazdy vidi jen svoje smeny"
  on public.smeny
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Příklad přidání směny (ID uživatele: Supabase > Authentication > Users):
-- insert into public.smeny (user_id, datum, od, "do", ordinace)
-- values ('ID-UZIVATELE', '2026-12-24', '08:00', '14:00', 'Ordinace A');
