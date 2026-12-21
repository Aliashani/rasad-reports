import { getBaasClient, BAAS_URL, BAAS_ANON_KEY, REPORT_ID, STORAGE_BUCKET } from './lib/baasClient';

declare global {
  interface Window {
    __RASAD_BAAS__?: {
      url: string;
      anonKey: string;
      reportId: string;
      bucket: string;
      client: ReturnType<typeof getBaasClient>;
    };
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const client = getBaasClient();

  window.__RASAD_BAAS__ = {
    url: BAAS_URL,
    anonKey: BAAS_ANON_KEY,
    reportId: REPORT_ID,
    bucket: STORAGE_BUCKET,
    client,
  };

  // اگر کلاینت وصل نشد، فقط یک بار پیام واضح بده
  if (!client) {
    console.warn('اتصال به آریانت برقرار نیست؛ کلید Anon Key را در baasClient.ts بررسی کنید.');
  }

  // تب‌های بخش ۶
  document.querySelectorAll<HTMLElement>('[data-s6]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.s6;
      document.querySelectorAll('#s6-flow, #s6-cluster').forEach((el) => el.classList.remove('active'));
      document.querySelectorAll('#s6TabBar .switch-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (target) document.getElementById(target)?.classList.add('active');
    });
  });

  // تب‌های بخش ۸
  document.querySelectorAll<HTMLElement>('[data-s8]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.s8;
      document.querySelectorAll('#s8-table, #s8-impacts, #s8-glossary').forEach((el) => el.classList.remove('active'));
      document.querySelectorAll('#s8TabBar .switch-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (target) document.getElementById(target)?.classList.add('active');
    });
  });

  // پرش به بخش‌ها
  document.querySelectorAll<HTMLElement>('[data-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.jump;
      if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // باز و بسته کردن پنل حاشیه‌نویسی
  document.querySelectorAll<HTMLElement>('[data-cmt-sec]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const sec = btn.dataset.cmtSec;
      const panel = sec ? document.getElementById(`panel-${sec}`) : null;
      if (!panel) return;
      panel.classList.toggle('open');

      if (!client) {
        panel.innerHTML =
          '<div style="font-size:0.85rem;color:#b91c1c;">اتصال به آریانت فعال نیست. کلید Anon Key در baasClient.ts را بررسی کنید.</div>';
        return;
      }

      // تلاش برای خواندن نظرات واقعی از جدول comments در آریانت
      panel.innerHTML = '<div style="font-size:0.85rem;">در حال دریافت نظرات از آریانت...</div>';
      const { data, error } = await client
        .from('comments')
        .select('*')
        .eq('report_id', REPORT_ID)
        .order('created_at', { ascending: false });

      if (error) {
        panel.innerHTML = `<div style="font-size:0.85rem;color:#b91c1c;">خطای دیتابیس: ${error.message}</div>`;
        return;
      }

      const items = (data || [])
        .map((row: Record<string, unknown>) => `<li>${String(row.body ?? row.text ?? '')}</li>`)
        .join('');

      panel.innerHTML = `
        <div style="font-size:0.85rem;">
          <strong>نظرات ثبت‌شده:</strong>
          <ul>${items || '<li>هنوز نظری ثبت نشده است.</li>'}</ul>
        </div>
      `;
    });
  });
});
