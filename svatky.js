// České svátky, víkendy a časy termínů. Stejná pravidla hlídá i databáze (ordinuje_se, je_termin).
// Velikonoční neděle (Gaussův algoritmus), pohyblivé jsou jen Velký pátek a Velikonoční pondělí.
function velikonoce(r) {
  const a = r % 19;
  const b = Math.floor(r / 100);
  const c = r % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(r, Math.floor(n / 31) - 1, (n % 31) + 1);
}

function jeSvatek(datum) {
  const pevne = ["1.1", "1.5", "8.5", "5.7", "6.7", "28.9", "28.10", "17.11", "24.12", "25.12", "26.12"];
  if (pevne.includes(`${datum.getDate()}.${datum.getMonth() + 1}`)) return true;
  const nedele = velikonoce(datum.getFullYear());
  return [-2, 1].some((posun) => {
    const den = new Date(nedele);
    den.setDate(den.getDate() + posun);
    return den.toDateString() === datum.toDateString();
  });
}

const ordinujeSe = (datum) => ![0, 6].includes(datum.getDay()) && !jeSvatek(datum);

// Půlhodinové termíny od 8:00, poslední začíná v 15:30.
const TERMINY = Array.from({ length: 16 }, (_, i) =>
  `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
