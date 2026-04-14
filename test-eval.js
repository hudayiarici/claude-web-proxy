const str = `"printf(\\"%s\\n\\", str);"`; // If valid JSON
const badStr = `"printf(\"%s\\n\", str);"`; // ReactMarkdown stripped the escape from "
console.log("badStr Literal:", badStr);

try {
  let doc = eval('(' + badStr + ')');
  console.log("EVAL OK!", doc);
} catch(e) {
  console.log("EVAL ERR:", e.message);
}
