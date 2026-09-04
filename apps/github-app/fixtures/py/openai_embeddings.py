from openai import OpenAI

client = OpenAI()

# Embeddings
emb = client.embeddings.create(
    model="text-embedding-3-small",
    input="Hello world"
)
