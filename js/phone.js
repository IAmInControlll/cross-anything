// Shown instead of the game on anything without a keyboard. index.html stops the page from loading before it adds this,
// so none of the game arrives. A key press (or a real mouse) means there is a computer attached after all.
{
  const page = document.documentElement, body = document.body ?? page.appendChild(document.createElement('body'));
  const css = document.createElement('style'); css.textContent = `
  @font-face{font-family:'Lilita One';src:url(fonts/lilita-one.woff2) format('woff2');font-display:swap}
  html,body{margin:0;min-height:100%;background:#5d8a3c;color:#fff6dc;font-family:'Lilita One',system-ui,sans-serif}
  body{min-height:100vh;min-height:100svh;display:flex;overflow-x:hidden;background:linear-gradient(#4f8fcf,#dfe6ea 46%,#5d8a3c 46.2%,#4c7531);-webkit-text-size-adjust:100%}
  main{margin:auto;box-sizing:border-box;width:100%;max-width:560px;padding:28px 26px;text-align:center}
  h1{margin:0;font-weight:400;font-size:clamp(92px,30vmin,170px);line-height:.86;color:#8ccb2e;rotate:-3deg;paint-order:stroke fill;-webkit-text-stroke:16px #17201a;stroke-linejoin:round}
  h2{margin:22px 0 0;font-weight:400;font-size:clamp(29px,8vmin,42px);line-height:1.08;color:#ffc62e;paint-order:stroke fill;-webkit-text-stroke:9px #17201a;stroke-linejoin:round}
  .card{margin-top:20px;padding:18px 22px 20px;border-radius:18px;background:#17201ae8}
  p{margin:0;font-size:clamp(18px,4.8vmin,23px);line-height:1.32}p+p{margin-top:12px;color:#e8dfc4}
  .desk{position:relative;width:272px;height:176px;margin:24px auto 0}
  .keys{position:absolute;inset:auto 0 0;display:flex;gap:8px}
  .keys b{flex:1;height:62px;display:grid;place-items:center;border-radius:13px;background:#fff6dc;color:#17201a;font-weight:400;font-size:30px;box-shadow:0 0 0 5px #17201a,0 13px 0 5px #17201a}
  .desk svg{position:absolute;left:0;bottom:55px;width:92px}
  @media (orientation:landscape) and (max-height:560px){main{max-width:900px;display:grid;grid-template-columns:290px 1fr;column-gap:34px;align-items:center;text-align:left;padding:16px 30px}h1{font-size:104px;grid-area:1/1}.desk{grid-area:2/1;margin-top:0;height:166px}h2{grid-area:1/2;margin:0;align-self:end}.card{grid-area:2/2}}
  @media (prefers-reduced-motion:no-preference){
    .desk svg{animation:hop 4.2s infinite}.keys b{animation:press 4.2s infinite}.keys b:nth-child(2),.keys b:nth-child(4){animation-delay:-3.150s}.keys b:nth-child(3){animation-delay:-2.1s}.keys b:nth-child(4){animation-delay:-1.050s}
    .keys b:nth-child(1){animation-delay:0s}
    @keyframes hop{0%,17%{transform:translate(-14px,9px) scale(1.080,.9)}21%{transform:translate(20px,-44px) scale(.94,1.080)}25%,42%{transform:translate(56px,9px) scale(1.080,.9)}46%{transform:translate(90px,-44px) scale(.94,1.080)}50%,67%{transform:translate(126px,9px) scale(1.080,.9)}71%{transform:translate(160px,-44px) scale(.94,1.080)}75%,92%{transform:translate(196px,9px) scale(1.080,.9)}96%{transform:translate(90px,-84px) scale(-.94,1.080)}100%{transform:translate(-14px,9px) scale(1.080,.9)}}
    @keyframes press{0%,17%{transform:translateY(9px);box-shadow:0 0 0 5px #17201a,0 4px 0 5px #17201a}22%,97%{transform:none;box-shadow:0 0 0 5px #17201a,0 13px 0 5px #17201a}}
  }`;
  document.head.append(css); document.title = 'Life needs a keyboard'; body.className = '';
  body.innerHTML = `<main><h1>Life</h1><h2>needs a keyboard</h2>
  <div class="desk" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M13.5 24h5q-.3 5-2.5 8-2.2-3-2.5-8z" fill="#17130f"/><ellipse cx="16" cy="17" rx="13.5" ry="8.5" fill="#8ccb2e"/><path d="M10.5 6a5.5 5 0 0 1 11 0z" fill="#17130f"/><path d="M9.5 5.6h13v1.7h-13z" fill="#c8262c"/><circle cx="16" cy="1.3" r="1.3" fill="#c8262c"/><circle cx="8.5" cy="10" r="5.3" fill="#ffb81c"/><circle cx="23.5" cy="10" r="5.3" fill="#ffb81c"/><ellipse cx="8.5" cy="10" rx="3.6" ry="1.9" fill="#17130f"/><ellipse cx="23.5" cy="10" rx="3.6" ry="1.9" fill="#17130f"/><path d="M9 18.5q7 4.5 14 0" fill="none" stroke="#17130f" stroke-width="1.6" stroke-linecap="round"/></svg>
  <div class="keys"><b>L</b><b>I</b><b>F</b><b>E</b></div></div>
  <div class="card"><p>Every single key does something in this game, and a phone hasn’t got any.</p><p>Open it on a computer, or connect a keyboard and press any key.</p></div></main>`;
  const letIn = () => { window.name = 'life has keys'; location.reload(); }; // the name lasts as long as the tab does
  addEventListener('keydown', letIn, { once: true });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') letIn(); });
  matchMedia('(any-pointer: fine)').addEventListener?.('change', e => { if (e.matches) letIn(); });
}
