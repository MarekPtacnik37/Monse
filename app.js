// Rozhraní pro zaměstnance: přihlášení, rozpis směn, noví pacienti a žádosti o termín.
// Kdo smí co vidět a měnit, hlídá databáze (RLS), ne tento soubor.
const prvek = (id) => document.getElementById(id);

const SLOUPCE_ROZPISU = {
  datum: "Datum", od: "Od", do: "Do", ordinace: "Ordinace", poznamka: "Poznámka",
};
let klient;
let smeny = [];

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

// ---------- Rozpis ----------

// V Excelu čas někdy chybí, u nepřítomnosti není nikdy.
const casSmeny = (s) => (s.od ? `${s.od.slice(0, 5)}–${s.do.slice(0, 5)}` : "");

function radekSmeny(smena) {
  const radek = document.createElement("tr");
  const datum = ceskeDatum(smena.datum, {
    weekday: "short", day: "numeric", month: "numeric", year: "numeric",
  });
  radek.append(...[datum, casSmeny(smena) || "—", smena.ordinace, smena.poznamka || ""].map((t) => novyPrvek("td", t)));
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
  // Nabídneme měsíce, ve kterých jsou směny, a vždy i ten aktuální.
  const dnesni = dnesniDatum().slice(0, 7);
  const mesice = [...new Set([dnesni, ...smeny.map((s) => s.datum.slice(0, 7))])].sort();
  const vybrany = prvek("mesic").value;
  prvek("mesic").replaceChildren(...mesice.map((m) => new Option(
    ceskeDatum(`${m}-01`, { month: "long", year: "numeric" }), m
  )));
  prvek("mesic").value = mesice.includes(vybrany) ? vybrany : dnesni;
  prvek("mesice").hidden = false;
  vykresliRozpis();
}

const smenyMesice = () => smeny.filter((s) => s.datum.startsWith(prvek("mesic").value));

function vykresliRozpis() {
  const zobrazene = smenyMesice();
  const vyber = prvek("mesic");
  prvek("mesic-zpet").disabled = vyber.selectedIndex === 0;
  prvek("mesic-dal").disabled = vyber.selectedIndex === vyber.options.length - 1;
  prvek("smeny").replaceChildren(...zobrazene.map(radekSmeny));
  prvek("tabulka").hidden = prvek("export-rozpis").hidden = zobrazene.length === 0;
  ukazZpravu("zprava-rozpis", zobrazene.length ? "" : "V tomto měsíci nemáte žádné směny.");
}

function posunMesic(oKolik) {
  prvek("mesic").selectedIndex += oKolik;
  vykresliRozpis();
}

// ---------- Seznamy pro správce (noví pacienti, žádosti o termín) ----------

function vytvorSeznam({ id, tabulka, sloupce, stavy, prazdno, udaje, ovladani, proExport }) {
  let zaznamy = [];
  const filtr = prvek(`filtr-${id}`);
  const zprava = (text, jeChyba) => ukazZpravu(`zprava-${id}`, text, jeChyba);
  const zobrazene = () =>
    filtr.value === "vse" ? zaznamy : zaznamy.filter((z) => z.stav === filtr.value);

  function karta(zaznam) {
    const obal = document.createElement("article");
    obal.className = "karta pacient";
    const seznam = document.createElement("dl");
    for (const [nazev, hodnota] of [["Odesláno", ceskyCas(zaznam.vytvoreno)], ...udaje(zaznam)]) {
      seznam.append(novyPrvek("dt", nazev), novyPrvek("dd", hodnota));
    }
    const jmeno = celeJmeno(zaznam);
    const uloz = (zmena) => zmen(zaznam, zmena, jmeno);
    obal.append(novyPrvek("h3", jmeno), seznam, ovladani(zaznam, uloz, jmeno));
    return obal;
  }

  function vykresli() {
    const novych = zaznamy.filter((z) => z.stav === "nova").length;
    prvek(`pocet-${id}`).textContent = novych;
    prvek(`pocet-${id}`).hidden = novych === 0;
    prvek(`seznam-${id}`).replaceChildren(...zobrazene().map(karta));
    prvek(`export-${id}`).hidden = zobrazene().length === 0;
    zprava(zobrazene().length ? "" : prazdno[filtr.value] || prazdno.vse);
  }

  async function zmen(zaznam, zmena, jmeno) {
    zprava("Ukládám…");
    const { data, error } = await klient
      .from(tabulka).update(zmena).eq("id", zaznam.id).select(Object.keys(sloupce).join(", "));
    if (prvek("rozhrani").hidden) return;
    if (!error && data.length) Object.assign(zaznam, data[0]);
    vykresli();
    if (error?.code === "23505") zprava("Tento čas už má v ordinaci jiný pacient. Zvolte jiný.", true);
    else if (error || !data.length) zprava("Změnu se nepodařilo uložit. Zkuste to znovu.", true);
    else zprava(`Uloženo: ${jmeno} – ${stavy[zaznam.stav]}.`);
  }

  async function nacti() {
    zprava("Načítám…");
    const { data, error } = await klient
      .from(tabulka).select(Object.keys(sloupce).join(", ")).order("id", { ascending: false });
    if (prvek("rozhrani").hidden) return;
    if (error) {
      zprava("Seznam se nepodařilo načíst. Zkuste to znovu.", true);
      return;
    }
    zaznamy = data;
    vykresli();
  }

  function vymaz() {
    zaznamy = [];
    filtr.value = "nova";
    prvek(`seznam-${id}`).replaceChildren();
    prvek(`zalozka-${id}`).hidden = true;
  }

  for (const [stav, nazev] of [...Object.entries(stavy), ["vse", "Všechny"]]) {
    filtr.add(new Option(nazev, stav));
  }
  filtr.addEventListener("change", vykresli);
  prvek(`obnovit-${id}`).addEventListener("click", nacti);
  prvek(`export-${id}`).addEventListener("click", () => stahniCsv(`${id}-${dnesniDatum()}`, sloupce, zobrazene().map((z) => (
    { ...z, vytvoreno: ceskyCas(z.vytvoreno), stav: stavy[z.stav], ...proExport?.(z) }
  ))));
  return { id, nacti, vymaz };
}

