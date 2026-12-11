// Insurance — Insurance Reader. A pet-insurance policy goes in (PDF, text file or pasted text); the parts that
// matter come out, sorted and in plain words. Everything runs in the browser: nothing is uploaded.
import { esc, logo } from '../ui.js';

/* ---------- what to look for ---------- */
// Each topic: keywords in a sentence, words in an article title (제n조(…)) that put the whole article in it,
// and a one-line plain explanation. Order = order on screen (the costly surprises first).
const TOPICS = [
  { id: 'exclude', name: 'Not covered', color: '#16181b',
    kw: [/보상하지\s?않/, /지급하지\s?않/, /보장하지\s?않/, /면책/, /제외(한다|합니다|됩니다)/, /does not cover|not covered|will not (pay|cover)|exclu/i],
    art: [/보상하지\s?않는/, /면책/, /지급하지\s?않는/, /exclusion/i],
    plain: 'Things the policy will not pay for. Read this part most closely.' },
  { id: 'wait', name: 'Waiting period', color: '#5b6168',
    kw: [/대기\s?기간/, /면책\s?기간/, /책임\s?개시/, /(\d+)\s?(일|개월)(이|가)?\s?(지난|경과한)/, /waiting period|begins? \d+ (days?|months?)|after \d+ (days?|months?)/i],
    art: [/책임\s?개시/, /대기/, /waiting/i],
    plain: 'Cover doesn\'t start on day one. Illness in this window may not be paid.' },
  { id: 'pre', name: 'Pre-existing & inherited', color: '#16181b',
    kw: [/기왕\s?(증|력)/, /가입\s?(전|이전)(에)?\s?(발생|진단|치료)/, /이미\s?(발생|진단)/, /선천/, /유전/, /pre-?existing|congenital|hereditary|prior to (the )?(policy|coverage|enrol)/i],
    art: [/기왕/, /pre-?existing/i],
    plain: 'Conditions she had before you joined, or was born with, are often left out.' },
  { id: 'pay', name: 'What you pay · what they pay', color: '#5b6168',
    kw: [/자기\s?부담/, /공제\s?금/, /보상\s?비율/, /\d{2,3}\s?%/, /본인\s?부담/, /deductible|reimburs|co-?pay|co-?insurance/i],
    art: [/보험금(의)?\s?(계산|지급)/, /자기부담/, /보상\s?(하는\s?)?(손해|금액)/, /deductible|reimburse/i],
    plain: 'The share of the vet bill they pay back, and the part you pay first.' },
  { id: 'limit', name: 'Limits', color: '#5b6168',
    kw: [/한도/, /(1일|1회|연간|년간|통원|입원|수술)\s?(당)?\s?(최대|최고)?\s?\d/, /최대\s?\d/, /limit|maximum|up to \$/i],
    art: [/한도/, /보험\s?가입\s?금액/, /limit/i],
    plain: 'The most they pay per day, per visit or per year. Anything above is yours.' },
  { id: 'renew', name: 'Term · renewal · premium', color: '#a3a9af',
    kw: [/갱신/, /보험\s?기간/, /만기/, /보험료(가|는|를)?\s?(변경|인상|조정|오를)/, /renew|policy (term|period|year)|premiums? (may|will|can) (change|increase|rise)/i],
    art: [/갱신/, /보험\s?기간/, /renew|term/i],
    plain: 'When it ends, how it renews, and whether the price can go up.' },
  { id: 'join', name: 'Who can join', color: '#a3a9af',
    kw: [/가입\s?(연령|나이|가능)/, /생후\s?\d/, /만\s?\d+\s?세/, /동물\s?등록/, /마이크로\s?칩/, /eligib|enrol|\d+ (weeks?|years?) (old|of age)|microchip/i],
    art: [/가입/, /계약의\s?성립/, /eligib/i],
    plain: 'Age and other conditions to join, or to stay covered.' },
  { id: 'claim', name: 'Making a claim', color: '#5b6168',
    kw: [/청구/, /제출/, /(진료비\s?)?(영수증|세부\s?내역|진단서|진료\s?기록)/, /소멸\s?시효/, /\d+\s?(일|년)\s?(이내|안에)/, /claim|itemi[sz]ed|invoice|medical records|within \d+ days/i],
    art: [/청구/, /서류/, /소멸\s?시효/, /claim/i],
    plain: 'What to send, and by when. Put the deadline in your calendar.' },
  { id: 'duty', name: 'What you must tell them', color: '#16181b',
    kw: [/알릴\s?의무/, /고지/, /통지/, /사실대로/, /알려야/, /disclos|misrepresent|notify us|tell us|truthful/i],
    art: [/알릴\s?의무/, /통지\s?의무/, /고지/, /disclos/i],
    plain: 'Facts you have to share honestly. Leaving them out can void the policy.' },
  { id: 'cancel', name: 'Cancelling · refunds', color: '#a3a9af',
    kw: [/해지/, /환급/, /청약\s?(의\s?)?철회/, /취소/, /cancel|refund|free[- ]look|terminat/i],
    art: [/해지/, /철회/, /환급/, /cancel/i],
    plain: 'How to stop, and whether you get money back.' },
];

