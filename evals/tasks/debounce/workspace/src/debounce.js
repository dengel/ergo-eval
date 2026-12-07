function debounce(fn, wait, options = {}) {
  let timer = null;
  let lastArgs;
  let lastThis;
  let result;

  function invoke() {
    timer = null;
    const args = lastArgs;
    const receiver = lastThis;
    lastArgs = undefined;
    lastThis = undefined;
    result = fn.apply(receiver, args);
    return result;
  }

  function debounced(...args) {
    lastArgs = args;
    lastThis = this;
    if (timer) clearTimeout(timer);
    timer = setTimeout(invoke, wait);
    return result;
  }

  debounced.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastArgs = undefined;
    lastThis = undefined;
  };

  return debounced;
}

module.exports = { debounce };
