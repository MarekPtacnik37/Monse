# Monse: ukázkový web

Ukázkový web smyšleného zdravotnického zařízení. Zaměstnanec po přihlášení
vidí svůj rozpis směn. Všechny názvy, texty a údaje jsou vymyšlené.

## Soubory

| Soubor | K čemu je |
| --- | --- |
| `index.html` | Úvodní stránka pro veřejnost |
| `zamestnanci.html` | Přihlášení a rozpis směn |
| `registrace.html` | Zkušební registrace pacienta |
| `registrace.js` | Odeslání registrace do databáze |
| `styles.css` | Vzhled všech stránek |
| `app.js` | Přihlášení a načtení směn |
| `config.js` | Adresa Supabase a veřejný (publishable) klíč |
| `supabase.sql` | Podoba databáze, záloha pro nový projekt |

## Zveřejnění

GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**

## Export registrací do Excelu

1. Supabase: **Table Editor > registrace > Export > CSV**
2. Excel: **Data > Z textu/CSV**, kódování **UTF-8**, oddělovač **čárka**

## Pravidla bezpečnosti

- Do repozitáře nikdy nepatří hesla, secret ani `service_role` klíč.
- RLS u tabulky `smeny` se nesmí vypnout.
- V Supabase má být vypnuté „Allow new users to sign up“.
- Tabulka `registrace` je jen pro smyšlené údaje. Web do ní zapisuje, ale číst ji nesmí.
- Nepoužívat skutečné ani citlivé údaje.
