docker run -d --name dev -v "$(pwd)":/app -v $(pwd)/logs:/logs -v `pwd`/tmp:/tmp -v "${PWD}/cache:/cache" -e 'LITERAL=$(pwd)' node:22-alpine