// Numbers worth seeing at a glance: money, percentages, periods, ages.
const NUM = /(\d[\d,.]*\s?(만|천|백|억)?\s?원|\d{1,3}\s?%|\d+\s?(일|개월|년|주)(\s?(이내|이후|후|간|동안))?|만\s?\d+\s?세|생후\s?\d+\s?(일|개월|주)|\$\s?[\d,]+(\.\d{2})?|\d+\s?(days?|weeks?|months?|years?)(\s?(old|of age))?)/gi;

/* ---------- reading the policy ---------- */
function sentences(text) {
  const out = []; let art = '';
  const lines = text.replace(/\r/g, '').replace(/[ \t ]+/g, ' ').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (let line of lines) {
    const h = line.match(/^(제\s?\d+\s?조(?:의\s?\d+)?)\s*[(（[]([^)）\]]{1,40})[)）\]]\s*/);
    if (h) { art = `${h[1].replace(/\s/g, '')}(${h[2].trim()})`; line = line.slice(h[0].length); }
    else { const m = line.match(/^((?:section|article|clause)\s+\d+)\.?\s*([^.:]{1,40})[.:]\s*/i); if (m) { art = `${m[1]} · ${m[2].trim()}`; line = line.slice(m[0].length); } }
    if (!line) continue;
    // split into sentences: after 다./요./. followed by space, or before ①②… and 1. 2. items
    for (const s of line.split(/(?<=[다요음함됨]\.|[a-z]\.)\s+|\s+(?=[①-⑳])|\s+(?=\d{1,2}\.\s)/)) {
      const t = s.trim(); if (t.length >= 6) out.push({ t, art });
    }
  }
  return out;
}

function analyse(text) {
  const ss = sentences(text);
  const found = TOPICS.map((tp) => ({ ...tp, hits: [] }));
  const seen = new Set();
  for (const s of ss) {
    for (const tp of found) {
      const byArt = s.art && tp.art.some((r) => r.test(s.art));
      const score = tp.kw.reduce((n, r) => n + (r.test(s.t) ? 1 : 0), 0) + (byArt ? 1.5 : 0);
      if (score >= 1 && !seen.has(tp.id + s.t)) { seen.add(tp.id + s.t); tp.hits.push({ ...s, score }); }
    }
  }
  for (const tp of found) tp.hits = tp.hits.sort((a, b) => b.score - a.score).slice(0, 6);
  return { found, count: ss.length, glance: glance(found) };
}

// The few numbers people look for first.
function glance(found) {
  const by = (id) => found.find((f) => f.id === id).hits;   // {t, art}: nearby words may be in the article title
  // try each (nearby words, number) pair in order, over all of the topic's sentences
  const pick = (id, near, re) => {
    for (const n of [].concat(near)) for (const r of [].concat(re)) for (const h of by(id)) if (n.test(h.art + ' ' + h.t)) { const m = h.t.match(r); if (m) return m[0].replace(/\s+/g, ' ').trim(); }
    return null;
  };
  return [
    ['Pays back', pick('pay', /보상|지급|보험금|reimburse|pay/i, /\d{2,3}\s?%/)],
    ['Deductible', pick('pay', /자기\s?부담|공제|본인\s?부담|deductible/i, [/\$\s?[\d,]+|\d[\d,]*\s?(만|천)?\s?원/, /\d{1,3}\s?%/])],
    ['Limit', pick('limit', [/연간|1년|year|annual/i, /한도|최대|최고|limit|maximum|up to/i], /(\$\s?[\d,]+|\d[\d,.]*\s?(만|천|백|억)?\s?원)/)],
    ['Waiting period', pick('wait', [/질병|illness/i, /대기|면책|책임\s?개시|지난|경과|waiting|begins|after/i], /\d+\s?(일|개월|days?|months?)/)],
    ['Joining age', pick('join', /가입|나이|연령|생후|세|old|age|eligib/i, /(생후\s?\d+\s?(일|개월|주)|만\s?\d+\s?세|\d+\s?세|\d+\s?(weeks?|years?)(\s?(old|of age))?)/)],
    ['Claim deadline', pick('claim', /이내|소멸\s?시효|within/i, /\d+\s?(일|년|개월|days?|months?|years?)/)],
  ];
}

