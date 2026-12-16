-- =====================================================================
-- مخطط قاعدة بيانات نظام إدارة المدرسة (Supabase / PostgreSQL)
-- شغّل هذا الملف كاملًا مرة واحدة في: Supabase ► SQL Editor ► New query ► Run
-- الملف آمن لإعادة التشغيل (يستخدم if not exists / or replace حيثما أمكن).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) الجداول
-- ---------------------------------------------------------------------

create table if not exists public.grades (
  id    bigint generated always as identity primary key,
  name  text not null unique,
  level int  not null default 0
);

create table if not exists public.sections (
  id       bigint generated always as identity primary key,
  grade_id bigint not null references public.grades (id) on delete cascade,
  name     text   not null,
  unique (grade_id, name)
);

create table if not exists public.subjects (
  id   bigint generated always as identity primary key,
  name text not null unique
);

-- الملف الشخصي لكل مستخدم (مرتبط بحساب Supabase Auth). الدور يحدد الصلاحيات.
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null default 'Student' check (role in ('Admin', 'Teacher', 'Student')),
  username    text not null unique,            -- رقم القيد / الرقم الوظيفي / اسم مستخدم المسؤول
  first_name  text not null default '',
  last_name   text not null default '',
  section_id  bigint references public.sections (id) on delete set null,  -- للطلاب فقط
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists profiles_role_idx    on public.profiles (role);
create index if not exists profiles_section_idx on public.profiles (section_id);

create table if not exists public.teacher_subjects (
  teacher_id uuid   not null references public.profiles (id) on delete cascade,
  subject_id bigint not null references public.subjects (id) on delete cascade,
  primary key (teacher_id, subject_id)
);

create table if not exists public.schedules (
  id          bigint generated always as identity primary key,
  teacher_id  uuid   not null references public.profiles (id) on delete cascade,
  subject_id  bigint not null references public.subjects (id) on delete cascade,
  section_id  bigint not null references public.sections (id) on delete cascade,
  day_of_week text   not null check (day_of_week in ('Sunday','Monday','Tuesday','Wednesday','Thursday')),
  period      int    not null check (period between 1 and 7),
  unique (section_id, day_of_week, period)     -- حصة واحدة لكل شعبة في اليوم والحصة
);
create index if not exists schedules_teacher_idx on public.schedules (teacher_id);

create table if not exists public.attendance (
  id          bigint generated always as identity primary key,
  student_id  uuid   not null references public.profiles (id) on delete cascade,
  schedule_id bigint not null references public.schedules (id) on delete cascade,
  date        date   not null,
  status      text   not null default 'Present' check (status in ('Present', 'Absent')),
  notes       text,
  unique (student_id, schedule_id, date)
);
create index if not exists attendance_schedule_date_idx on public.attendance (schedule_id, date);

create table if not exists public.grade_records (
  id          bigint generated always as identity primary key,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  exam_title  text not null,
  score       numeric(5,2) not null,
  notes       text,
  recorded_at timestamptz not null default now(),
  unique (student_id, exam_title)
);

create table if not exists public.resources (
  id          bigint generated always as identity primary key,
  title       text   not null,
  file_path   text   not null,                 -- المسار داخل حاوية التخزين
  file_name   text   not null,                 -- الاسم الأصلي للملف
  subject_id  bigint not null references public.subjects (id) on delete cascade,
  section_id  bigint not null references public.sections (id) on delete cascade,
  teacher_id  uuid   not null references public.profiles (id) on delete cascade,
  uploaded_at timestamptz not null default now()
);
create index if not exists resources_section_idx on public.resources (section_id);

create table if not exists public.feedbacks (
  id         bigint generated always as identity primary key,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  message    text not null,
  created_at timestamptz not null default now()
);
create index if not exists feedbacks_student_idx on public.feedbacks (student_id);
create index if not exists feedbacks_teacher_idx on public.feedbacks (teacher_id);

