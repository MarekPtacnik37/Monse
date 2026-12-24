// Oddíl Pacienti: registrace a žádosti o termín. Vidí ho jen ten, kdo má právo na pacienty.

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
  }

  for (const [stav, nazev] of [...Object.entries(stavy), ["vse", "Všechny"]]) {
    filtr.add(new Option(nazev, stav));
  }
  filtr.addEventListener("change", vykresli);
  prvek(`obnovit-${id}`).addEventListener("click", nacti);
  prvek(`export-${id}`).addEventListener("click", () => stahniCsv(`${id}-${dnesniDatum()}`, sloupce, zobrazene().map((z) => (
    { ...z, vytvoreno: ceskyCas(z.vytvoreno), stav: stavy[z.stav], ...proExport?.(z) }
  ))));
  return { id, pravo: "vidi_pacienty", nacti, vymaz };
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

function pole(nazev, vstup, hodnota) {
  const popisek = novyPrvek("label", nazev);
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
    email: "E-mail", telefon: "Telefon", ordinace: "Ordinace", vysetreni: "Vyšetření",
    den: "Přání: den", cas: "Přání: čas", termin_den: "Termín: den", termin_cas: "Termín: čas",
  },
  prazdno: { nova: "Žádná nová žádost o termín.", vse: "Žádná žádost." },
  udaje: (z) => [
    ["Vyšetření", z.vysetreni || "neuvedeno"], ["Ordinace", z.ordinace],
    ["Přání", `${ceskeDatum(z.den)} v ${z.cas.slice(0, 5)}`],
    ...(z.stav === "potvrzena" ? [["Termín", `${ceskeDatum(z.termin_den)} v ${z.termin_cas.slice(0, 5)}`]] : []),
    ["Telefon", z.telefon], ["E-mail", z.email],
  ],
  proExport: (z) => ({ cas: z.cas.slice(0, 5), termin_cas: z.termin_cas?.slice(0, 5) }),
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
    const vyberDne = document.createElement("input");
    vyberDne.type = "date";
    const vyberCasu = document.createElement("select");
    for (const c of TERMINY) vyberCasu.add(new Option(c, c));
    const [popisekDne, den] = pole("Den", vyberDne, zadost.den);
    const [popisekCasu, cas] = pole("Čas", vyberCasu, zadost.cas.slice(0, 5));
    const zkontrolujDen = () => den.setCustomValidity(
      den.value && !ordinujeSe(new Date(`${den.value}T00:00:00`)) ? "O víkendech a svátcích se neordinuje." : "");
    den.addEventListener("input", zkontrolujDen);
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

sekce.push(pacienti, terminy);
