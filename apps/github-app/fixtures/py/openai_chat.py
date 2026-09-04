from openai import OpenAI

client = OpenAI(api_key="test")

# Legacy prompt style — should be migrated to messages
response = client.completions.create(
    model="gpt-3.5-turbo",
    prompt="Hello world",
    temperature=0.9
)

# Modern
response2 = client.chat.completions.create(
    model="gpt-4",
    messages=[{"role": "user", "content": "Hello"}]
)
