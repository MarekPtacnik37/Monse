// Rozhraní pro zaměstnance: přihlášení, rozpis směn a noví pacienti.
// Kdo smí co vidět a měnit, hlídá databáze (RLS), ne tento soubor.
const prvek = (id) => document.getElementById(id);

const STAVY = {
  nova: "Nová registrace", kontaktovan: "Kontaktován", prijat: "Přijat", odmitnut: "Odmítnut",
};
const SLOUPCE_ROZPISU = {
  datum: "Datum", od: "Od", do: "Do", ordinace: "Ordinace", poznamka: "Poznámka",
};
const SLOUPCE_PACIENTU = {
  id: "Číslo", vytvoreno: "Odesláno", stav: "Stav", titul: "Titul", jmeno: "Jméno",
  prijmeni: "Příjmení", email: "E-mail", telefon: "Telefon", bydliste: "Adresa",
  datum_narozeni: "Datum narození", pojistovna: "Pojišťovna", ordinace: "Ordinace",
};

let klient;
let smeny = [];
let pacienti = [];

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
  odkaz.download = `${nazev}-${dnesniDatum()}.csv`;
  document.body.append(odkaz);
  odkaz.click();
  odkaz.remove();
  setTimeout(() => URL.revokeObjectURL(adresa), 60000);
}

// ---------- Rozpis ----------

function radekSmeny(smena) {
  const radek = document.createElement("tr");
  const datum = ceskeDatum(smena.datum, {
    weekday: "short", day: "numeric", month: "numeric", year: "numeric",
  });
  const cas = `${smena.od.slice(0, 5)}–${smena.do.slice(0, 5)}`;
  radek.append(...[datum, cas, smena.ordinace, smena.poznamka || ""].map((t) => novyPrvek("td", t)));
  if (smena.datum === dnesniDatum()) radek.className = "dnes";
  return radek;
}

async function nactiRozpis() {
  ukazZpravu("zprava-rozpis", "Načítám rozpis…");
  const { data, error } = await klient
    .from("smeny").select("datum, od, do, ordinace, poznamka").order("datum").order("od");
  if (prvek("rozhrani").hidden) return;
  if (error) {
    ukazZpravu("zprava-rozpis", "Rozpis se nepodařilo načíst. Zkuste stránku obnovit.", true);
    return;
  }
  smeny = data;
  prvek("smeny").replaceChildren(...smeny.map(radekSmeny));
  prvek("tabulka").hidden = prvek("export-rozpis").hidden = smeny.length === 0;
  ukazZpravu("zprava-rozpis", smeny.length ? "" : "Zatím nemáte žádné směny.");
}

// ---------- Noví pacienti ----------

function zobrazeniPacienti() {
  const filtr = prvek("filtr").value;
  return filtr === "vse" ? pacienti : pacienti.filter((p) => p.stav === filtr);
}

function kartaPacienta(pacient) {
  const karta = document.createElement("article");
  karta.className = "karta pacient";
  const jmeno = [pacient.titul, pacient.jmeno, pacient.prijmeni].filter(Boolean).join(" ");
  const udaje = document.createElement("dl");
  for (const [nazev, hodnota] of [
    ["Odesláno", ceskyCas(pacient.vytvoreno)], ["Ordinace", pacient.ordinace],
    ["Telefon", pacient.telefon], ["E-mail", pacient.email], ["Adresa", pacient.bydliste],
    ["Narozen/a", ceskeDatum(pacient.datum_narozeni)], ["Pojišťovna", pacient.pojistovna],
  ]) udaje.append(novyPrvek("dt", nazev), novyPrvek("dd", hodnota));

  const vyber = document.createElement("select");
  vyber.setAttribute("aria-label", `Stav: ${jmeno}`);
  for (const [stav, nazev] of Object.entries(STAVY)) vyber.add(new Option(nazev, stav));
  vyber.value = pacient.stav;
  vyber.addEventListener("change", () => zmenStav(pacient, vyber, jmeno));
  karta.append(novyPrvek("h3", jmeno), udaje, vyber);
  return karta;
}