// The whole policy in a few plain sentences, built from what was found.
function summary(found, g) {
  const v = Object.fromEntries(g), b = (x) => `<b>${esc(x)}</b>`, out = [];
  if (v['Pays back']) out.push(`It pays back ${b(v['Pays back'])} of eligible vet bills${v['Deductible'] ? ` after a ${b(v['Deductible'])} deductible` : ''}${v['Limit'] ? `, up to ${b(v['Limit'])}` : ''}.`);
  else if (v['Deductible']) out.push(`You pay a ${b(v['Deductible'])} deductible first${v['Limit'] ? `, and it pays up to ${b(v['Limit'])}` : ''}.`);
  else if (v['Limit']) out.push(`It pays up to ${b(v['Limit'])}.`);
  if (v['Waiting period']) out.push(`Some cover only starts after ${b(v['Waiting period'])}.`);
  const ex = found.find((f) => f.id === 'exclude').hits;
  if (ex.length) {
    // the things listed, not the lead-in: only sentences that themselves say "won't pay"
    const items = ex.filter((h) => found.find((f) => f.id === 'exclude').kw.some((r) => r.test(h.t))).flatMap((h) => {
      const t = h.t;
      let m = t.match(/(?:will not (?:pay|cover)(?: for)?|does not cover|not covered|exclu\w*)\s*:?\s*(.+)/i);
      if (m) return m[1].split(/;|,/);
      if (/[①-⑳]/.test(t)) return t.split(/(?=[①-⑳])/).slice(1);
      m = t.match(/^(?:회사는\s*)?(.+?)(?:으로\s?인한\s?손해|로\s?인한\s?손해)?(?:은|는|에\s?대해서는)?\s*(?:보상|지급|보장)하지\s?않/);
      return m ? [m[1]] : [];
    }).map((x) => x.replace(/^[①-⑳\s]+|[.\s]+$/g, '').trim())
      .filter((x) => x.length > 1 && x.length < 60 && !/will not|보상하지|다음\s?중|어느\s?하나/i.test(x)).slice(0, 4);
    out.push(items.length ? `It won't pay for things like ${items.map(esc).join(', ')}.` : 'There are things it won\'t pay for: see below.');
  }
  if (v['Claim deadline']) out.push(`Claim within ${b(v['Claim deadline'])}.`);
  return out.join(' ') || 'No key numbers found. Read the sections below and ask your insurer.';
}

const mark = (t) => esc(t).replace(NUM, '<mark>$&</mark>');

/* ---------- a sample to try (fictional) ---------- */
const SAMPLE = `WHISKER MUTUAL — CAT ACCIDENT & ILLNESS POLICY (FICTIONAL EXAMPLE FOR EDUCATION)

Section 3. Policy Term. This policy lasts 12 months and renews each year unless cancelled. Premiums may increase at renewal based on your cat's age and claims history.

Section 4. Eligibility. Cats from 8 weeks old to 10 years of age may enrol. Your cat must be microchipped.

Section 5. Waiting Periods. Accidents are covered from the start date. Illnesses are covered 14 days after the start date. Cruciate ligament and hip conditions are covered after 6 months.

Section 6. Deductible and Reimbursement. You pay the first $250 of eligible costs each policy year. After the deductible, we reimburse 80% of eligible charges.

Section 7. Limits. The maximum we will pay in any policy year is $5,000. Dental illness is limited to $500 per policy year.

Section 8. Exclusions. We will not pay for: pre-existing conditions; congenital or hereditary conditions noticed before enrolment; vaccinations, spaying, neutering and wellness exams; routine dental cleaning; grooming and bathing; pregnancy and breeding.

Section 9. Your Duty of Disclosure. You must tell us truthfully about your cat's medical history when you apply. If you misrepresent it, we may cancel the policy or refuse a claim.

Section 10. Claims. Claims must be submitted within 90 days of treatment and include an itemized invoice and medical records.

Section 12. Cancellation. You may cancel at any time. If you cancel within the first 30 days (free-look period) we refund the full premium; after that we refund the unused part.`;

