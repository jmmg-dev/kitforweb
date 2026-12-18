select `u`.`id`, `u`.`name`, group_concat(distinct `r`.`name` order by `r`.`name` separator ', ') as roles from `users` `u` join `user_roles` `ur` on `ur`.`user_id` = `u`.`id` join `roles` `r` on `r`.`id` = `ur`.`role_id` group by `u`.`id` limit 10, 20;
insert into `counters` (`name`, `value`) values ('visits', 1) on duplicate key update `value` = `value` + 1;
