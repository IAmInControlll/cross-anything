// What is chasing you: your answer to the question on the sheet. Remembered between visits.
export const CHASERS = {
  death: { name: 'Death', short: 'Death', out: 'OUTRUN DEATH', warn: 'Death is right behind you', eye: "DEATH'S EYE", seat: 'DEATH, TAKE A SEAT',
    ends: ['DEATH CAUGHT UP', 'TAKEN', 'TOO SLOW', 'IT WAS YOUR TIME'] },
  taxes: { name: 'Taxes', short: 'The taxman', out: 'OUTRUN YOUR TAXES', warn: 'The taxman is right behind you', eye: "THE TAXMAN'S EYE", seat: 'EXTENSION GRANTED',
    ends: ['AUDITED', 'PAID IN FULL', 'NOTHING TO DECLARE', 'FINAL DEMAND', 'RETURN TO SENDER'] },
};
let kind = null;
try { kind = localStorage.getItem('crossanything.fear'); } catch {}
if (!CHASERS[kind]) kind = null;
export const answered = () => kind !== null;
export const chaser = () => kind ?? 'death';
export const chaserInfo = () => CHASERS[chaser()];
export function setChaser(k) { kind = k; try { localStorage.setItem('crossanything.fear', k); } catch {} }
