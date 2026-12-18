select employee_id, last_name, nvl(commission_pct, 0) as commission from employees where department_id = :dept_id and rownum <= 10;
begin update employees set salary = salary * 1.05 where department_id = :dept_id; commit; end;
