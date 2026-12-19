docker run -d --name ollama --gpus all -p 11434:11434 -v ollama:/root/.ollama ollama/ollama
docker run -d --name jupyter --gpus 2 -p 8888:8888 quay.io/jupyter/pytorch-notebook
