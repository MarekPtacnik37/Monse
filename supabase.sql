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

-- Zkušební registrace pacientů (jen smyšlené údaje, nejvýš 200 záznamů).
-- Kontroly na začátku textu brání tomu, aby Excel spustil text jako vzorec.
create table public.registrace (
  id bigint generated always as identity primary key,
  vytvoreno timestamptz not null default now(),
  titul text check (char_length(titul) <= 20 and titul !~ '^[[:space:]=+@-]'),
  jmeno text not null check (char_length(jmeno) between 1 and 60 and jmeno !~ '^[[:space:]=+@-]'),
  prijmeni text not null check (char_length(prijmeni) between 1 and 60 and prijmeni !~ '^[[:space:]=+@-]'),
  email text not null check (char_length(email) <= 100 and email ~* '^[a-z0-9][a-z0-9._-]*@example\.com$'),
  telefon text not null check (telefon ~ '^[0-9][0-9 ]{8,14}$'),
  bydliste text not null check (char_length(bydliste) between 1 and 150 and bydliste !~ '^[[:space:]=+@-]'),
  datum_narozeni date not null check (datum_narozeni >= date '1900-01-01'),
  pojistovna text not null check (pojistovna in ('111','201','205','207','209','211','213')),
  ordinace text not null check (ordinace in ('Ordinace A','Ordinace B','Ordinace C')),
  smyslene_udaje boolean not null check (smyslene_udaje)
);

-- Veřejnost smí jen vkládat. Číst smí jen správce (viz níže).
alter table public.registrace enable row level security;
revoke all on public.registrace from anon, authenticated;
grant insert (titul, jmeno, prijmeni, email, telefon, bydliste, datum_narozeni, pojistovna, ordinace, smyslene_udaje)
  on public.registrace to anon, authenticated;

create policy "verejnost smi jen odeslat registraci"
  on public.registrace for insert to anon, authenticated
  with check (smyslene_udaje);

create function public.registrace_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.registrace) >= 200 then
    raise exception 'Ukazka je plna' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.registrace_limit() from public, anon, authenticated;

create trigger registrace_limit before insert on public.registrace
  for each row execute function public.registrace_limit();

-- Správci: jen oni smějí číst a exportovat registrace.
create table public.spravci (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.spravci enable row level security;
revoke all on public.spravci from anon, authenticated;
grant select on public.spravci to authenticated;
create policy "kazdy vidi jen svoje opravneni"
  on public.spravci for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.registrace to authenticated;
create policy "registrace cte jen spravce"
  on public.registrace for select to authenticated
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid())));

-- Přidání správce:
-- insert into public.spravci (user_id) values ('ID-UZIVATELE');

-- Stav registrace: mění ho jen správce.
alter table public.registrace
  add column stav text not null default 'nova'
  check (stav in ('nova','kontaktovan','prijat','odmitnut'));

grant update (stav) on public.registrace to authenticated;
create policy "stav meni jen spravce"
  on public.registrace for update to authenticated
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid())))
  with check (exists (select 1 from public.spravci s where s.user_id = (select auth.uid())));

-- Žádosti o termín (jen smyšlené údaje, nejvýš 200 záznamů).
create table public.zadosti (
  id bigint generated always as identity primary key,
  vytvoreno timestamptz not null default now(),
  jmeno text not null check (char_length(jmeno) between 1 and 60 and jmeno !~ '^[[:space:]=+@-]'),
  prijmeni text not null check (char_length(prijmeni) between 1 and 60 and prijmeni !~ '^[[:space:]=+@-]'),
  email text not null check (char_length(email) <= 100 and email ~* '^[a-z0-9][a-z0-9._-]*@example\.com$'),
  telefon text not null check (telefon ~ '^[0-9][0-9 ]{8,14}$'),
  ordinace text not null check (ordinace in ('Ordinace A','Ordinace B','Ordinace C')),
  den date not null check (extract(isodow from den) < 6),
  cast_dne text not null check (cast_dne in ('dopoledne','odpoledne')),
  smyslene_udaje boolean not null check (smyslene_udaje),
  stav text not null default 'nova' check (stav in ('nova','potvrzena','odmitnuta')),
  termin_den date,
  termin_cas time,
  check (stav <> 'potvrzena' or (termin_den is not null and termin_cas is not null))
);

-- V jedné ordinaci nejde potvrdit dva pacienty na stejný čas.
create unique index zadosti_obsazeny_termin
  on public.zadosti (ordinace, termin_den, termin_cas) where stav = 'potvrzena';

alter table public.zadosti enable row level security;
revoke all on public.zadosti from anon, authenticated;
grant insert (jmeno, prijmeni, email, telefon, ordinace, den, cast_dne, smyslene_udaje)
  on public.zadosti to anon, authenticated;
grant select on public.zadosti to authenticated;
grant update (stav, termin_den, termin_cas) on public.zadosti to authenticated;

create policy "verejnost smi jen odeslat zadost"
  on public.zadosti for insert to anon, authenticated
  with check (smyslene_udaje and den > current_date and den <= current_date + 61);
create policy "zadosti cte jen spravce"
  on public.zadosti for select to authenticated
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid())));
create policy "zadosti vyrizuje jen spravce"
  on public.zadosti for update to authenticated
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid())))
  with check (exists (select 1 from public.spravci s where s.user_id = (select auth.uid())));

create function public.zadosti_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.zadosti) >= 200 then
    raise exception 'Ukazka je plna' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.zadosti_limit() from public, anon, authenticated;

create trigger zadosti_limit before insert on public.zadosti
  for each row execute function public.zadosti_limit();
