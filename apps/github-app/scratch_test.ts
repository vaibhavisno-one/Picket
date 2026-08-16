import { CodeLocationTracker } from "./src/services/code-location-tracker.js";
import * as fs from "fs";
import * as path from "path";

// 1. TypeScript Code Test
const tsCode = `
import { OpenAI as AIClient } from "openai";
const client = new AIClient();
await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "testing 1 2 3" }]
});
`;

console.log("=== Testing TypeScript AST Analyzer ===");
const tsResults = CodeLocationTracker.scanJS("dummy.ts", tsCode);
console.log(JSON.stringify(tsResults, null, 2));

// 2. Python Code Test
const pyCode = `
import google.generativeai as genai
genai.configure(api_key="API_KEY")
model = genai.GenerativeModel('gemini-1.5-flash')
response = model.generate_content("hello")
`;

console.log("\n=== Testing Python AST Analyzer ===");
const tempFile = path.join(process.cwd(), "temp_test.py");
fs.writeFileSync(tempFile, pyCode);

CodeLocationTracker.scanPython(tempFile)
  .then((pyResults) => {
    console.log(JSON.stringify(pyResults, null, 2));
  })
  .catch((e) => {
    console.error("Python scan failed:", e);
  })
  .finally(() => {
    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
  });
