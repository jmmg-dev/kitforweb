create table orders (id serial primary key, customer_id integer not null references customers(id) on delete cascade, status varchar(20) not null default 'pending' check (status in ('pending', 'paid', 'shipped', 'cancelled')), total numeric(10, 2) not null, created_at timestamp not null default now());
create index idx_orders_customer on orders (customer_id, created_at desc);
alter table orders add column notes text;
