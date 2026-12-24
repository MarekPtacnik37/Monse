# Monse: ukázkový web

Ukázkový web smyšleného zdravotnického zařízení. Zaměstnanec po přihlášení
vidí svůj rozpis směn. Všechny názvy, texty a údaje jsou vymyšlené.

## Soubory

| Soubor | K čemu je |
| --- | --- |
| `index.html` | Úvodní stránka pro veřejnost |
| `zamestnanci.html` | Rozhraní pro zaměstnance |
| `registrace.html` | Zkušební registrace pacienta |
| `registrace.js` | Odeslání registrace do databáze |
| `styles.css` | Vzhled všech stránek |
| `app.js` | Přihlášení, rozpis, noví pacienti a export |
| `config.js` | Adresa Supabase a veřejný (publishable) klíč |
| `supabase.sql` | Podoba databáze, záloha pro nový projekt |

## Zveřejnění

GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**

## Rozhraní pro zaměstnance

- **Můj rozpis**: vlastní směny a jejich export pro Excel.
- **Noví pacienti**: registrace z webu, změna stavu a export. Vidí jen správce.

Správce je ten, kdo má své ID uživatele v tabulce `spravci` v Supabase.

## Pravidla bezpečnosti

- Do repozitáře nikdy nepatří hesla, secret ani `service_role` klíč.
- RLS u tabulky `smeny` se nesmí vypnout.
- V Supabase má být vypnuté „Allow new users to sign up“.
- Tabulka `registrace` je jen pro smyšlené údaje. Veřejnost do ní jen zapisuje, číst ji smí jen správce.
- Nepoužívat skutečné ani citlivé údaje.
