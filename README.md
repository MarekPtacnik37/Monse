# Monse: ukázkový web

Ukázkový web smyšleného zdravotnického zařízení. Zaměstnanec po přihlášení
vidí svůj rozpis směn. Všechny názvy, texty a údaje jsou vymyšlené.

## Soubory

| Soubor | K čemu je |
| --- | --- |
| `index.html` | Úvodní stránka pro veřejnost |
| `zamestnanci.html` | Přihlášení a rozpis směn |
| `styles.css` | Vzhled obou stránek |
| `app.js` | Přihlášení a načtení směn |
| `config.js` | Adresa Supabase a veřejný (publishable) klíč |
| `supabase.sql` | Podoba databáze, záloha pro nový projekt |

## Zveřejnění

GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**

## Pravidla bezpečnosti

- Do repozitáře nikdy nepatří hesla, secret ani `service_role` klíč.
- RLS u tabulky `smeny` se nesmí vypnout.
- V Supabase má být vypnuté „Allow new users to sign up“.
- Nepoužívat skutečné ani citlivé údaje.
