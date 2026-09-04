import openai

client = openai.OpenAI(api_key="test")

# Legacy completions
result = client.completions.create(
    model="gpt-3.5-turbo",
    prompt="test prompt"
)