/* ---------- page ---------- */
const PHONE = () => document.documentElement.classList.contains('phone');

export function render(main) {
  const PHONE_ = PHONE();
  main.innerHTML = `
  <section class="ins open" aria-label="PUPIL insurance">
    <a class="ins-logo" href="#/" aria-label="PUPIL — home">${logo({ variant: 'black', alt: '' })}</a>
    <nav class="ins-side" aria-label="Insurance tools">
      <button class="ins-pupil" type="button" aria-controls="ins-tool">
        <span class="ins-eye" aria-hidden="true"></span>
        <span class="ins-label">Insurance Reader</span>
      </button>
    </nav>
    <div class="ins-tool" id="ins-tool">
      <div class="ins-in">
        <label class="ins-drop">
          <input type="file" accept=".pdf,.txt,application/pdf,text/plain,image/*" multiple hidden>
          <span class="ins-drop-big">${PHONE_ ? 'Take a photo of your policy' : 'Drop your policy or claim here'}</span>
          <span class="ins-drop-small">${PHONE_ ? 'or choose a PDF or photo' : 'PDF, TXT or photos · or click to choose files'}</span>
        </label>
        <div class="ins-row">
          <button class="ins-btn" type="button" data-sample>Try a sample policy</button>
          <span class="ins-note">Read in your browser only. Nothing is uploaded.</span>
        </div>
        <details class="ins-pastebox"><summary>Paste text instead</summary>
          <textarea class="ins-paste" rows="6" placeholder="Paste the policy text here"></textarea>
          <button class="ins-btn ins-go" type="button">Summarise</button>
        </details>
      </div>
      <div class="ins-out" aria-live="polite"></div>
    </div>
  </section>`;

  const sec = main.querySelector('.ins'), btn = main.querySelector('.ins-pupil'), tool = main.querySelector('.ins-tool');
  const out = main.querySelector('.ins-out'), paste = main.querySelector('.ins-paste'), file = main.querySelector('input[type=file]');


  // the reader is open from the start; the pupil takes you back to the top of it
  btn.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); });

  const show = (name, text) => {
    const { found, count, glance: g } = analyse(text);
    const have = found.filter((f) => f.hits.length), miss = found.filter((f) => !f.hits.length);
    if (!have.length) return unreadable(name, 'No policy terms could be picked out of it.');
    out.innerHTML = `
      <p class="ins-k">${esc(name)} · summary of ${count} sentences</p>
      <p class="ins-sum">${summary(found, g)}</p>
      <dl class="ins-glance">${g.map(([k, v]) => `<div class="${v ? '' : 'none'}"><dt>${k}</dt><dd>${v ? esc(v) : '—'}</dd></div>`).join('')}</dl>
      ${have.map((f) => `
        <section class="ins-topic" style="--c:${f.color}">
          <h3>${f.name}</h3>
          <p class="ins-plain">${f.plain}</p>
          <ul>${f.hits.map((h) => `<li>${h.art ? `<span class="ins-art">${esc(h.art)}</span>` : ''}${mark(h.t)}</li>`).join('')}</ul>
        </section>`).join('')}
      ${miss.length ? `<section class="ins-topic ins-miss"><h3>Not found in this policy</h3><p class="ins-plain">${miss.map((f) => f.name).join(' · ')}<br>Ask your insurer about these.</p></section>` : ''}
      <p class="ins-note">Picked out by text patterns, not a coverage decision. Your insurer decides what is paid; check the full policy and ask them before you decide.</p>`;
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // When a photo or file gives too little to work with: say so, with tips, and offer the example result.
  const unreadable = (name, why) => {
    out.innerHTML = `
      <section class="ins-topic ins-miss">
        <h3>${esc(name)} — couldn't read this clearly</h3>
        <p class="ins-plain">${esc(why)}</p>
        <ul>
          <li>Photograph one page at a time, flat and straight-on, filling the frame.</li>
          <li>Use daylight or a bright lamp; avoid shadows and glare.</li>
          <li>iPhone photos: share as JPG, or send a screenshot of the photo.</li>
          <li>A PDF from your insurer reads best of all.</li>
        </ul>
        <div class="ins-row"><button class="ins-btn" type="button" data-example>See an example result</button></div>
      </section>`;
    out.querySelector('[data-example]').addEventListener('click', () => show('Example result (fictional policy)', SAMPLE));
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  main.querySelector('[data-sample]').addEventListener('click', () => { show('Sample policy (fictional)', SAMPLE); });
  main.querySelector('.ins-go').addEventListener('click', () => { const t = paste.value.trim(); if (t) show('Pasted text', t); else paste.focus(); });
  const drop = main.querySelector('.ins-drop');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) readFiles([...e.dataTransfer.files]); });
  file.addEventListener('change', () => { if (file.files.length) readFiles([...file.files]); });
  // One or more files: PDFs, text files, or photos of the pages (read with OCR). Their text is joined, in order.
  async function readFiles(list) {
    const status = (t) => { out.innerHTML = `<p class="ins-k">${esc(t)}</p>`; };
    status('Reading…');
    try {
      let text = '';
      for (const [i, f] of list.entries()) {
        const tag = list.length > 1 ? ` (${i + 1}/${list.length})` : '';
        if (/pdf$/i.test(f.name) || f.type === 'application/pdf') text += await pdfText(f);
        else if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) text += await photoText(f, (p) => status(`Reading the photo${tag}… ${p}`));
        else text += await f.text();
        text += '\n\n';
      }
      if (text.replace(/\s/g, '').length < 40) { unreadable(list.length > 1 ? `${list.length} files` : list[0].name, 'Almost no text came out of it.'); file.value = ''; return; }
      show(list.length > 1 ? `${list.length} files` : list[0].name, text);
    } catch (err) { unreadable(list.length > 1 ? `${list.length} files` : list[0].name, err.message); }
    file.value = '';
  }

  return () => {};
}

