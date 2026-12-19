docker run -d --name proxy --network host traefik:v3.1

docker run -d --name app --hostname app.local \
  --add-host host.docker.internal:host-gateway --add-host db.local:10.0.0.5 \
  --dns 1.1.1.1 --dns 8.8.8.8 --dns-search example.com \
  --expose 9000 -p 53:53/udp -p 7000-7005:7000-7005 \
  acme/app
