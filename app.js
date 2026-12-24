// Společný základ oddílů pro zaměstnance: přihlášení, práva, záložky a export.
// Kdo smí co vidět a měnit, hlídá databáze (RLS), ne tento soubor.
const prvek = (id) => document.getElementById(id);

let klient;
// Každá záložka se sem přihlásí ze svého souboru: { id, pravo, nacti, vymaz }.
const sekce = [];

// ---------- Pomocné funkce ----------

function ukazZpravu(id, text, jeChyba = false) {
  prvek(id).textContent = text;
  prvek(id).className = jeChyba ? "chyba" : "";
}

// textContent zajistí, že se text z databáze nikdy nespustí jako kód.
function novyPrvek(znacka, text = "") {
  const novy = document.createElement(znacka);
  novy.textContent = text;
  return novy;
}

function dnesniDatum() {
  const d = new Date();
  const dvemaCislicemi = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dvemaCislicemi(d.getMonth() + 1)}-${dvemaCislicemi(d.getDate())}`;
}

const ceskeDatum = (datum, moznosti) =>
  new Date(`${datum}T00:00:00`).toLocaleDateString("cs-CZ", moznosti);
const ceskyCas = (okamzik) =>
  new Date(okamzik).toLocaleString("cs-CZ", { dateStyle: "medium", timeStyle: "short" });

// ---------- Export pro Excel ----------

function bunkaCsv(hodnota) {
  let text = String(hodnota ?? "");
  // Apostrof zabrání Excelu spustit text jako vzorec.
  if (/^[\s=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function stahniCsv(nazev, sloupce, radky) {
  const obsah = [Object.values(sloupce), ...radky.map((r) => Object.keys(sloupce).map((s) => r[s]))]
    .map((radek) => radek.map(bunkaCsv).join(";")).join("\r\n");
  // Znak \uFEFF a středníky zajistí správnou češtinu a sloupce v českém Excelu.
  const adresa = URL.createObjectURL(new Blob(["\uFEFF" + obsah], { type: "text/csv;charset=utf-8" }));
  const odkaz = document.createElement("a");
  odkaz.href = adresa;
  odkaz.download = `${nazev}.csv`;
  document.body.append(odkaz);
  odkaz.click();
  odkaz.remove();
  setTimeout(() => URL.revokeObjectURL(adresa), 60000);
}

// V Excelu čas někdy chybí, u nepřítomnosti není nikdy.
const casSmeny = (s) => (s.od ? `${s.od.slice(0, 5)}–${s.do.slice(0, 5)}` : "");

// ---------- Přihlášení, práva a záložky ----------

function otevriZalozku(id) {
  for (const s of sekce) {
    prvek(s.id).hidden = s.id !== id;
    prvek(`zalozka-${s.id}`).setAttribute("aria-selected", String(s.id === id));
  }
}

function ukazPrihlaseni() {
  prvek("rozhrani").hidden = prvek("ucet").hidden = prvek("odkaz-kalendar").hidden = prvek("odkaz-pacienti").hidden = true;
  prvek("uzivatel").textContent = "";
  for (const s of sekce) {
    s.vymaz();
    prvek(s.id).hidden = prvek(`zalozka-${s.id}`).hidden = true;
  }
  prvek("prihlaseni").hidden = false;
}

async function ukazRozhrani(uzivatel) {
  prvek("prihlaseni").hidden = true;
  prvek("ucet").hidden = false;
  prvek("uzivatel").textContent = uzivatel.email;
  ukazZpravu("zprava", "Načítám…");
  const { data, error } = await klient.rpc("moje_prava").single();
  if (prvek("ucet").hidden) return;
  if (error) {
    ukazZpravu("zprava", "Oprávnění se nepodařilo načíst. Zkuste stránku obnovit.", true);
    return;
  }
  prvek("odkaz-kalendar").hidden = !data.vidi_rozpis;
  prvek("odkaz-pacienti").hidden = !data.vidi_pacienty;
  const dostupne = sekce.filter((s) => !s.pravo || data[s.pravo]);
  if (!dostupne.length) {
    ukazZpravu("zprava", "K tomuto oddílu nemáte přístup.", true);
    return;
  }
  ukazZpravu("zprava", "");
  for (const s of dostupne) prvek(`zalozka-${s.id}`).hidden = false;
  otevriZalozku(dostupne[0].id);
  prvek("rozhrani").hidden = false;
  await Promise.all(dostupne.map((s) => s.nacti?.()));
}

async function prihlasit(udalost) {
  udalost.preventDefault();
  prvek("prihlasit").disabled = true;
  ukazZpravu("zprava", "Přihlašuji…");
  const { data, error } = await klient.auth.signInWithPassword({
    email: prvek("email").value.trim(),
    password: prvek("heslo").value,
  });
  prvek("prihlasit").disabled = false;
  prvek("heslo").value = "";
  if (error) {
    ukazZpravu("zprava", error.code === "invalid_credentials"
      ? "Nesprávný e-mail nebo heslo."
      : "Přihlášení se nepovedlo. Zkuste to prosím později.", true);
    return;
  }
  await ukazRozhrani(data.user);
}

async function odhlasit() {
  // "local" odhlásí jen toto zařízení.
  const { error } = await klient.auth.signOut({ scope: "local" });
  if (error) {
    ukazZpravu("zprava", "Odhlášení se nepovedlo. Zkuste to znovu.", true);
    return;
  }
  ukazPrihlaseni();
  ukazZpravu("zprava", "Byli jste odhlášeni.");
}

async function start() {
  if (!window.supabase) {
    ukazZpravu("zprava", "Přihlášení se nepodařilo načíst. Zkontrolujte připojení a obnovte stránku.", true);
    return;
  }
  klient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  prvek("prihlaseni").addEventListener("submit", prihlasit);
  prvek("odhlasit").addEventListener("click", odhlasit);
  for (const s of sekce) prvek(`zalozka-${s.id}`).addEventListener("click", () => otevriZalozku(s.id));

  // Kdo se už dříve přihlásil, uvidí rozhraní rovnou.
  const { data } = await klient.auth.getSession();
  if (data.session) await ukazRozhrani(data.session.user);
  else ukazPrihlaseni();
}

// Spustí se, až když jsou načtené všechny skripty.
document.addEventListener("DOMContentLoaded", start);
