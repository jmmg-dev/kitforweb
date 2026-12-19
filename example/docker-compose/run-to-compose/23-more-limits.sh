docker run -d --name limits \
  --pids-limit 200 --memory 512m --memory-swap 1g --memory-swappiness 10 --oom-score-adj -500 \
  --cpuset-cpus 0-3 --cpu-period 100000 --cpu-quota 50000 \
  --group-add audio --group-add 1001 --runtime runc --uts host \
  nginx
