// All money is integer centavos. Percentages round half-up to the nearest centavo.
const percentOf = (cents, pct) => Math.round((cents * pct) / 100);
const toPesos = (cents) => cents / 100;
const fromPesos = (pesos) => Math.round(Number(pesos) * 100);
module.exports = { percentOf, toPesos, fromPesos };
