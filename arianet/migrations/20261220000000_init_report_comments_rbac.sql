-- ============================================================================
-- اسکریپت ساخت دیتابیس، سابقه تغییرات و سیاست‌های امنیتی (RLS) در Arianet BaaS
-- مدل دسترسی نهایی:
--   1. همه کارشناسان فعال، نظرات ثبت‌شده و پیوست‌های مجاز را می‌بینند.
--   2. هر کارشناس فقط نظرهای خودش را ویرایش می‌کند (بدون حذف).
--   3. کارشناسان می‌توانند به نظرهای یکدیگر پاسخ دهند، اما آن‌ها را تغییر یا حذف نمی‌کنند.
--   4. مدیر سامانه اختیار مدیریت همه نظرات، کاربران و پیوست‌ها را دارد.
--   5. سابقه ثبت، ویرایش و بایگانی/بازگردانی نظرات به‌صورت خودکار و غیرقابل‌دستکاری ثبت می‌شود.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. جدول پروفایل کاربران و نقش‌ها
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role_title text not null default 'کارشناس رصد',
  role text not null default 'expert' check (role in ('admin', 'expert')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. جدول نظرات و پاسخ‌های تودرتو (پشتیبانی از گزارش‌های متعدد با report_id)
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  report_id text not null default 'report-50',
  section_key text not null,
  parent_id uuid null references public.comments(id) on delete restrict,
  author_id uuid not null references public.profiles(user_id) on delete restrict,
  body text not null check (char_length(trim(body)) > 0),
  edited_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  deleted_by uuid null references public.profiles(user_id) on delete set null
);

create index if not exists idx_comments_report_section
  on public.comments (report_id, section_key, created_at);
create index if not exists idx_comments_parent
  on public.comments (parent_id);

-- 3. جدول سابقه غیرقابل‌دستکاری تغییرات (Append-only Audit Log)
create table if not exists public.comment_revisions (
  id bigserial primary key,
  comment_id uuid not null references public.comments(id) on delete cascade,
  version_no integer not null,
  event_type text not null check (event_type in ('create', 'edit', 'soft_delete', 'restore')),
  old_body text null,
  new_body text null,
  changed_by uuid not null references public.profiles(user_id) on delete restrict,
  changed_at timestamptz not null default now()
);

create index if not exists idx_comment_revisions_comment
  on public.comment_revisions (comment_id, version_no);

