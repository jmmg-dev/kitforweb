select id, data->>'email' as email, (data->'address'->>'city')::text as city, created_at::date from accounts where tags @> array['beta'] and id = $1 returning id;
insert into accounts (id, data) values ($1, $2::jsonb) on conflict (id) do update set data = excluded.data returning *;
