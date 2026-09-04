import google.generativeai as genai

genai.configure(api_key="test")
model = genai.GenerativeModel("gemini-1.0-pro")

result = model.generate_content("Hello")
print(result.text)

# Also test generate_content vs generateContent snake_case
result2 = model.generate_content("Second hello")
