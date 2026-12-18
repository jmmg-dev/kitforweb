-- Active users of the last 30 days
select u.id, /* the display name */ u.name
from users u -- only verified accounts
where u.verified = true
  and u.last_login > current_date - interval '30 days'; /* end */
