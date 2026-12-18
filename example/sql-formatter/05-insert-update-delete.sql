insert into users (name, email, role) values ('Ada Lovelace', 'ada@example.com', 'admin'), ('Alan Turing', 'alan@example.com', 'editor');
update users set role = 'viewer', updated_at = current_timestamp where last_login < '2025-01-01' and role <> 'admin';
delete from sessions where expires_at < current_timestamp;