-- أخبار وإعلانات المدرسة (تظهر في شريط الأخبار بلوحة التحكم)
create table if not exists public.announcements (
  id          bigint generated always as identity primary key,
  title       text not null,
  body        text not null default '',
  category    text not null default 'news' check (category in ('news', 'urgent', 'event', 'exam', 'holiday')),
  audience    text not null default 'all'  check (audience in ('all', 'students', 'teachers')),
  pinned      boolean not null default false,
  event_date  date,                                   -- تاريخ الفعالية/الإجازة إن وُجد
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists announcements_created_idx on public.announcements (created_at desc);

-- ---------------------------------------------------------------------
-- 2) بيانات أولية: الصفوف الدراسية (من الأول الابتدائي إلى الثالث الثانوي)
-- ---------------------------------------------------------------------
insert into public.grades (name, level) values
  ('الأول الابتدائي', 1), ('الثاني الابتدائي', 2), ('الثالث الابتدائي', 3),
  ('الرابع الابتدائي', 4), ('الخامس الابتدائي', 5), ('السادس الابتدائي', 6),
  ('الأول الإعدادي', 7), ('الثاني الإعدادي', 8), ('الثالث الإعدادي', 9),
  ('الأول الثانوي', 10), ('الثاني الثانوي', 11), ('الثالث الثانوي', 12)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------
-- 3) دوال مساعدة للصلاحيات (security definer لتجنّب التكرار اللانهائي في RLS)
-- ---------------------------------------------------------------------

-- دور المستخدم الحالي، أو null إن كان غير موجود/معطّلًا.
create or replace function public.app_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'Admin' from public.profiles where id = auth.uid() and is_active), false)
$$;

create or replace function public.my_section()
returns bigint language sql stable security definer set search_path = public as $$
  select section_id from public.profiles where id = auth.uid() and is_active
$$;

-- هل المعلم الحالي يدرّس هذه الشعبة (حسب جدول الحصص)؟
create or replace function public.teaches_section(sec bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select sec is not null and exists (
    select 1 from public.schedules s where s.teacher_id = auth.uid() and s.section_id = sec
  )
$$;

create or replace function public.section_of(uid uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select section_id from public.profiles where id = uid
$$;

-- ---------------------------------------------------------------------
-- 4) دليل الأسماء: أسماء فقط (بلا رقم القيد) ليتمكن الجميع من رؤية أسماء المعلمين
--    والمعلم من رؤية أسماء طلاب شعبه، دون كشف أرقام الدخول.
-- ---------------------------------------------------------------------
create or replace view public.directory as
  select p.id, p.role, p.first_name, p.last_name, p.section_id
  from public.profiles p
  where public.app_role() is not null
    and (
      p.id = auth.uid()
      or public.app_role() = 'Admin'
      or p.role = 'Teacher'
      or (public.app_role() = 'Teacher' and public.teaches_section(p.section_id))
    );
grant select on public.directory to authenticated;

-- ---------------------------------------------------------------------
-- 5) دوال المسؤول (إنشاء الحساب يتم من المتصفح، أما الحذف فيحتاج صلاحية أعلى)
-- ---------------------------------------------------------------------
create or replace function public.admin_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then
    raise exception 'غير مصرّح' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'لا يمكنك حذف حسابك الخاص';
  end if;
  delete from auth.users where id = p_user;   -- يحذف الملف الشخصي وكل بياناته تلقائيًا (cascade)
