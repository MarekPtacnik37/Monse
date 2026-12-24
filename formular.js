// Společné odesílání zkušebních formulářů (registrace, žádost o termín).
// Do které tabulky se zapisuje, určuje data-tabulka u formuláře.
// Veřejnost smí jen zapisovat, číst smí jen přihlášený správce (hlídá to databáze).
const formular = document.querySelector("form[data-tabulka]");
const zprava = document.getElementById("zprava");
const tlacitko = formular.querySelector("[type=submit]");
const { den, cas, ordinace } = formular.elements;
const HLAVICKY = { apikey: SUPABASE_KEY, "Content-Type": "application/json" };

function datumText(datum) {
  const dvemaCislicemi = (n) => String(n).padStart(2, "0");
  return `${datum.getFullYear()}-${dvemaCislicemi(datum.getMonth() + 1)}-${dvemaCislicemi(datum.getDate())}`;
}

function zaDni(pocet) {
  const datum = new Date();
  datum.setDate(datum.getDate() + pocet);
  return datum;
}

// Nabídne časy, které jsou ve zvolené ordinaci a dni ještě volné.
let posledniDotaz = 0;
async function nactiCasy() {
  const dotaz = ++posledniDotaz;
  const napoveda = document.getElementById("cas-napoveda");
  const zavreno = den.value && !ordinujeSe(new Date(`${den.value}T00:00:00`));
  den.setCustomValidity(zavreno ? "Tento den neordinujeme, vyberte jiný." : "");
  cas.replaceChildren();
  if (zavreno) napoveda.textContent = "O víkendech a svátcích neordinujeme. Vyberte jiný den.";
  if (zavreno || !den.value || !ordinace.value) return;

  napoveda.textContent = "Hledám volné časy…";
  try {
    const odpoved = await fetch(`${SUPABASE_URL}/rest/v1/rpc/volne_terminy`, {
      method: "POST",
      headers: HLAVICKY,
      body: JSON.stringify({ p_ordinace: ordinace.value, p_den: den.value }),
    });
    if (!odpoved.ok) throw new Error(`Chyba ${odpoved.status}`);
    const volne = await odpoved.json();
    if (dotaz !== posledniDotaz) return;
    cas.append(...volne.map((c) => new Option(c.slice(0, 5), c)));
    napoveda.textContent = volne.length ? "Zobrazují se jen volné časy." : "Tento den je plno. Vyberte jiný.";
  } catch (chyba) {
    if (dotaz === posledniDotaz) napoveda.textContent = "Volné časy se nepodařilo načíst. Zkuste vybrat den znovu.";
  }
}

if (formular.elements.datum_narozeni) formular.elements.datum_narozeni.max = datumText(new Date());
if (den) {
  den.min = datumText(zaDni(1));
  den.max = datumText(zaDni(60));
  den.addEventListener("change", nactiCasy);
  ordinace.addEventListener("change", nactiCasy);
}

document.getElementById("vyplnit").addEventListener("click", () => {
  for (const pole of formular.querySelectorAll("[data-vzor]")) pole.value = pole.dataset.vzor;
  if (den) {
    let pocet = 7;
    while (!ordinujeSe(zaDni(pocet))) pocet += 1;
    den.value = datumText(zaDni(pocet));
    nactiCasy();
  }
});

formular.addEventListener("submit", async (udalost) => {
  udalost.preventDefault();
  const udaje = Object.fromEntries(
    [...new FormData(formular)].map(([nazev, hodnota]) => [nazev, hodnota.trim() || null])
  );
  udaje.smyslene_udaje = document.getElementById("smyslene_udaje").checked;

  tlacitko.disabled = true;
  zprava.className = "";
  zprava.textContent = "Odesílám…";
  try {
    const odpoved = await fetch(`${SUPABASE_URL}/rest/v1/${formular.dataset.tabulka}`, {
      method: "POST",
      headers: { ...HLAVICKY, Prefer: "return=minimal" },
      body: JSON.stringify(udaje),
    });
    if (odpoved.status === 409) {
      nactiCasy();
      zprava.className = "chyba";
      zprava.textContent = "Tento čas si mezitím vybral někdo jiný. Zvolte prosím jiný.";
      return;
    }
    if (!odpoved.ok) throw new Error(`Chyba ${odpoved.status}`);
    formular.reset();
    if (cas) {
      nactiCasy();
      document.getElementById("cas-napoveda").textContent = "Vyberte nejdřív ordinaci a den.";
    }
    zprava.className = "uspech";
    zprava.textContent = formular.dataset.uspech;
  } catch (chyba) {
    zprava.className = "chyba";
    zprava.textContent = "Odeslání se nepovedlo. Zkontrolujte údaje a zkuste to znovu.";
  } finally {
    tlacitko.disabled = false;
  }
});
