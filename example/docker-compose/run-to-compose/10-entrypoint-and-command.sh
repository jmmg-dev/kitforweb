docker run -d --name backup --entrypoint /bin/sh -v backups:/backups alpine:3.20 -c "while true; do date >> /backups/log.txt; sleep 60; done"

docker run -d --name one-word redis:7 redis-server
