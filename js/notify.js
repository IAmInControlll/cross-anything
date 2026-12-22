import { G, pick } from './game.js';
import { sfx } from './fx.js';
import { chaser } from './chaser.js';

// Whatever is chasing you texts you as it gets closer.
const LINES = {
  death: {
    start: ['hey. saw you leave the house', 'you up?', 'no rush. I have literally forever', 'leaving now. see you soon x', 'I got your number from a friend'],
    far: ['on my way', '5 mins away', 'just parking the horse', 'do you want anything from the shops?', 'I’m walking. I never need to run'],
    near: ['I can see you from here', 'cute run', 'is that you puffing or me?', 'love what you have done with your lifespan', 'I’m your 9 o’clock'],
    close: ['look behind you', 'if you feel cold, that’s me :)', 'don’t turn round, I look terrible in this light', 'brought the good scythe', 'we need to talk'],
    here: ['BOO', 'knock knock', 'tag', 'hi', 'you dropped something'],
    away: ['rude', 'fine. I’ll walk', 'everyone says “not today”', 'I saw that and I’m hurt', 'see you at the next road then'],
    work: ['take your time, I’ve got plenty', 'imagine THIS being the last thing you do', 'nobody ever texts me “wish I’d done more spreadsheets”', 'no no, finish your email'],
  },
  taxes: {
    start: ['Dear customer, it’s that time again', 'We are writing to say that you owe us money', 'We have reviewed your life and have some questions', 'You have 47 forms to fill in'],
    far: ['Your call is important to us, so we are coming round', 'Friendly reminder! (1 of 9)', 'We have lost your form 27B. Please send it again', 'We are 5 to 10 working days away'],
    near: ['Is that hat a business expense?', () => G.coins > 0 ? `We noticed ${G.coins} undeclared coin${G.coins === 1 ? '' : 's'}` : 'We find it suspicious that you have no coins', 'Running is a taxable benefit', 'Less friendly reminder! (6 of 9)'],
    close: ['FINAL REMINDER (8 of 9)', 'Please have every receipt since you were born ready', 'You cannot deduct a frog', 'Our agent is behind you. Please rate them 5 stars'],
    here: ['Please sign all 40 pages', 'STAMP', 'Knock knock. It’s an audit', 'Thank you for holding'],
    away: ['We have given you more time and charged you for it', 'You need a form to leave the country', 'We have added a running-away fee', 'You will hear from us again soon'],
    work: ['Thank you for working. 40% of that is ours', 'Overtime is taxable', 'Please keep typing, we get a share', 'We will need a copy of that spreadsheet'],
  },
};
const STEPS = [[2.8, 'here'], [5, 'close'], [8.5, 'near'], [12, 'far']];
const box = document.getElementById('push'), text = document.getElementById('pushText'), icon = document.getElementById('pushIcon');
const used = new Map(); let stage = 99, quiet = 0, hideAt = 0, clock = 0;
export function resetNotify() { stage = 99; quiet = 2.6; clock = 0; box.classList.remove('on'); }
export function push(kind) {
  if (G.phoneDead || G.still) return;
  const all = LINES[chaser()][kind], key = chaser() + kind; let left = used.get(key); if (!left?.length) used.set(key, left = [...all].sort(() => Math.random() - 0.5));
  const line = left.pop(); text.textContent = typeof line === 'function' ? line() : line;
  icon.src = document.getElementById('mapIcon').src; document.getElementById('pushWho').textContent = chaser() === 'taxes' ? 'The Taxman' : 'Death';
  box.classList.remove('on'); void box.offsetWidth; box.classList.add('on'); hideAt = clock + 4.2; quiet = 4; sfx.push();
}
// a text from anybody else
export function textFrom(who, face, line) {
  if (G.phoneDead || G.still) return;
  text.textContent = line; icon.src = face; document.getElementById('pushWho').textContent = who;
  box.classList.remove('on'); void box.offsetWidth; box.classList.add('on'); hideAt = clock + 4.2; quiet = 5; sfx.push();
}
export function updateNotify(dt, gap) {
  clock += dt; quiet -= dt; if (hideAt && clock > hideAt) { hideAt = 0; box.classList.remove('on'); }
  if (G.player.dead) { hideAt = 0; box.classList.remove('on'); return; }
  if (quiet > 0) return;
  if (stage === 99) { stage = 4; push('start'); return; } // hello
  const at = STEPS.findIndex(([d]) => gap < d), now = at < 0 ? 4 : at;
  if (now < stage) { stage = now; push(STEPS[now][1]); }
  else if (now > stage + 1 || (now === 4 && stage < 3 && gap > 13.5)) { stage = now; push('away'); }
}
