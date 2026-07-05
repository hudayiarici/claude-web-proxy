const claudeEmits = `{"name":"Write","input":{"content":"printf(\\"%s\\n\\", str);"}}`;
console.log("Claude Emitted:", claudeEmits);

const parsed = JSON.parse(claudeEmits);
console.log("Parsed content property:", parsed.input.content);

const reSerialized = JSON.stringify(parsed);
console.log("Reserialized for SSE:", reSerialized);
