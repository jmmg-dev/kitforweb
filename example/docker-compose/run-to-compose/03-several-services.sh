# Redis, the API and the web, on a network that already exists
docker run -d --name cache --network shop --network-alias redis redis:7-alpine

docker run -d --name api --network shop -p 3000:3000 -e REDIS_URL=redis://redis:6379 ghcr.io/acme/api:2.4.1

docker run -d --name web --network shop -p 80:80 -p 443:443 nginx:1.27 && docker run -d --network shop nginx:1.27
