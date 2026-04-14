let payload = `{"content": "printf(\\"She said \\\\\\\"Hello\\\\\\\" \\\\n\\");"}`;
console.log("PAYLOAD:", payload);

let parsed = JSON.parse(payload);
console.log("MEMORY CONTENT:");
console.log(parsed.content);

let code = parsed.content;
let escapeTriggered = false;
for (let i = 0; i < code.length; i++) {
  if (code[i] === '\\') escapeTriggered = true;
}
console.log("Did it contain a literal backslash in memory?", escapeTriggered);