function vykresliPacienty() {
  const zobrazeni = zobrazeniPacienti();
  const novych = pacienti.filter((p) => p.stav === "nova").length;
  prvek("pocet-novych").textContent = novych;
  prvek("pocet-novych").hidden = novych === 0;
  prvek("seznam").replaceChildren(...zobrazeni.map(kartaPacienta));
  prvek("export-pacienti").hidden = zobrazeni.length === 0;
  ukazZpravu("zprava-pacienti", zobrazeni.length ? ""
    : prvek("filtr").value === "nova" ? "Žádná nová registrace." : "Žádná registrace.");
}

async function zmenStav(pacient, vyber, jmeno) {
  vyber.disabled = true;
  const { data, error } = await klient
    .from("registrace").update({ stav: vyber.value }).eq("id", pacient.id).select("stav");
  if (prvek("rozhrani").hidden) return;
  if (error || !data.length) {
    vyber.disabled = false;
    vyber.value = pacient.stav;
    ukazZpravu("zprava-pacienti", "Stav se nepodařilo uložit. Zkuste to znovu.", true);
    return;
  }
  pacient.stav = data[0].stav;
  vykresliPacienty();
  ukazZpravu("zprava-pacienti", `Uloženo: ${jmeno} – ${STAVY[pacient.stav]}.`);
}

async function nactiPacienty() {
  ukazZpravu("zprava-pacienti", "Načítám registrace…");
  const { data, error } = await klient
    .from("registrace").select(Object.keys(SLOUPCE_PACIENTU).join(", ")).order("id", { ascending: false });
  if (prvek("rozhrani").hidden) return;
  if (error) {
    ukazZpravu("zprava-pacienti", "Registrace se nepodařilo načíst. Zkuste to znovu.", true);
    return;
  }
  pacienti = data;
  vykresliPacienty();
}

async function nactiSpravu() {
  const { data } = await klient.from("spravci").select("user_id");
  if (!data?.length || prvek("rozhrani").hidden) return;
  prvek("zalozka-pacienti").hidden = false;
  await nactiPacienty();
}

// ---------- Přihlášení a záložky ----------

function otevriZalozku(nazev) {
  for (const jmeno of ["rozpis", "pacienti"]) {
    prvek(jmeno).hidden = jmeno !== nazev;
    prvek(`zalozka-${jmeno}`).setAttribute("aria-selected", String(jmeno === nazev));
  }
}

function ukazPrihlaseni() {
  smeny = [];
  pacienti = [];
  prvek("rozhrani").hidden = true;
  prvek("zalozka-pacienti").hidden = true;
  prvek("smeny").replaceChildren();
  prvek("seznam").replaceChildren();
  prvek("uzivatel").textContent = "";
  prvek("prihlaseni").hidden = false;
}

async function ukazRozhrani(uzivatel) {
  ukazZpravu("zprava", "");
  prvek("prihlaseni").hidden = true;
  prvek("rozhrani").hidden = false;
  prvek("uzivatel").textContent = uzivatel.email;
  prvek("filtr").value = "nova";
  otevriZalozku("rozpis");
  await Promise.all([nactiRozpis(), nactiSpravu()]);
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

  for (const [stav, nazev] of [...Object.entries(STAVY), ["vse", "Všechny"]]) {
    prvek("filtr").add(new Option(nazev, stav));
  }
  prvek("prihlaseni").addEventListener("submit", prihlasit);
  prvek("odhlasit").addEventListener("click", odhlasit);
  prvek("zalozka-rozpis").addEventListener("click", () => otevriZalozku("rozpis"));
  prvek("zalozka-pacienti").addEventListener("click", () => otevriZalozku("pacienti"));
  prvek("filtr").addEventListener("change", vykresliPacienty);
  prvek("obnovit").addEventListener("click", nactiPacienty);
  prvek("export-rozpis").addEventListener("click", () => stahniCsv("rozpis", SLOUPCE_ROZPISU,
    smeny.map((s) => ({ ...s, od: s.od.slice(0, 5), do: s.do.slice(0, 5) }))));
  prvek("export-pacienti").addEventListener("click", () => stahniCsv("pacienti", SLOUPCE_PACIENTU,
    zobrazeniPacienti().map((p) => ({ ...p, vytvoreno: ceskyCas(p.vytvoreno), stav: STAVY[p.stav] }))));

  // Kdo se už dříve přihlásil, uvidí rozhraní rovnou.
  const { data } = await klient.auth.getSession();
  if (data.session) await ukazRozhrani(data.session.user);
  else ukazPrihlaseni();
}

start();
