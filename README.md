# Monse: ukázkový web

Ukázkový web smyšleného zdravotnického zařízení. Zaměstnanec po přihlášení
vidí svůj rozpis směn. Všechny názvy, texty a údaje jsou vymyšlené.

## Soubory

| Soubor | K čemu je |
| --- | --- |
| `index.html` | Úvodní stránka pro veřejnost |
| `zamestnanci.html` | Rozhraní pro zaměstnance |
| `registrace.html` | Zkušební registrace pacienta |
| `objednani.html` | Zkušební žádost o termín |
| `formular.js` | Odesílání obou formulářů do databáze |
| `excel.js` | Čtení rozpisu z Excelu (.xlsx) |
| `prehled.js` | Přehled směn všech zaměstnanců |
| `nahrani.js` | Náhled a uložení směn z Excelu |
| `styles.css` | Vzhled všech stránek |
| `app.js` | Přihlášení, rozpis, noví pacienti a export |
| `config.js` | Adresa Supabase a veřejný (publishable) klíč |
| `supabase.sql` | Podoba databáze, záloha pro nový projekt |

## Zveřejnění

GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**

## Rozhraní pro zaměstnance

- **Můj rozpis**: vlastní směny po měsících a jejich export pro Excel.
- **Přehled**: měsíční rozpis všech, filtr podle budovy, oboru a skupiny. Vidí jen správce.
- **Noví pacienti**: registrace z webu, změna stavu a export. Vidí jen správce.
- **Termíny**: žádosti o termín, potvrzení dne a času nebo odmítnutí. Vidí jen správce.
- **Směny**: nahrání rozpisu z Excelu. Vidí jen správce.

Správce je ten, kdo má své ID uživatele v tabulce `spravci` v Supabase.

## Rozpis z Excelu

- Tabulka má řádek s nadpisy **Datum**, **Den** a pracoviště. Pod ním je jeden řádek na den.
- Obor je zkratka na začátku pracoviště (**PL**, **GE**), zbytek je budova.
- V buňce je příjmení a čas, například `Vzorová 7,30-14`. Dva lidé se oddělují lomítkem.
- Sloupec, který má v nadpisu „dovolené“, se bere jako nepřítomnost.
- Soubor se čte jen v prohlížeči. Uloží se směny všech jmen. Kdo nemá přiřazený účet, toho vidí jen správce v Přehledu.
- Sestry a lékaři mají vlastní soubor. Skupina se pozná z nadpisů (**Sestra…**, **Lékař…**).
- Uložení nahradí na webu jen směny dané skupiny v daném měsíci.
- Excel se skutečnými jmény do repozitáře nikdy nepatří.

## Pravidla bezpečnosti

- Do repozitáře nikdy nepatří hesla, secret ani `service_role` klíč.
- RLS u tabulky `smeny` se nesmí vypnout.
- V Supabase má být vypnuté „Allow new users to sign up“.
- Tabulky `registrace` a `zadosti` jsou jen pro smyšlené údaje. Veřejnost do nich jen zapisuje, číst je smí jen správce.
- Nepoužívat skutečné ani citlivé údaje.
