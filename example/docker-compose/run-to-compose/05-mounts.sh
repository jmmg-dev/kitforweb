docker run -d --name files \
  --mount type=bind,source=/srv/data,target=/data,readonly \
  --mount type=volume,src=uploads,dst=/uploads \
  --mount type=tmpfs,target=/cache \
  --tmpfs /run:size=64m \
  -v logs:/var/log/app \
  -v /etc/localtime:/etc/localtime:ro \
  -v /anonymous \
  acme/files:1.0
