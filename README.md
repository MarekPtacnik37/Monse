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
| `styles.css` | Vzhled všech stránek |
| `app.js` | Přihlášení, rozpis, noví pacienti a export |
| `config.js` | Adresa Supabase a veřejný (publishable) klíč |
| `supabase.sql` | Podoba databáze, záloha pro nový projekt |

## Zveřejnění

GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**

## Rozhraní pro zaměstnance

- **Můj rozpis**: vlastní směny a jejich export pro Excel.
- **Noví pacienti**: registrace z webu, změna stavu a export. Vidí jen správce.
- **Termíny**: žádosti o termín, potvrzení dne a času nebo odmítnutí. Vidí jen správce.

Správce je ten, kdo má své ID uživatele v tabulce `spravci` v Supabase.

## Pravidla bezpečnosti

- Do repozitáře nikdy nepatří hesla, secret ani `service_role` klíč.
- RLS u tabulky `smeny` se nesmí vypnout.
- V Supabase má být vypnuté „Allow new users to sign up“.
- Tabulky `registrace` a `zadosti` jsou jen pro smyšlené údaje. Veřejnost do nich jen zapisuje, číst je smí jen správce.
- Nepoužívat skutečné ani citlivé údaje.
