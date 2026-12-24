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
-- insert into public.spravci (user_id, nahrava_smeny, vidi_pacienty) values ('ID-UZIVATELE', true, false);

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

-- Nahrávání směn z Excelu.
-- V Excelu někdy čas chybí (jen jméno) a u nepřítomnosti není nikdy.
alter table public.smeny alter column od drop not null;
alter table public.smeny alter column "do" drop not null;
create index smeny_user_datum on public.smeny (user_id, datum);

-- Sestry a lékaři se nahrávají zvlášť.
alter table public.smeny add column skupina text check (skupina in ('sestry','lekari','ostatni'));

-- Směna může patřit i člověku bez účtu, pak má jen jméno. Takovou vidí jen správce.
alter table public.smeny add column jmeno text check (char_length(jmeno) between 1 and 80);
alter table public.smeny alter column user_id drop not null;
alter table public.smeny add constraint smeny_ma_osobu check (user_id is not null or jmeno is not null);
create index smeny_datum on public.smeny (datum);

-- Které jméno v Excelu patří ke kterému účtu.
create table public.zamestnanci (
  user_id uuid primary key references auth.users (id) on delete cascade,
  jmeno text not null check (char_length(jmeno) between 1 and 80),
  skupina text not null default 'ostatni' check (skupina in ('sestry','lekari','ostatni')),
  unique (skupina, jmeno)
);
alter table public.zamestnanci enable row level security;
revoke all on public.zamestnanci from anon, authenticated;

create function public.over_spravce() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.spravci s where s.user_id = (select auth.uid())) then
    raise exception 'Jen pro spravce' using errcode = '42501';
  end if;
end;
$$;

create function public.seznam_uctu()
returns table (user_id uuid, email text, jmeno text, skupina text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.over_spravce();
  return query select u.id, u.email::text, z.jmeno, z.skupina
    from auth.users u left join public.zamestnanci z on z.user_id = u.id order by u.email;
end;
$$;

-- Směny měsíce. Se skupinou i ty bez skupiny (nahrání je nahradí), bez skupiny všechny.
create function public.smeny_mesice(p_mesic date, p_skupina text default null)
returns table (user_id uuid, jmeno text, skupina text, datum date, od time, "do" time, ordinace text, poznamka text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.over_spravce();
  return query select s.user_id, s.jmeno, s.skupina, s.datum, s.od, s."do", s.ordinace, s.poznamka
    from public.smeny s
    where s.datum >= date_trunc('month', p_mesic)::date
      and s.datum < (date_trunc('month', p_mesic) + interval '1 month')::date
      and (p_skupina is null or s.skupina = p_skupina or s.skupina is null)
    order by s.datum, s.od nulls last, s.id;
end;
$$;

-- Nahradí směny jedné skupiny v daném měsíci. Proběhne celé, nebo vůbec.
create function public.nahraj_smeny(p_mesic date, p_skupina text, p_smeny jsonb, p_prirazeni jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_od date := date_trunc('month', p_mesic)::date;
  v_do date := (date_trunc('month', p_mesic) + interval '1 month')::date;
  v_pocet integer;
begin
  perform public.over_spravce();
  if p_mesic is null or p_skupina is null or p_skupina not in ('sestry','lekari','ostatni')
     or jsonb_array_length(p_smeny) not between 1 and 3000 then
    raise exception 'Neplatne zadani' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_smeny) as x(datum date)
             where x.datum is null or x.datum < v_od or x.datum >= v_do) then
    raise exception 'Smena mimo mesic' using errcode = '22023';
  end if;

  delete from public.zamestnanci z using jsonb_to_recordset(p_prirazeni) as x(user_id uuid, jmeno text)
    where z.user_id = x.user_id or (z.skupina = p_skupina and z.jmeno = x.jmeno);
  insert into public.zamestnanci (user_id, jmeno, skupina)
    select x.user_id, x.jmeno, p_skupina from jsonb_to_recordset(p_prirazeni) as x(user_id uuid, jmeno text)
    where x.user_id is not null;

  delete from public.smeny s
    where s.datum >= v_od and s.datum < v_do and (s.skupina = p_skupina or s.skupina is null);
  insert into public.smeny (user_id, jmeno, datum, od, "do", ordinace, poznamka, skupina)
    select x.user_id, x.jmeno, x.datum, x.od, x."do", left(x.ordinace, 100), left(x.poznamka, 200), p_skupina
    from jsonb_to_recordset(p_smeny)
      as x(user_id uuid, jmeno text, datum date, od time, "do" time, ordinace text, poznamka text);
  get diagnostics v_pocet = row_count;
  return v_pocet;
end;
$$;

revoke all on function public.over_spravce() from public, anon, authenticated;
revoke all on function public.seznam_uctu() from public, anon;
revoke all on function public.smeny_mesice(date, text) from public, anon;
revoke all on function public.nahraj_smeny(date, text, jsonb, jsonb) from public, anon;
grant execute on function public.seznam_uctu() to authenticated;
grant execute on function public.smeny_mesice(date, text) to authenticated;
grant execute on function public.nahraj_smeny(date, text, jsonb, jsonb) to authenticated;

-- Zvlášť právo nahrávat směny a zvlášť právo na pacienty.
alter table public.spravci add column nahrava_smeny boolean not null default false;
alter table public.spravci add column vidi_pacienty boolean not null default false;

-- Celý rozpis vidí každý zaměstnanec: má účet přiřazený ke jménu v Excelu, nebo je správce.
create function public.moje_prava()
returns table (vidi_rozpis boolean, nahrava_smeny boolean, vidi_pacienty boolean)
language sql stable security definer set search_path = ''
as $$
  select
    exists (select 1 from public.spravci s where s.user_id = (select auth.uid()))
      or exists (select 1 from public.zamestnanci z where z.user_id = (select auth.uid())),
    exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.nahrava_smeny),
    exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.vidi_pacienty);
