const results = [];
const seenJson = new Set();
// 1. the parser evaluates rawHtml
let json1 = {"name": "Write", "input": {"content": "Hello\nWorld"}};
// 2. the parser evaluates text
let json2 = {"name": "Write", "input": {"content": "Hello\nWorld"}};

const s1 = JSON.stringify(json1);
if (!seenJson.has(s1)) { seenJson.add(s1); results.push(json1); }

const s2 = JSON.stringify(json2);
if (!seenJson.has(s2)) { seenJson.add(s2); results.push(json2); }

console.log("length:", results.length);
