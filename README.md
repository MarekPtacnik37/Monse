# Monse: ukázkový web

Neoficiální ukázka webu pro Monse se smyšlenými údaji. Skutečný web je monse.cz. Zaměstnanec po přihlášení
vidí svůj rozpis směn. Všechny názvy, texty a údaje jsou vymyšlené.

## Soubory

| Soubor | K čemu je |
| --- | --- |
| `index.html` | Úvodní stránka pro veřejnost |
| `zamestnanci.html` | Oddíl Rozpis směn |
| `kalendar.html` | Oddíl Kalendář vyšetření |
| `pacienti.html` | Oddíl Pacienti |
| `registrace.html` | Zkušební registrace pacienta |
| `objednani.html` | Zkušební žádost o termín |
| `formular.js` | Odesílání obou formulářů do databáze |
| `excel.js` | Čtení rozpisu z Excelu (.xlsx) |
| `prehled.js` | Přehled směn všech zaměstnanců |
| `nahrani.js` | Náhled a uložení směn z Excelu |
| `kalendar.js` | Týdenní kalendář a schválení termínu |
| `svatky.js` | Svátky, víkendy a časy termínů (společné) |
| `uvod.js` | Karta s dnešními ordinačními hodinami |
| `fonty/` | Písma Bricolage Grotesque a Figtree (licence OFL) |
| `ikona.svg`, `ikona.png` | Ikona webu, vlastní kresba |
| `styles.css` | Vzhled všech stránek |
| `app.js` | Přihlášení, práva, záložky a export (společné) |
| `rozpis.js` | Můj rozpis |
| `pacienti.js` | Registrace a žádosti o termín |
| `config.js` | Adresa Supabase a veřejný (publishable) klíč |
| `supabase.sql` | Podoba databáze, záloha pro nový projekt |

## Zveřejnění

Web běží na https://monseweb.vercel.app. Vercel ho po každé změně ve větvi `main` sám aktualizuje.

## Oddíly pro zaměstnance

**Rozpis směn**

- **Můj rozpis**: vlastní směny po měsících.
- **Celý rozpis**: všichni, filtr podle budovy, oboru a skupiny. Vidí každý zaměstnanec.
- **Nahrát z Excelu**: jen kdo má právo `nahrava_smeny`.

**Kalendář**

- Týden po půlhodinách 8:00–16:00, bez víkendů a svátků. Vidí ho každý zaměstnanec.
- Jména a vyšetření vidí a termíny schvaluje jen kdo má právo `vidi_pacienty`, ostatní vidí „obsazeno“.
- Pacient si ve formuláři vybírá jen z volných časů. Čas je zabraný už odesláním žádosti.

**Pacienti** (jen kdo má právo `vidi_pacienty`)

- **Registrace**: noví pacienti a jejich stav.
- **Žádosti o termín**: potvrzení dne a času, nebo odmítnutí.

Práva se nastavují v Supabase v tabulce `spravci`. Zaměstnanec je ten, kdo má účet
přiřazený ke jménu z Excelu, nebo je v tabulce `spravci`.

## Rozpis z Excelu

- Tabulka má řádek s nadpisy **Datum**, **Den** a pracoviště. Pod ním je jeden řádek na den.
- Obor je zkratka na začátku pracoviště (**PL**, **GE**), zbytek je budova.
- V buňce je příjmení a čas, například `Vzorová 7,30-14`. Dva lidé se oddělují lomítkem.
- Sloupec, který má v nadpisu „dovolené“, se bere jako nepřítomnost.
- Soubor se čte jen v prohlížeči. Uloží se směny všech jmen. Kdo nemá přiřazený účet, je vidět jen v Celém rozpisu.
- Sestry a lékaři mají vlastní soubor. Skupina se pozná z nadpisů (**Sestra…**, **Lékař…**).
- Uložení nahradí na webu jen směny dané skupiny v daném měsíci.
- Excel se skutečnými jmény do repozitáře nikdy nepatří.

## Pravidla bezpečnosti

- Do repozitáře nikdy nepatří hesla, secret ani `service_role` klíč.
- RLS u tabulky `smeny` se nesmí vypnout.
- V Supabase má být vypnuté „Allow new users to sign up“.
- Tabulky `registrace` a `zadosti` jsou jen pro smyšlené údaje. Veřejnost do nich jen zapisuje, číst je smí jen ten, kdo má právo na pacienty.
- Nepoužívat skutečné ani citlivé údaje.
