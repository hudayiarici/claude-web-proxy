const payload = `{"name":"Write","input":{"content":"printf(\\"%s\\\\n\\");"}}`;
// Note: two backslashes in the payload meant to represent "\\n" object value!
console.log("PAYLOAD RECEIVED BY CLI:", payload);
const parsed = JSON.parse(payload);
console.log("FILE CONTENT WRITTEN BY CLI:", parsed.input.content.replace(/\n/g, "[NEWLINE]"));