const celeJmeno = (z) => [z.titul, z.jmeno, z.prijmeni].filter(Boolean).join(" ");

const STAVY_PACIENTU = {
  nova: "Nová registrace", kontaktovan: "Kontaktován", prijat: "Přijat", odmitnut: "Odmítnut",
};
const pacienti = vytvorSeznam({
  id: "pacienti",
  tabulka: "registrace",
  stavy: STAVY_PACIENTU,
  sloupce: {
    id: "Číslo", vytvoreno: "Odesláno", stav: "Stav", titul: "Titul", jmeno: "Jméno",
    prijmeni: "Příjmení", email: "E-mail", telefon: "Telefon", bydliste: "Adresa",
    datum_narozeni: "Datum narození", pojistovna: "Pojišťovna", ordinace: "Ordinace",
  },
  prazdno: { nova: "Žádná nová registrace.", vse: "Žádná registrace." },
  udaje: (p) => [
    ["Ordinace", p.ordinace], ["Telefon", p.telefon], ["E-mail", p.email], ["Adresa", p.bydliste],
    ["Narozen/a", ceskeDatum(p.datum_narozeni)], ["Pojišťovna", p.pojistovna],
  ],
  ovladani(pacient, uloz, jmeno) {
    const vyber = document.createElement("select");
    vyber.setAttribute("aria-label", `Stav: ${jmeno}`);
    for (const [stav, nazev] of Object.entries(STAVY_PACIENTU)) vyber.add(new Option(nazev, stav));
    vyber.value = pacient.stav;
    vyber.addEventListener("change", () => {
      vyber.disabled = true;
      uloz({ stav: vyber.value });
    });
    return vyber;
  },
});

function tlacitko(text, druhotne, typ = "button") {
  const nove = novyPrvek("button", text);
  nove.type = typ;
  nove.className = druhotne ? "tlacitko druhotne" : "tlacitko";
  return nove;
}

function pole(nazev, typ, hodnota) {
  const popisek = novyPrvek("label", nazev);
  const vstup = document.createElement("input");
  vstup.type = typ;
  vstup.value = hodnota;
  vstup.required = true;
  popisek.append(vstup);
  return [popisek, vstup];
}