end;
$$;
revoke all on function public.admin_delete_user(uuid) from public;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- إحصاءات لوحة المسؤول في طلب واحد (أسرع من عدة استعلامات).
-- p_today يمرّره المتصفح (تاريخ اليوم المحلي) لتجنّب فرق التوقيت.
create or replace function public.admin_overview(p_today date, p_days int default 14)
returns json language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.is_admin() then
    raise exception 'غير مصرّح' using errcode = '42501';
  end if;
  select json_build_object(
    'students',      (select count(*) from public.profiles where role = 'Student'),
    'teachers',      (select count(*) from public.profiles where role = 'Teacher'),
    'sections',      (select count(*) from public.sections),
    'subjects',      (select count(*) from public.subjects),
    'today_present', (select count(*) from public.attendance where date = p_today and status = 'Present'),
    'today_absent',  (select count(*) from public.attendance where date = p_today and status = 'Absent'),
    'trend', (select coalesce(json_agg(t order by t.d), '[]'::json) from (
        select a.date as d,
               count(*) filter (where a.status = 'Present') as present,
               count(*) filter (where a.status = 'Absent')  as absent
        from public.attendance a
        where a.date between p_today - p_days and p_today
        group by a.date) t),
    'by_grade', (select coalesce(json_agg(x order by x.level), '[]'::json) from (
        select g.name, g.level, count(p.id) as students
        from public.grades g
        left join public.sections s on s.grade_id = g.id
        left join public.profiles p on p.section_id = s.id and p.role = 'Student'
        group by g.id, g.name, g.level) x)
  ) into r;
  return r;
end;
$$;
revoke all on function public.admin_overview(date, int) from public;
grant execute on function public.admin_overview(date, int) to authenticated;

-- ---------------------------------------------------------------------
-- 6) سياسات الأمان على مستوى الصفوف (RLS)
-- ---------------------------------------------------------------------
alter table public.grades           enable row level security;
alter table public.sections         enable row level security;
alter table public.subjects         enable row level security;
alter table public.profiles         enable row level security;
alter table public.teacher_subjects enable row level security;
alter table public.schedules        enable row level security;
alter table public.attendance       enable row level security;
alter table public.grade_records    enable row level security;
alter table public.resources        enable row level security;
alter table public.feedbacks        enable row level security;
alter table public.announcements    enable row level security;

-- يُحذف القديم أولًا ليعمل الملف عند إعادة التشغيل
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('grades','sections','subjects','profiles','teacher_subjects','schedules',
                        'attendance','grade_records','resources','feedbacks','announcements')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- الصفوف والشعب والمواد: قراءة لأي مستخدم فعّال، وكتابة للمسؤول فقط
create policy grades_read   on public.grades   for select to authenticated using (public.app_role() is not null);
create policy grades_write  on public.grades   for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy sections_read  on public.sections for select to authenticated using (public.app_role() is not null);
create policy sections_write on public.sections for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy subjects_read  on public.subjects for select to authenticated using (public.app_role() is not null);
create policy subjects_write on public.subjects for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- الملفات الشخصية: المستخدم يرى ملفه، والمسؤول يرى الجميع، والمعلم يرى طلاب شعبه
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.is_admin()
  or (public.app_role() = 'Teacher' and role = 'Student' and public.teaches_section(section_id))
);
create policy profiles_insert on public.profiles for insert to authenticated with check (public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- (الحذف يتم عبر الدالة admin_delete_user فقط)

create policy teacher_subjects_read  on public.teacher_subjects for select to authenticated using (public.app_role() is not null);
create policy teacher_subjects_write on public.teacher_subjects for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- جداول الحصص: المسؤول الكل، المعلم حصصه، الطالب حصص شعبته
create policy schedules_read on public.schedules for select to authenticated using (
  public.is_admin()
  or teacher_id = auth.uid()
  or (public.app_role() = 'Student' and section_id = public.my_section())
);
create policy schedules_write on public.schedules for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- الحضور: الطالب سجلّه، المعلم حصصه، المسؤول الكل
create policy attendance_read on public.attendance for select to authenticated using (
  public.is_admin()
  or student_id = auth.uid()
  or exists (select 1 from public.schedules s where s.id = attendance.schedule_id and s.teacher_id = auth.uid())
);
create policy attendance_insert on public.attendance for insert to authenticated with check (
  public.is_admin()
  or exists (select 1 from public.schedules s where s.id = attendance.schedule_id and s.teacher_id = auth.uid())
);
create policy attendance_update on public.attendance for update to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.schedules s where s.id = attendance.schedule_id and s.teacher_id = auth.uid())
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.schedules s where s.id = attendance.schedule_id and s.teacher_id = auth.uid())
  );
