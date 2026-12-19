sudo docker container run -dit -p8081:80 -p8082:81 -eNODE_ENV=production --name=node-app --restart=on-failure:3 -w /app node:22-alpine npm run start
