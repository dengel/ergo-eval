const PUNCTUATORS = ["===", "!==", "==", "!=", "<=", ">=", "&&", "||", "+", "-", "*", "/", "%", "<", ">", "!", "?", ":", "(", ")", ".", ","];

function tokenize(input) {
  if (typeof input !== "string") throw new TypeError("input must be a string");
  const tokens = [];
  let index = 0;
  while (index < input.length) {
    const char = input[index];
    if (/\s/.test(char)) { index += 1; continue; }
    if (/\d/.test(char) || (char === "." && /\d/.test(input[index + 1] || ""))) {
      const match = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(input.slice(index));
      if (!match) throw new SyntaxError(`Invalid number at ${index}`);
      tokens.push({ type: "number", value: Number(match[0]), position: index });
      index += match[0].length;
      continue;
    }
    if (char === '"' || char === "'") {
      const quote = char;
      const start = index++;
      let value = "";
      let closed = false;
      while (index < input.length) {
        const current = input[index++];
        if (current === quote) { closed = true; break; }
        if (current === "\\") {
          if (index >= input.length) break;
          const escaped = input[index++];
          const escapes = { n: "\n", r: "\r", t: "\t", "\\": "\\", '"': '"', "'": "'" };
          value += Object.prototype.hasOwnProperty.call(escapes, escaped) ? escapes[escaped] : escaped;
        } else value += current;
      }
      if (!closed) throw new SyntaxError(`Unterminated string at ${start}`);
      tokens.push({ type: "string", value, position: start });
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      const match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(input.slice(index));
      tokens.push({ type: "identifier", value: match[0], position: index });
      index += match[0].length;
      continue;
    }
    const punctuator = PUNCTUATORS.find((item) => input.startsWith(item, index));
    if (!punctuator) throw new SyntaxError(`Unexpected character at ${index}`);
    tokens.push({ type: punctuator, value: punctuator, position: index });
    index += punctuator.length;
  }
  tokens.push({ type: "eof", value: null, position: input.length });
  return tokens;
}

function parse(input) {
  const tokens = tokenize(input);
  let index = 0;
  const peek = () => tokens[index];
  const consume = (type) => {
    if (peek().type !== type) {
      throw new SyntaxError(`Expected ${type} at ${peek().position}`);
    }
    return tokens[index++];
  };
  const PRECEDENCE = {
    "||": 1,
    "&&": 2,
    "==": 3,
    "!=": 3,
    "<": 4,
    "<=": 4,
    ">": 4,
    ">=": 4,
    "+": 5,
    "-": 5,
    "*": 6,
    "/": 6,
    "%": 6,
  };

  function expression(minPrecedence = 0) {
    let left = unary();
    while (PRECEDENCE[peek().type] >= minPrecedence) {
      const operator = tokens[index++].type;
      const right = expression(PRECEDENCE[operator] + 1);
      left = { type: "binary", operator, left, right };
    }
    if (minPrecedence === 0 && peek().type === "?") {
      index += 1;
      const consequent = expression();
      consume(":");
      const alternate = expression();
      return { type: "conditional", test: left, consequent, alternate };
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
    if (token.type === "number" || token.type === "string") {
      index += 1;
      return { type: "literal", value: token.value };
    }
    if (token.type === "identifier") {
      index += 1;
      if (token.value === "true") return { type: "literal", value: true };
      if (token.value === "false") return { type: "literal", value: false };
      if (token.value === "null") return { type: "literal", value: null };
      let node = { type: "variable", name: token.value };
      while (true) {
        if (peek().type === ".") {
          index += 1;
          node = { type: "member", object: node, property: consume("identifier").value };
        } else if (peek().type === "(") {
          index += 1;
          const args = [];
          if (peek().type !== ")") {
            do {
              args.push(expression());
            } while (peek().type === "," && index++);
          }
          consume(")");
          node = { type: "call", callee: node, arguments: args };
        } else break;
      }
      return node;
    }
    if (token.type === "(") {
      index += 1;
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
  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  function run(node) {
    if (node.type === "literal") return node.value;
    if (node.type === "variable") {
      if (!hasOwn(context, node.name)) throw new ReferenceError(`Unknown variable: ${node.name}`);
      return context[node.name];
    }
    if (node.type === "member") {
      const object = run(node.object);
      if (object == null) throw new TypeError("Cannot read properties of null or undefined");
      return object[node.property];
    }
    if (node.type === "call") {
      let receiver;
      let fn;
      if (node.callee.type === "member") {
        receiver = run(node.callee.object);
        if (receiver == null) throw new TypeError("Cannot read properties of null or undefined");
        fn = receiver[node.callee.property];
      } else {
        fn = run(node.callee);
      }
      if (typeof fn !== "function") throw new ReferenceError("Value is not callable");
      return fn.apply(receiver, node.arguments.map(run));
    }
    if (node.type === "conditional") {
      return run(node.test) ? run(node.consequent) : run(node.alternate);
    }
    if (node.type === "unary") {
      const value = run(node.argument);
      if (node.operator === "!") return !value;
      if (node.operator === "-") return -value;
      return +value;
    }
    if (node.type === "binary") {
      if (node.operator === "&&") {
        const left = run(node.left);
        return left ? run(node.right) : left;
      }
      if (node.operator === "||") {
        const left = run(node.left);
        return left ? left : run(node.right);
      }
      const left = run(node.left);
      const right = run(node.right);
      if (node.operator === "+") return left + right;
      if (node.operator === "-") return left - right;
      if (node.operator === "*") return left * right;
      if (node.operator === "/") {
        if (right === 0) throw new RangeError("Division by zero");
        return left / right;
      }
      if (node.operator === "%") {
        if (right === 0) throw new RangeError("Modulo by zero");
        return left % right;
      }
      if (node.operator === "==") return left === right;
      if (node.operator === "!=") return left !== right;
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
