import openai
from openai import OpenAI

client = OpenAI(api_key="test")

# Basic chat — should be detected as OpenAI.chat.completions.create
response = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "Hello"}],
    temperature=0.7
)
print(response.choices[0].message.content)