// PDF text with pdf.js (the library loads on demand; the file itself stays in the browser).
async function pdfText(file) {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = '';
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent();
    let lastY = null;
    for (const it of tc.items) {
      const y = it.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 4) out += '\n';
      out += it.str + (it.hasEOL ? '\n' : '');
      lastY = y;
    }
    out += '\n\n';
  }
  return out;
}

// Text from a photo of a page, with Tesseract OCR (English + Korean). The library and its language data load
// on demand from a CDN; the photo itself is read in the browser and never uploaded.
let ocr = null;
async function photoText(file, progress) {
  if (!ocr) {
    const T = (await import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js')).default;
    let cb = () => {};
    const worker = await T.createWorker(['eng', 'kor'], 1, { logger: (m) => cb(m) });
    ocr = { worker, set: (f) => { cb = f; } };
  }
  ocr.set((m) => {
    if (m.status === 'recognizing text') progress(`${Math.round(m.progress * 100)}%`);
    else if (/load/i.test(m.status)) progress('getting ready (first time takes a moment)');
  });
  const { data } = await ocr.worker.recognize(await clean(file), { rotateAuto: true });
  return joinHangul(data.text);
}

// Phone photos read badly as they are: make the page about 2400px on its long side, grey, and high-contrast first.
async function clean(file) {
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error("This photo format can't be opened here (iPhone HEIC?). Save it as JPG or take a screenshot of it."); }
  const k = 2400 / Math.max(img.width, img.height);
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  // grey, then stretch the darkest 2% to black and the lightest 2% to white
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) { const y = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0; px[i] = y; hist[y]++; }
  const n = px.length / 4; let lo = 0, hi = 255, acc = 0;
  while (lo < 254 && (acc += hist[lo]) < n * 0.02) lo++;
  acc = 0; while (hi > lo + 1 && (acc += hist[hi]) < n * 0.02) hi--;
  for (let i = 0; i < px.length; i += 4) { const v = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / (hi - lo))); px[i] = px[i + 1] = px[i + 2] = v; }
  g.putImageData(d, 0, 0);
  return c;
}
// Korean OCR comes out with spaces between syllables ("보 상 하지 않 습 니 다") and can't tell them from real
// word gaps, so between two Hangul syllables every space goes; brackets close up too. Reads as 붙여쓰기, but matches.
function joinHangul(text) {
  return text.split('\n').map((l) => l.replace(/([(（[]) +/g, '$1').replace(/ +([)）\]])/g, '$1')
    .replace(/([가-힣]) +(?=[가-힣])/g, '$1').replace(/(\d) +(?=[가-힣%])/g, '$1')).join('\n');
}
