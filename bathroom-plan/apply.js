// Applies one change to the list. The server and the page both run this exact function
// (the page gets its source text), so keep it free of imports and inner named functions.
export function applyChange(items, op) {
  var i = items.findIndex((x) => x.id === op.id);
  if (op.t === "add") {
    if (i < 0) items.push({ id: op.id, text: op.text, done: false, note: "" });
    return;
  }
  if (i < 0) return;
  if (op.t === "done") items[i].done = op.value;
  if (op.t === "del") items.splice(i, 1);
  if (op.t === "note") {
    var now = items[i].note;
    // Changed on another device meanwhile: keep both texts rather than lose one.
    if (now === op.base || op.value.includes(now)) items[i].note = op.value;
    else if (!now.includes(op.value)) items[i].note = now + "\n" + op.value;
  }
  if (op.t === "move") {
    var item = items.splice(i, 1)[0];
    var after = items.findIndex((x) => x.id === op.after);
    items.splice(op.after === null ? 0 : after < 0 ? op.at : after + 1, 0, item);
  }
}
