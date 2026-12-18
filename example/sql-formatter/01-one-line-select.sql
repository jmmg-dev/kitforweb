select id, name, email from users where active = true and created_at >= '2026-01-01' order by created_at desc limit 20;
