select id, name, email
from Users
where active = TRUE
order by name
limit 50;
