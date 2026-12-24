// Přihlášení zaměstnance a zobrazení jeho rozpisu.
const prvek = (id) => document.getElementById(id);

function ukazZpravu(text, jeChyba = false) {
  prvek("zprava").textContent = text;
  prvek("zprava").className = jeChyba ? "chyba" : "";
}

function ukazPrihlaseni() {
  prvek("rozpis").hidden = true;
  prvek("sprava").hidden = true;
  prvek("zprava-export").textContent = "";
  prvek("smeny").replaceChildren();
  prvek("uzivatel").textContent = "";
  prvek("prihlaseni").hidden = false;
}

function dnesniDatum() {
  const d = new Date();
  const dvemaCislicemi = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dvemaCislicemi(d.getMonth() + 1)}-${dvemaCislicemi(d.getDate())}`;
}

function radekSmeny(smena) {
  const radek = document.createElement("tr");
  const datum = new Date(`${smena.datum}T00:00:00`).toLocaleDateString("cs-CZ", {
    weekday: "short", day: "numeric", month: "numeric", year: "numeric",
  });
  const cas = `${smena.od.slice(0, 5)}–${smena.do.slice(0, 5)}`;
  // textContent zajistí, že se text z databáze nikdy nespustí jako kód.
  for (const text of [datum, cas, smena.ordinace, smena.poznamka || ""]) {
    const bunka = document.createElement("td");
    bunka.textContent = text;
    radek.append(bunka);
  }
  if (smena.datum === dnesniDatum()) radek.className = "dnes";
  return radek;
}

async function ukazRozpis(klient, uzivatel) {
  prvek("prihlaseni").hidden = true;
  prvek("rozpis").hidden = false;
  prvek("tabulka").hidden = true;
  prvek("uzivatel").textContent = uzivatel.email;
  ukazZpravu("Načítám rozpis…");

  // Databáze díky RLS vrátí jen směny přihlášeného uživatele.
  const { data, error } = await klient
    .from("smeny")
    .select("datum, od, do, ordinace, poznamka")
    .order("datum")
    .order("od");

  if (error) {
    ukazZpravu("Rozpis se nepodařilo načíst. Zkuste stránku obnovit.", true);
    return;
  }
  prvek("smeny").replaceChildren(...data.map(radekSmeny));
  prvek("tabulka").hidden = data.length === 0;
  ukazZpravu(data.length ? "" : "Zatím nemáte žádné směny.");
}

// Tlačítko pro export vidí jen správce. Samotná data hlídá databáze (RLS).
async function ukazSpravu(klient) {
  const { data } = await klient.from("spravci").select("user_id");
  prvek("sprava").hidden = !data?.length || prvek("rozpis").hidden;
}

const SLOUPCE = {
  id: "Číslo", vytvoreno: "Odesláno", titul: "Titul", jmeno: "Jméno", prijmeni: "Příjmení",
  email: "E-mail", telefon: "Telefon", bydliste: "Adresa", datum_narozeni: "Datum narození",
  pojistovna: "Pojišťovna", ordinace: "Ordinace",
};

function bunkaCsv(hodnota) {
  let text = String(hodnota ?? "");
  // Apostrof zabrání Excelu spustit text jako vzorec.
  if (/^[\s=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function vytvorCsv(registrace) {
  const radky = registrace.map((r) => Object.keys(SLOUPCE).map((sloupec) =>
    bunkaCsv(sloupec === "vytvoreno" ? new Date(r.vytvoreno).toLocaleString("cs-CZ") : r[sloupec])
  ).join(";"));
  // Znak \uFEFF a středníky zajistí správnou češtinu a sloupce v českém Excelu.
  return "\uFEFF" + [Object.values(SLOUPCE).map(bunkaCsv).join(";"), ...radky].join("\r\n");
}

async function stahniRegistrace(klient) {
  const zprava = prvek("zprava-export");
  prvek("export").disabled = true;
  zprava.className = "";
  zprava.textContent = "Připravuji soubor…";
  const { data, error } = await klient
    .from("registrace").select(Object.keys(SLOUPCE).join(", ")).order("id");
  prvek("export").disabled = false;
  if (error) {
    zprava.className = "chyba";
    zprava.textContent = "Export se nepovedl. Zkuste to znovu.";
    return;
  }
  if (!data.length) {
    zprava.textContent = "Zatím tu nejsou žádné registrace.";
    return;
  }
  const adresa = URL.createObjectURL(new Blob([vytvorCsv(data)], { type: "text/csv;charset=utf-8" }));
  const odkaz = document.createElement("a");
  odkaz.href = adresa;
  odkaz.download = `registrace-${dnesniDatum()}.csv`;
  document.body.append(odkaz);
  odkaz.click();
  odkaz.remove();
  setTimeout(() => URL.revokeObjectURL(adresa), 60000);
  zprava.textContent = `Hotovo, počet registrací v souboru: ${data.length}.`;
}

async function start() {
  if (!window.supabase) {
    ukazZpravu("Přihlášení se nepodařilo načíst. Zkontrolujte připojení a obnovte stránku.", true);
    return;
  }
  const klient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  prvek("prihlaseni").addEventListener("submit", async (udalost) => {
    udalost.preventDefault();
    prvek("prihlasit").disabled = true;
    ukazZpravu("Přihlašuji…");
    const { data, error } = await klient.auth.signInWithPassword({
      email: prvek("email").value.trim(),
      password: prvek("heslo").value,
    });
    prvek("prihlasit").disabled = false;
    prvek("heslo").value = "";
    if (error) {
      ukazZpravu(error.code === "invalid_credentials"
        ? "Nesprávný e-mail nebo heslo."
        : "Přihlášení se nepovedlo. Zkuste to prosím později.", true);
      return;
    }
    await Promise.all([ukazRozpis(klient, data.user), ukazSpravu(klient)]);
  });

  prvek("export").addEventListener("click", () => stahniRegistrace(klient));

  prvek("odhlasit").addEventListener("click", async () => {
    // "local" odhlásí jen toto zařízení.
    const { error } = await klient.auth.signOut({ scope: "local" });
    if (error) {
      ukazZpravu("Odhlášení se nepovedlo. Zkuste to znovu.", true);
      return;
    }
    ukazPrihlaseni();
    ukazZpravu("Byli jste odhlášeni.");
  });

  // Kdo se už dříve přihlásil, uvidí rozpis rovnou.
  const { data } = await klient.auth.getSession();
  if (data.session) await Promise.all([ukazRozpis(klient, data.session.user), ukazSpravu(klient)]);
  else ukazPrihlaseni();
}

start();
