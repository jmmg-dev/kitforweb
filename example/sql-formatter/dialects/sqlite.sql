create table if not exists notes (id integer primary key autoincrement, title text not null, body text, created_at text default (datetime('now')));
insert or replace into notes (id, title) values (1, 'Hello');
select id, title from notes where title like '%hello%' collate nocase;