$$;
revoke all on function public.moje_prava() from public, anon;
grant execute on function public.moje_prava() to authenticated;

alter policy "registrace cte jen spravce" on public.registrace
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.vidi_pacienty));
alter policy "stav meni jen spravce" on public.registrace
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.vidi_pacienty))
  with check (exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.vidi_pacienty));
alter policy "zadosti cte jen spravce" on public.zadosti
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.vidi_pacienty));
alter policy "zadosti vyrizuje jen spravce" on public.zadosti
  using (exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.vidi_pacienty))
  with check (exists (select 1 from public.spravci s where s.user_id = (select auth.uid()) and s.vidi_pacienty));

-- Funkce pro nahrávání (seznam_uctu, nahraj_smeny) teď pustí jen toho, kdo smí nahrávat.
create or replace function public.over_spravce() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select p.nahrava_smeny from public.moje_prava() p) then
    raise exception 'Jen pro nahravani smen' using errcode = '42501';
  end if;
end;
$$;

-- Bez skupiny: celý měsíc pro prohlížení. Se skupinou: podklad pro nahrání.
create or replace function public.smeny_mesice(p_mesic date, p_skupina text default null)
returns table (user_id uuid, jmeno text, skupina text, datum date, od time, "do" time, ordinace text, poznamka text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_skupina is not null then
    perform public.over_spravce();
  elsif not (select p.vidi_rozpis from public.moje_prava() p) then
    raise exception 'Jen pro zamestnance' using errcode = '42501';
  end if;
  return query select case when p_skupina is not null then s.user_id end,
      s.jmeno, s.skupina, s.datum, s.od, s."do", s.ordinace, s.poznamka
    from public.smeny s
    where s.datum >= date_trunc('month', p_mesic)::date
      and s.datum < (date_trunc('month', p_mesic) + interval '1 month')::date
      and (p_skupina is null or s.skupina = p_skupina or s.skupina is null)
    order by s.datum, s.od nulls last, s.id;
end;
$$;

-- Kalendář vyšetření: půlhodinové termíny 8:00–16:00 v pracovní dny.
-- Ordinuje se od pondělí do pátku kromě českých svátků (Velikonoce počítá Gaussův algoritmus).
create function public.ordinuje_se(p_den date) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  r int := extract(year from p_den);
  a int := r % 19;
  b int := r / 100;
  c int := r % 100;
  h int := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
  l int := (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7;
  n int := h + l - 7 * ((a + 11 * h + 22 * l) / 451) + 114;
  nedele date := make_date(r, n / 31, n % 31 + 1);
begin
  return extract(isodow from p_den) < 6
    and (extract(month from p_den) * 100 + extract(day from p_den))::int
      <> all (array[101, 501, 508, 705, 706, 928, 1028, 1117, 1224, 1225, 1226])
    and p_den not in (nedele - 2, nedele + 1);
end;
$$;

create function public.je_termin(p_cas time) returns boolean
language sql immutable set search_path = ''
as $$
  select p_cas >= '08:00' and p_cas < '16:00'
    and extract(epoch from p_cas)::int % 1800 = 0;
$$;

alter table public.zadosti add column cas time;
alter table public.zadosti add column vysetreni text check (vysetreni in (
  'Preventivní prohlídka', 'Akutní potíže', 'Očkování',
  'Vyšetření trávicího ústrojí', 'Prohlídka pro zaměstnavatele'));
-- Část dne nahradil přesný čas, u starších žádostí se dopočítá.
update public.zadosti set cas = coalesce(termin_cas, case cast_dne when 'dopoledne' then '09:00' else '13:00' end::time)
  where cas is null;
alter table public.zadosti alter column cas set not null;
alter table public.zadosti alter column cast_dne drop not null;
alter table public.zadosti add constraint zadosti_prani_v_kalendari
  check (public.ordinuje_se(den) and public.je_termin(cas));
alter table public.zadosti add constraint zadosti_termin_v_kalendari
  check (stav <> 'potvrzena' or (public.ordinuje_se(termin_den) and public.je_termin(termin_cas)));

revoke insert (cast_dne) on public.zadosti from anon, authenticated;
grant insert (cas, vysetreni) on public.zadosti to anon, authenticated;
alter policy "verejnost smi jen odeslat zadost" on public.zadosti
  with check (smyslene_udaje and vysetreni is not null and den > current_date and den <= current_date + 61);

-- Jeden čas v ordinaci drží nejvýš jeden pacient, i když žádost teprve čeká na schválení.
drop index public.zadosti_obsazeny_termin;
create unique index zadosti_obsazeny_termin on public.zadosti
  (ordinace, (coalesce(termin_den, den)), (coalesce(termin_cas, cas))) where stav <> 'odmitnuta';

-- Volné časy pro formulář. Neprozradí nic o tom, kdo má zbylé časy obsazené.
create function public.volne_terminy(p_ordinace text, p_den date) returns setof time
language sql stable security definer set search_path = ''
as $$
  select c.cas from (
    select ('08:00'::time + i * interval '30 minutes')::time as cas from generate_series(0, 15) i
  ) c
  where p_den > current_date and p_den <= current_date + 61 and public.ordinuje_se(p_den)
    and not exists (
      select 1 from public.zadosti z
      where z.stav <> 'odmitnuta' and z.ordinace = p_ordinace
        and coalesce(z.termin_den, z.den) = p_den and coalesce(z.termin_cas, z.cas) = c.cas)
  order by c.cas;
$$;

-- Týden v kalendáři pro zaměstnance. Kdo nemá právo na pacienty, uvidí jen, že je čas obsazený.
create function public.kalendar(p_od date)
returns table (id bigint, ordinace text, den date, cas time, stav text,
  jmeno text, prijmeni text, vysetreni text, telefon text, email text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  prava record;
begin
  select * into prava from public.moje_prava();
  if not prava.vidi_rozpis then
    raise exception 'Jen pro zamestnance' using errcode = '42501';
  end if;
  return query select
      case when prava.vidi_pacienty then z.id end,
      z.ordinace, coalesce(z.termin_den, z.den), coalesce(z.termin_cas, z.cas), z.stav,
      case when prava.vidi_pacienty then z.jmeno end,
      case when prava.vidi_pacienty then z.prijmeni end,
      case when prava.vidi_pacienty then z.vysetreni end,
      case when prava.vidi_pacienty then z.telefon end,
      case when prava.vidi_pacienty then z.email end
    from public.zadosti z
    where z.stav <> 'odmitnuta'
      and coalesce(z.termin_den, z.den) between p_od and p_od + 6;
end;
$$;

revoke all on function public.ordinuje_se(date), public.je_termin(time),
  public.volne_terminy(text, date), public.kalendar(date) from public, anon, authenticated;
grant execute on function public.ordinuje_se(date), public.je_termin(time),
  public.volne_terminy(text, date) to anon, authenticated;
grant execute on function public.kalendar(date) to authenticated;
