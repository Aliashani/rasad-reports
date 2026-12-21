// Rasad report - main script (notes saved in the browser + sent to Google Sheets)

// Google Apps Script Web App URL (must end with /exec). Change only this line if the URL changes.
const SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzgZj3GUiO_Q8MRaQm0mkjScdO9F5OYWcKF7vu9y7wlAFS0zCFykAVa6s0sn-oELVGX/exec';
const REPORT_ID = 'report-50';

const SECTIONS = ['narrative', 'macro', 'fiqh', 'timeline', 'bars', 'foreign', 'lineage', 'quadrant', 'matrix'];

type Note = { section: string; author: string; text: string; created_at: string };

// Escapes user text so characters like < and > cannot break the page
const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
const faNum = (n: number): string => n.toLocaleString('fa-IR');

// ---------------------------------------------------------------- tooltip
function setupTooltip(): void {
  const tt = document.createElement('div');
  tt.className = 'glass-tooltip';
  document.body.appendChild(tt);

  const show = (e: MouseEvent, title = '', metric = '', body = '', meta = ''): void => {
    tt.innerHTML =
      (title ? `<div class="tt-title">${esc(title)}</div>` : '') +
      (metric ? `<div class="tt-metric">${esc(metric)}</div>` : '') +
      (body ? `<div>${esc(body)}</div>` : '') +
      (meta ? `<div class="tt-meta">${esc(meta)}</div>` : '');
    tt.classList.add('visible');
    const x = Math.min(window.innerWidth - 350, e.clientX + 14);
    const y = Math.min(window.innerHeight - 160, e.clientY + 14);
    tt.style.left = `${Math.max(10, x)}px`;
    tt.style.top = `${Math.max(10, y)}px`;
  };
  const hide = (): void => tt.classList.remove('visible');

  document.querySelectorAll<HTMLElement>('[data-tt-title], .term-hint[data-gloss]').forEach((el) => {
    el.addEventListener('mousemove', (e) => {
      if (el.dataset.gloss) {
        show(e, el.textContent?.trim() ?? '', 'اصطلاح / مفهوم', el.dataset.gloss);
      } else {
        show(e, el.dataset.ttTitle, el.dataset.ttMetric, el.dataset.ttBody, el.dataset.ttMeta);
      }
    });
    el.addEventListener('mouseleave', hide);
  });
}

// ---------------------------------------------------------------- tabs + jump
function setupTabs(attr: string, panelIds: string[], barSelector: string): void {
  const camel = attr.replace(/^data-/, '');
  document.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset[camel];
      panelIds.forEach((id) => document.getElementById(id)?.classList.remove('active'));
      document.querySelectorAll(`${barSelector} .switch-btn`).forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (target) document.getElementById(target)?.classList.add('active');
    });
  });
}

