// 1. One backslash and n
let validJson1 = '{"content":"printf(\\"%s\\n\\");"}';
console.log("JSON STRING 1:", validJson1);
let parsed1 = JSON.parse(validJson1);
console.log("PARSED 1:", parsed1.content, "LENGTH:", parsed1.content.length);

// 2. Two backslashes and n
let validJson2 = '{"content":"printf(\\"%s\\\\n\\");"}';
console.log("JSON STRING 2:", validJson2);
let parsed2 = JSON.parse(validJson2);
console.log("PARSED 2:", parsed2.content, "LENGTH:", parsed2.content.length);

