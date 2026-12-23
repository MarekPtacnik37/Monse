// Přihlášení zaměstnance a zobrazení jeho rozpisu.
const prvek = (id) => document.getElementById(id);

function ukazZpravu(text, jeChyba = false) {
  prvek("zprava").textContent = text;
  prvek("zprava").className = jeChyba ? "chyba" : "";
}

function ukazPrihlaseni() {
  prvek("rozpis").hidden = true;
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
    await ukazRozpis(klient, data.user);
  });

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
  if (data.session) await ukazRozpis(klient, data.session.user);
  else ukazPrihlaseni();
}

start();