-- 4. جدول پیوست‌های نظرات
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.comments(id) on delete cascade,
  file_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520), -- سقف ۲۰ مگابایت
  is_allowed boolean not null default true, -- اگر بخواهید پیوست‌ها پس از تایید مدیر دیده شوند، به false تغییر دهید
  uploaded_by uuid not null references public.profiles(user_id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists idx_attachments_comment
  on public.attachments (comment_id);

-- ============================================================================
-- توابع کمکی احراز نقش و وضعیت کاربر (Security Definer)
-- ============================================================================

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid() and is_active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

-- ============================================================================
-- تریگر ۱: محافظت از ستون‌های غیرقابل‌تغییر هنگام ویرایش توسط کارشناس
-- ============================================================================

create or replace function public.guard_comments_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- هیچ کاربری نمی‌تواند شناسه، نویسنده، والد یا گزارش یک نظر را عوض کند
  if new.id is distinct from old.id
     or new.report_id is distinct from old.report_id
     or new.section_key is distinct from old.section_key
     or new.parent_id is distinct from old.parent_id
     or new.author_id is distinct from old.author_id
     or new.created_at is distinct from old.created_at then
    raise exception 'تغییر مشخصات پایه نظر مجاز نیست.';
  end if;

  -- کارشناس غیرمدیر اجازه بایگانی (حذف نرم) یا بازگردانی ندارد
  if not public.is_admin() then
    if new.deleted_at is distinct from old.deleted_at
       or new.deleted_by is distinct from old.deleted_by then
      raise exception 'بایگانی یا حذف نظرات فقط در اختیار مدیر سامانه است.';
    end if;
    if old.deleted_at is not null then
      raise exception 'ویرایش نظر بایگانی‌شده مجاز نیست.';
    end if;
  end if;

  -- ثبت شمارنده ویرایش در صورت تغییر متن
  if new.body is distinct from old.body then
    new.edited_count := old.edited_count + 1;
    new.updated_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_comments_update on public.comments;
create trigger trg_guard_comments_update
  before update on public.comments
  for each row execute function public.guard_comments_update();

-- ============================================================================
-- تریگر ۲: ثبت خودکار و غیرقابل‌دستکاری سابقه در جدول comment_revisions
-- ============================================================================

create or replace function public.log_comment_revision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
  v_actor uuid;
  v_event text;
begin
  v_actor := coalesce(auth.uid(), new.author_id);

  if tg_op = 'INSERT' then
    insert into public.comment_revisions (
      comment_id, version_no, event_type, old_body, new_body, changed_by
    ) values (
      new.id, 1, 'create', null, new.body, v_actor
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(max(version_no), 0) + 1
      into v_next
      from public.comment_revisions
     where comment_id = new.id;

    if old.deleted_at is null and new.deleted_at is not null then
      v_event := 'soft_delete';
    elsif old.deleted_at is not null and new.deleted_at is null then
      v_event := 'restore';
    elsif new.body is distinct from old.body then
      v_event := 'edit';
    else
      return new;
    end if;

    insert into public.comment_revisions (
      comment_id, version_no, event_type, old_body, new_body, changed_by
    ) values (
      new.id, v_next, v_event, old.body, new.body, v_actor
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_log_comment_revision on public.comments;
create trigger trg_log_comment_revision
  after insert or update on public.comments
  for each row execute function public.log_comment_revision();

-- ============================================================================
-- فعال‌سازی Row Level Security (RLS) و سیاست‌های دسترسی
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.comments enable row level security;
alter table public.comment_revisions enable row level security;
alter table public.attachments enable row level security;

-- ---- پروفایل کاربران ----
drop policy if exists "profiles_select_active" on public.profiles;
create policy "profiles_select_active" on public.profiles
  for select using (public.is_active_user());

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- ---- نظرات و پاسخ‌ها ----
-- کارشناسان فقط نظرات فعال (حذف‌نشده) را می‌بینند؛ مدیر همه (حتی بایگانی‌شده‌ها) را می‌بیند
drop policy if exists "comments_select" on public.comments;
create policy "comments_select" on public.comments
  for select using (
    public.is_active_user() and (deleted_at is null or public.is_admin())
  );

-- هر کاربر فعال می‌تواند نظر جدید یا پاسخ به نظر دیگران ثبت کند (فقط به نام خودش)
drop policy if exists "comments_insert" on public.comments;
create policy "comments_insert" on public.comments
  for insert with check (
    public.is_active_user()
    and author_id = auth.uid()
    and deleted_at is null
  );

-- کارشناس فقط نظر خودش را ویرایش می‌کند؛ مدیر همه نظرات را ویرایش یا بایگانی می‌کند
drop policy if exists "comments_update" on public.comments;
create policy "comments_update" on public.comments
  for update using (
    public.is_admin()
    or (public.is_active_user() and author_id = auth.uid() and deleted_at is null)
  ) with check (
    public.is_admin()
    or (public.is_active_user() and author_id = auth.uid() and deleted_at is null)
  );

-- حذف فیزیکی فقط برای مدیر (در رابط کاربری از حذف نرم/بایگانی استفاده می‌شود)
drop policy if exists "comments_delete_admin" on public.comments;
create policy "comments_delete_admin" on public.comments
  for delete using (public.is_admin());

-- ---- سابقه تغییرات (فقط خواندنی؛ هیچ کاربری اجازه ویرایش یا حذف ندارد) ----
-- نکته: با سیاست زیر، همه کارشناسان و مدیر سابقه ویرایش‌ها را می‌بینند.
-- اگر می‌خواهید فقط مدیر سامانه سابقه تغییرات را ببیند، شرط را به `public.is_admin()` تغییر دهید.
drop policy if exists "revisions_select" on public.comment_revisions;
create policy "revisions_select" on public.comment_revisions
  for select using (public.is_active_user());

-- ---- پیوست‌ها ----
-- کارشناسان فقط پیوست‌های مجاز (is_allowed = true) روی نظرات فعال را می‌بینند؛ مدیر همه را می‌بیند
drop policy if exists "attachments_select" on public.attachments;
create policy "attachments_select" on public.attachments
  for select using (
    public.is_admin()
    or (
      public.is_active_user()
      and is_allowed = true
      and exists (
        select 1 from public.comments c
        where c.id = attachments.comment_id and c.deleted_at is null
      )
    )
  );

-- کارشناس فقط می‌تواند روی نظر خودش فایل پیوست کند (یا مدیر روی هر نظری)
drop policy if exists "attachments_insert" on public.attachments;
create policy "attachments_insert" on public.attachments
  for insert with check (
    public.is_admin()
    or (
      public.is_active_user()
      and uploaded_by = auth.uid()
      and exists (
        select 1 from public.comments c
        where c.id = attachments.comment_id
          and c.author_id = auth.uid()
          and c.deleted_at is null
      )
    )
  );

-- تغییر وضعیت مجاز/مخفی یا حذف پیوست فقط در اختیار مدیر سامانه
drop policy if exists "attachments_admin_update" on public.attachments;
create policy "attachments_admin_update" on public.attachments
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "attachments_admin_delete" on public.attachments;
create policy "attachments_admin_delete" on public.attachments
  for delete using (public.is_admin());

-- ============================================================================
-- تنظیم باکت خصوصی Storage برای پیوست‌ها (comment-attachments)
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'comment-attachments',
  'comment-attachments',
  false,
  20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg',
    'text/plain'
  ]
)
on conflict (id) do nothing;

drop policy if exists "storage_attachments_read" on storage.objects;
create policy "storage_attachments_read" on storage.objects
  for select using (
    bucket_id = 'comment-attachments'
    and (
      public.is_admin()
      or (
        public.is_active_user()
        and exists (
          select 1 from public.attachments a
          join public.comments c on c.id = a.comment_id
          where a.file_path = storage.objects.name
            and a.is_allowed = true
            and c.deleted_at is null
        )
      )
    )
  );

drop policy if exists "storage_attachments_upload" on storage.objects;
create policy "storage_attachments_upload" on storage.objects
  for insert with check (
    bucket_id = 'comment-attachments'
    and public.is_active_user()
  );

drop policy if exists "storage_attachments_admin_delete" on storage.objects;
create policy "storage_attachments_admin_delete" on storage.objects
  for delete using (
    bucket_id = 'comment-attachments'
    and public.is_admin()
  );
