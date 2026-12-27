-- Public catalogue for the Markdown library. Book files remain in GitHub.
create table if not exists public.books (
  id text primary key,
  title text not null,
  author text,
  description text,
  year integer,
  language text not null default 'ru',
  category text,
  file_path text not null,
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.books enable row level security;
revoke all on table public.books from anon, authenticated;
grant select on table public.books to anon, authenticated;
drop policy if exists "Public can read published books" on public.books;
create policy "Public can read published books"
  on public.books for select to anon, authenticated
  using (is_published = true);
insert into public.books (id,title,author,description,year,language,category,file_path,is_published,sort_order)
values (
  'domashnyaya-tserkov',
  'Домашняя церковь, исполняющая волю Бога',
  'Чхе Ён Ги',
  'Книга о библейских основаниях домашней церкви, её жизни, служении и ученичестве.',
  2010,'ru','Экклесиология',
  'Домашняя_церковь_исполняющая_волю_Бога.md',true,10
)
on conflict (id) do update set
  title=excluded.title,author=excluded.author,description=excluded.description,year=excluded.year,
  language=excluded.language,category=excluded.category,file_path=excluded.file_path,
  is_published=excluded.is_published,sort_order=excluded.sort_order,updated_at=now();