function setupJump(): void {
  document.querySelectorAll<HTMLElement>('[data-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.jump;
      if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

// ---------------------------------------------------------------- donut chart (only if empty)
function setupDonut(): void {
  const svg = document.getElementById('donutSvg');
  if (!svg || svg.children.length) return;
  const r = 74;
  const cx = 103;
  const cy = 103;
  const c = 2 * Math.PI * r;
  const domesticLen = c * 0.752;
  svg.innerHTML = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#d97706" stroke-width="24" />
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#16325c" stroke-width="24"
      stroke-dasharray="${domesticLen} ${c}" transform="rotate(-90 ${cx} ${cy})" />
  `;
}

// ---------------------------------------------------------------- notes
const LOCAL_KEY = `rasad_local_notes_${REPORT_ID}`;
let notes: Note[] = [];

function loadNotes(): void {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    notes = Array.isArray(parsed) ? (parsed as Note[]) : [];
  } catch {
    notes = [];
  }
}

function saveNotes(): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(notes));
  } catch {
    // storage may be blocked; notes still work until the page is closed
  }
}

function sendToSheet(note: Note): void {
  if (!SCRIPT_URL.startsWith('https://script.google.com/')) return;
  fetch(SCRIPT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      report_id: REPORT_ID,
      section: note.section,
      author: note.author,
      role: 'کاربر',
      comment: note.text,
    }),
  }).catch(() => undefined);
}

function renderSection(sec: string): void {
  const items = notes.map((n, idx) => ({ n, idx })).filter((x) => x.n.section === sec);

  const counter = document.getElementById(`cnt-${sec}`);
  if (counter) counter.textContent = faNum(items.length);

  const panel = document.getElementById(`panel-${sec}`);
  if (!panel) return;

  const list = items.length
    ? items
        .map(
          ({ n, idx }) => `
        <div class="cmt-item">
          <div class="cmt-item-meta">
            <span class="cmt-item-author">${esc(n.author || 'ناشناس')}</span>
            <button type="button" class="cmt-item-del" data-del-idx="${idx}">حذف</button>
          </div>
          <div>${esc(n.text)}</div>
        </div>`,
        )
        .join('')
    : '<div style="font-size:0.8rem;color:#64748b;">هنوز یادداشتی برای این بخش ثبت نشده است.</div>';

  panel.innerHTML = `
    <div class="cmt-panel-head">
      <span>یادداشت‌های بخش</span>
      <button type="button" class="rbac-modal-close" data-close-sec="${sec}">بستن</button>
    </div>
    <div class="cmt-list">${list}</div>
    <form class="cmt-form" data-form-sec="${sec}">
      <input class="cmt-input" type="text" placeholder="نام شما" required />
      <textarea class="cmt-textarea" placeholder="یادداشت یا نقد این بخش..." required></textarea>
      <button class="cmt-submit" type="submit">ثبت</button>
    </form>
  `;
}

function setupNotes(): void {
  loadNotes();
  SECTIONS.forEach(renderSection);

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const trigger = target.closest<HTMLElement>('[data-cmt-sec]');
    if (trigger) {
      const sec = trigger.dataset.cmtSec ?? '';
      document.getElementById(`panel-${sec}`)?.classList.toggle('open');
      return;
    }

    const closeBtn = target.closest<HTMLElement>('[data-close-sec]');
    if (closeBtn) {
      document.getElementById(`panel-${closeBtn.dataset.closeSec ?? ''}`)?.classList.remove('open');
      return;
    }

    const delBtn = target.closest<HTMLElement>('[data-del-idx]');
    if (delBtn) {
      const idx = Number(delBtn.dataset.delIdx);
      const removed = notes[idx];
      if (!removed) return;
      notes.splice(idx, 1);
      saveNotes();
      renderSection(removed.section);
      document.getElementById(`panel-${removed.section}`)?.classList.add('open');
    }
  });

  document.addEventListener('submit', (e) => {
    const target = e.target as HTMLElement | null;
    const form = target?.closest<HTMLFormElement>('[data-form-sec]');
    if (!form) return;
    e.preventDefault();

    const sec = form.dataset.formSec ?? '';
    const author = form.querySelector<HTMLInputElement>('.cmt-input')?.value.trim() || 'ناشناس';
    const text = form.querySelector<HTMLTextAreaElement>('.cmt-textarea')?.value.trim() ?? '';
    if (!text) return;

    const note: Note = { section: sec, author, text, created_at: new Date().toISOString() };
    notes.push(note);
    saveNotes();
    renderSection(sec);
    document.getElementById(`panel-${sec}`)?.classList.add('open');
    sendToSheet(note);
  });

  document.getElementById('exportNotesBtn')?.addEventListener('click', () => {
    const txt =
      notes.map((n, i) => `${i + 1}. [${n.section}] ${n.author}: ${n.text}`).join('\n') ||
      'یادداشتی ثبت نشده است.';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + txt], { type: 'text/plain;charset=utf-8;' }));
    a.download = `${REPORT_ID}-notes.txt`;
    a.click();
  });
}

// ---------------------------------------------------------------- start
function init(): void {
  setupTooltip();
  setupTabs('data-s6', ['s6-flow', 's6-cluster'], '#s6TabBar');
  setupTabs('data-s8', ['s8-table', 's8-impacts', 's8-glossary'], '#s8TabBar');
  setupJump();
  setupDonut();
  setupNotes();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
