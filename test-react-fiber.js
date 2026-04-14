// Just a placeholder to brainstorm how to extract from Fiber
function getReactProps(el) {
   for (const key in el) {
       if (key.startsWith('__reactFiber$')) return el[key];
   }
   return null;
}
