docker run -d --name worker \
  -m 512m --memory-reservation 256m --cpus 1.5 --cpu-shares 512 --shm-size 128m \
  --ulimit nofile=1024:4096 --ulimit nproc=256 \
  --sysctl net.core.somaxconn=1024 \
  --cap-drop ALL --cap-add NET_BIND_SERVICE \
  --security-opt no-new-privileges:true \
  --read-only --init --user 1000:1000 \
  --stop-signal SIGINT --stop-timeout 30 \
  --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \
  acme/worker:3.2