create policy attendance_delete on public.attendance for delete to authenticated using (public.is_admin());

-- الدرجات: الطالب درجاته، المعلم طلاب الشعب التي يدرّسها، المسؤول الكل
create policy grade_records_read on public.grade_records for select to authenticated using (
  public.is_admin()
  or student_id = auth.uid()
  or (public.app_role() = 'Teacher' and public.teaches_section(public.section_of(student_id)))
);
create policy grade_records_insert on public.grade_records for insert to authenticated with check (
  public.is_admin()
  or (public.app_role() = 'Teacher' and public.teaches_section(public.section_of(student_id)))
);
create policy grade_records_update on public.grade_records for update to authenticated
  using (public.is_admin() or (public.app_role() = 'Teacher' and public.teaches_section(public.section_of(student_id))))
  with check (public.is_admin() or (public.app_role() = 'Teacher' and public.teaches_section(public.section_of(student_id))));
create policy grade_records_delete on public.grade_records for delete to authenticated using (public.is_admin());

-- المصادر التعليمية
create policy resources_read on public.resources for select to authenticated using (
  public.is_admin()
  or teacher_id = auth.uid()
  or (public.app_role() = 'Student' and section_id = public.my_section())
);
create policy resources_insert on public.resources for insert to authenticated with check (
  public.app_role() = 'Teacher' and teacher_id = auth.uid() and public.teaches_section(section_id)
);
create policy resources_delete on public.resources for delete to authenticated using (
  public.is_admin() or teacher_id = auth.uid()
);

-- الملاحظات: المعلم يرسل لطلاب شعبه، الطالب يقرأ ملاحظاته
create policy feedbacks_read on public.feedbacks for select to authenticated using (
  public.is_admin() or teacher_id = auth.uid() or student_id = auth.uid()
);
create policy feedbacks_insert on public.feedbacks for insert to authenticated with check (
  public.app_role() = 'Teacher' and teacher_id = auth.uid()
  and public.teaches_section(public.section_of(student_id))
);
create policy feedbacks_delete on public.feedbacks for delete to authenticated using (
  public.is_admin() or teacher_id = auth.uid()
);

-- الأخبار: يقرأها كل مستخدم فعّال حسب الجمهور المستهدف، ويديرها المسؤول فقط
create policy announcements_read on public.announcements for select to authenticated using (
  public.is_admin()
  or audience = 'all'
  or (audience = 'students' and public.app_role() = 'Student')
  or (audience = 'teachers' and public.app_role() = 'Teacher')
);
create policy announcements_write on public.announcements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 7) التخزين: حاوية خاصة للمصادر التعليمية (مسار الملف: <معرّف المعلم>/<ملف>)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('resources', 'resources', false)
on conflict (id) do nothing;

drop policy if exists resources_files_read   on storage.objects;
drop policy if exists resources_files_insert on storage.objects;
drop policy if exists resources_files_delete on storage.objects;

create policy resources_files_read on storage.objects for select to authenticated
  using (bucket_id = 'resources' and public.app_role() is not null);
create policy resources_files_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'resources' and public.app_role() = 'Teacher'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy resources_files_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'resources'
    and (public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text)
  );

-- =====================================================================
-- 8) أول مسؤول (نفّذ هذا الجزء بعد إنشاء المستخدم من لوحة Supabase)
--
--   أ) Authentication ► Users ► Add user ► Create new user
--        Email:    admin@school.local        (أو اسم المستخدم الذي تريده @school.local)
--        Password: كلمة مرور قوية
--        فعّل خيار Auto Confirm User
--
--   ب) ثم شغّل الاستعلام التالي (غيّر البريد/الاسم إن لزم):
--
--   insert into public.profiles (id, role, username, first_name, last_name)
--   select id, 'Admin', 'admin', 'مدير', 'النظام'
--   from auth.users where email = 'admin@school.local';
--
--   بعدها تسجّل الدخول من الموقع باسم المستخدم admin.
-- =====================================================================