const terminy = vytvorSeznam({
  id: "terminy",
  tabulka: "zadosti",
  stavy: { nova: "Nová žádost", potvrzena: "Potvrzený termín", odmitnuta: "Odmítnutá žádost" },
  sloupce: {
    id: "Číslo", vytvoreno: "Odesláno", stav: "Stav", jmeno: "Jméno", prijmeni: "Příjmení",
    email: "E-mail", telefon: "Telefon", ordinace: "Ordinace", den: "Přání: den",
    cast_dne: "Přání: část dne", termin_den: "Termín: den", termin_cas: "Termín: čas",
  },
  prazdno: { nova: "Žádná nová žádost o termín.", vse: "Žádná žádost." },
  udaje: (z) => [
    ["Ordinace", z.ordinace], ["Přání", `${ceskeDatum(z.den)}, ${z.cast_dne}`],
    ...(z.stav === "potvrzena" ? [["Termín", `${ceskeDatum(z.termin_den)} v ${z.termin_cas.slice(0, 5)}`]] : []),
    ["Telefon", z.telefon], ["E-mail", z.email],
  ],
  proExport: (z) => ({ termin_cas: z.termin_cas?.slice(0, 5) }),
  ovladani(zadost, uloz) {
    if (zadost.stav !== "nova") {
      const zpet = tlacitko("Vrátit mezi nové", true);
      zpet.addEventListener("click", () => {
        zpet.disabled = true;
        uloz({ stav: "nova", termin_den: null, termin_cas: null });
      });
      return zpet;
    }
    const formular = document.createElement("form");
    const [popisekDne, den] = pole("Den", "date", zadost.den);
    const [popisekCasu, cas] = pole("Čas", "time", zadost.cast_dne === "dopoledne" ? "09:00" : "13:00");
    const potvrdit = tlacitko("Potvrdit", false, "submit");
    const odmitnout = tlacitko("Odmítnout", true);
    const zamkni = () => { potvrdit.disabled = odmitnout.disabled = true; };
    formular.append(popisekDne, popisekCasu, potvrdit, odmitnout);
    formular.addEventListener("submit", (udalost) => {
      udalost.preventDefault();
      zamkni();
      uloz({ stav: "potvrzena", termin_den: den.value, termin_cas: cas.value });
    });
    odmitnout.addEventListener("click", () => {
      zamkni();
      uloz({ stav: "odmitnuta" });
    });
    return formular;
  },
});

const seznamy = [pacienti, terminy];

async function nactiSpravu() {
  const { data } = await klient.from("spravci").select("user_id");
  if (!data?.length || prvek("rozhrani").hidden) return;
  for (const seznam of seznamy) prvek(`zalozka-${seznam.id}`).hidden = false;
  prvek("zalozka-prehled").hidden = prvek("zalozka-nahrani").hidden = false;
  await Promise.all([prehled.nacti(), ...seznamy.map((seznam) => seznam.nacti())]);
}

// ---------- Přihlášení a záložky ----------

const ZALOZKY = ["rozpis", "prehled", "pacienti", "terminy", "nahrani"];

function otevriZalozku(nazev) {
  for (const jmeno of ZALOZKY) {
    prvek(jmeno).hidden = jmeno !== nazev;
    prvek(`zalozka-${jmeno}`).setAttribute("aria-selected", String(jmeno === nazev));
  }
}

function ukazPrihlaseni() {
  smeny = [];
  for (const seznam of seznamy) seznam.vymaz();
  prehled.vymaz();
  nahrani.vymaz();
  prvek("zalozka-prehled").hidden = prvek("zalozka-nahrani").hidden = true;
  prvek("rozhrani").hidden = true;
  prvek("smeny").replaceChildren();
  prvek("mesic").replaceChildren();
  prvek("uzivatel").textContent = "";
  prvek("prihlaseni").hidden = false;
}

async function ukazRozhrani(uzivatel) {
  ukazZpravu("zprava", "");
  prvek("prihlaseni").hidden = true;
  prvek("rozhrani").hidden = false;
  prvek("uzivatel").textContent = uzivatel.email;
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

  prvek("prihlaseni").addEventListener("submit", prihlasit);
  prvek("odhlasit").addEventListener("click", odhlasit);
  for (const nazev of ZALOZKY) {
    prvek(`zalozka-${nazev}`).addEventListener("click", () => otevriZalozku(nazev));
  }
  prvek("mesic").addEventListener("change", vykresliRozpis);
  prvek("mesic-zpet").addEventListener("click", () => posunMesic(-1));
  prvek("mesic-dal").addEventListener("click", () => posunMesic(1));
  prvek("export-rozpis").addEventListener("click", () => stahniCsv(`rozpis-${prvek("mesic").value}`, SLOUPCE_ROZPISU,
    smenyMesice().map((s) => ({ ...s, od: s.od?.slice(0, 5), do: s.do?.slice(0, 5) }))));

  // Kdo se už dříve přihlásil, uvidí rozhraní rovnou.
  const { data } = await klient.auth.getSession();
  if (data.session) await ukazRozhrani(data.session.user);
  else ukazPrihlaseni();
}

// Spustí se, až když jsou načtené všechny skripty.
document.addEventListener("DOMContentLoaded", start);
