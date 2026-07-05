const claudeEmits = `{"name":"Write","input":{"file_path":"f.c", "content":"printf(\\"%s\\n\\", str);\\nreturn 0;"}}`;
// Notice \n inside printf is \\n. The structural newline is also \\n.

const match = claudeEmits.match(/"content"\s*:\s*"([\s\S]*?)"\s*}/);
const innerString = match[1];
console.log("innerString (literal):", innerString);

const reSerialized = JSON.stringify(innerString);
console.log("Reserialized object value:", reSerialized);
