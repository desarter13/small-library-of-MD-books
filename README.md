# Полка — небольшая библиотека

Статический сайт для чтения и скачивания книг в формате Markdown.

- GitHub Pages публикует сайт и хранит исходные .md-файлы книг.
- Supabase хранит метаданные каталога: название, автор, описание, год и путь к файлу.
- Чтение происходит в браузере; кнопка скачивания отдаёт оригинальный Markdown-файл.
- Резервный каталог находится в data/books.json, поэтому библиотека остаётся доступной, даже если Supabase временно недоступен.

## Публикация на GitHub Pages

1. Откройте Settings → Pages в репозитории.
2. В разделе Build and deployment выберите Source: GitHub Actions.
3. Workflow из .github/workflows/deploy.yml будет публиковать сайт при каждом push в main.
4. Адрес сайта: https://desarter13.github.io/small-library-of-MD-books/

Репозиторий и сайт публичные, поэтому опубликованные книги доступны всем посетителям.

## Подключение Supabase

1. Выполните SQL из supabase/migrations/202612270001_create_books_catalog.sql в SQL Editor проекта Supabase.
2. Скопируйте Project URL и publishable key из Supabase Dashboard.
3. Впишите их в config.js. Публичный publishable key допустимо использовать в браузере только вместе с RLS и ограниченными правами. Никогда не помещайте сюда secret или service_role key.
4. Таблица public.books открыта посетителям только на чтение опубликованных книг. Запись и изменение каталога выполняются через Dashboard/SQL, а не из браузера.

Если в Data API отключён доступ к таблице books, включите её в Settings → API → Data API. Для таблицы уже выданы минимальные права SELECT ролям anon и authenticated.

## Добавление книги

1. Добавьте Markdown-файл в корень репозитория или отдельную папку.
2. Добавьте строку с метаданными в таблицу public.books.
3. Обновите data/books.json, чтобы книга присутствовала и в резервном каталоге.
4. Убедитесь, что file_path точно совпадает с путём и именем файла в репозитории.

Для обложки пока используется типографическая карточка, отдельные изображения не обязательны.

## Локальный просмотр

Запустите любой статический HTTP-сервер из корня проекта. Например: python -m http.server 8000
Затем откройте http://localhost:8000.


## Automatic book catalogue sync

When a new or changed Markdown file is pushed to main, GitHub Actions scans Markdown files and synchronizes their metadata to public.books in Supabase. The website reads its live catalogue from Supabase, so manually editing data/books.json is no longer required (that file remains a fallback if Supabase is unavailable).

### One-time secret setup

1. In Supabase Dashboard, open Project Settings → API Keys and copy the service_role secret key.
2. In GitHub, open Settings → Secrets and variables → Actions → New repository secret.
3. Name the secret SUPABASE_SERVICE_ROLE_KEY and paste the service_role key as its value.
4. Never put this secret in config.js, Markdown files, or any public repository file.
5. Run Actions → Sync Markdown books to Supabase → Run workflow once to sync the existing collection.

### Optional book metadata

A Markdown file can simply be added to the repository. The script attempts to infer title, author, and year from its opening lines. For precise metadata, add YAML front matter:

~~~yaml
---
title: Book title
author: Author name
year: 2024
language: ru
category: Theology
description: A short description.
published: true
sort_order: 20
---
~~~

Files README.md, CHANGELOG.md, CONTRIBUTING.md, LICENSE.md and Markdown files under .github/ or supabase/ are excluded. Existing books are updated by their stable id; new files are inserted automatically.
