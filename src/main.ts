import './lib/baasClient';

document.addEventListener('DOMContentLoaded', () => {
  // باز و بسته کردن بخش‌های حاشیه‌نویسی
  document.querySelectorAll<HTMLElement>('[data-cmt-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = btn.dataset.cmtSec;
      const panel = sec ? document.getElementById(`panel-${sec}`) : null;
      if (!panel) return;
      panel.classList.toggle('open');
      if (panel.classList.contains('open') && !panel.innerHTML.trim()) {
        panel.innerHTML =
          '<div style="font-size:0.85rem;">بخش حاشیه‌نویسی فعال است؛ برای ذخیره آنلاین باید متغیرهای محیطی پروژه در تنظیمات Deploy ثبت شده باشند.</div>';
      }
    });
  });

  // جابه‌جایی بین تب‌ها
  document.querySelectorAll<HTMLElement>('[data-s6]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.s6;
      document.querySelectorAll('#s6-flow, #s6-cluster').forEach((el) => el.classList.remove('active'));
      document.querySelectorAll('#s6TabBar .switch-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (target) document.getElementById(target)?.classList.add('active');
    });
  });

  document.querySelectorAll<HTMLElement>('[data-s8]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.s8;
      document.querySelectorAll('#s8-table, #s8-impacts, #s8-glossary').forEach((el) => el.classList.remove('active'));
      document.querySelectorAll('#s8TabBar .switch-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (target) document.getElementById(target)?.classList.add('active');
    });
  });

  // پرش به بخش‌ها با لینک‌های داخل متن
  document.querySelectorAll<HTMLElement>('[data-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.jump;
      if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    });
  });
});
