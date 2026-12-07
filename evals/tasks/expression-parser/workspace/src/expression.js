function tokenize(input) {
  const tokens = [];
  let index = 0;
  while (index < input.length) {
    const char = input[index];
    if (/\s/.test(char)) { index += 1; continue; }
    if (/\d/.test(char)) {
      const match = /^\d+(?:\.\d+)?/.exec(input.slice(index));
      tokens.push({ type: "number", value: Number(match[0]), position: index });
      index += match[0].length;
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      const match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(input.slice(index));
      tokens.push({ type: "identifier", value: match[0], position: index });
      index += match[0].length;
      continue;
    }
    const two = input.slice(index, index + 2);
    if (["==", "!=", "<=", ">=", "&&", "||"].includes(two)) {
      tokens.push({ type: two, value: two, position: index });
      index += 2;
      continue;
    }
    if ("+-*/%<>!?:().,".includes(char)) {
      tokens.push({ type: char, value: char, position: index });
      index += 1;
      continue;
    }
    throw new SyntaxError(`Unexpected character at ${index}`);
  }
  tokens.push({ type: "eof", value: null, position: input.length });
  return tokens;
}

function parse(input) {
  const tokens = tokenize(input);
  let index = 0;
  const peek = () => tokens[index];
  const consume = (type) => {
    if (peek().type !== type) throw new SyntaxError(`Expected ${type}`);
    return tokens[index++];
  };
  function expression(minPrecedence = 0) {
    let left = unary();
    const precedences = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, "<=": 4, ">": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6 };
    while (precedences[peek().type] >= minPrecedence) {
      const operator = tokens[index++].type;
      const right = expression(precedences[operator] + 1);
      left = { type: "binary", operator, left, right };
    }
    return left;
  }
  function unary() {
    if (["!", "-", "+"].includes(peek().type)) {
      const operator = tokens[index++].type;
      return { type: "unary", operator, argument: unary() };
    }
    return primary();
  }
  function primary() {
    const token = peek();
    if (token.type === "number") { index++; return { type: "literal", value: token.value }; }
    if (token.type === "identifier") {
      index++;
      if (token.value === "true") return { type: "literal", value: true };
      if (token.value === "false") return { type: "literal", value: false };
      if (token.value === "null") return { type: "literal", value: null };
      let node = { type: "variable", name: token.value };
      while (true) {
        if (peek().type === ".") {
          index++;
          node = { type: "member", object: node, property: consume("identifier").value };
        } else if (peek().type === "(") {
          index++;
          const args = [];
          if (peek().type !== ")") {
            do { args.push(expression()); } while (peek().type === "," && index++);
          }
          consume(")");
          node = { type: "call", callee: node, arguments: args };
        } else break;
      }
      return node;
    }
    if (token.type === "(") {
      index++;
      const node = expression();
      consume(")");
      return node;
    }
    throw new SyntaxError(`Unexpected token at ${token.position}`);
  }
  const ast = expression();
  if (peek().type !== "eof") throw new SyntaxError(`Unexpected token at ${peek().position}`);
  return ast;
}

function evaluate(input, context = {}) {
  const ast = parse(input);
  function run(node) {
    if (node.type === "literal") return node.value;
    if (node.type === "variable") {
      if (!(node.name in context)) throw new ReferenceError(`Unknown variable: ${node.name}`);
      return context[node.name];
    }
    if (node.type === "member") {
      const object = run(node.object);
      return object[node.property];
    }
    if (node.type === "call") {
      const fn = run(node.callee);
      return fn(...node.arguments.map(run));
    }
    if (node.type === "unary") {
      const value = run(node.argument);
      if (node.operator === "!") return !value;
      if (node.operator === "-") return -value;
      return +value;
    }
    if (node.type === "binary") {
      if (node.operator === "&&") return run(node.left) && run(node.right);
      if (node.operator === "||") return run(node.left) || run(node.right);
      const left = run(node.left);
      const right = run(node.right);
      if (node.operator === "+") return left + right;
      if (node.operator === "-") return left - right;
      if (node.operator === "*") return left * right;
      if (node.operator === "/") return left / right;
      if (node.operator === "%") return left % right;
      if (node.operator === "==") return left == right;
      if (node.operator === "!=") return left != right;
      if (node.operator === "<") return left < right;
      if (node.operator === "<=") return left <= right;
      if (node.operator === ">") return left > right;
      if (node.operator === ">=") return left >= right;
    }
    throw new Error("Unknown AST node");
  }
  return run(ast);
}

module.exports = { tokenize, parse, evaluate };
