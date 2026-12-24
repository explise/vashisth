// Exact polynomial arithmetic for a small declared expression subset.
// No eval or function construction: expressions are tokenized and parsed as data.

const LIMITS = {length:160, tokens:100, degree:4, terms:24, rationalAbs:1_000_000_000};

const gcd = (a, b) => {
  a = a < 0n ? -a : a; b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a || 1n;
};
export function rational(numerator, denominator = 1n){
  let n = BigInt(numerator), d = BigInt(denominator);
  if(d === 0n)throw Error('Zero denominator');
  if(d < 0n){n = -n; d = -d;}
  const g = gcd(n, d);
  return {n: n / g, d: d / g};
}
const addR = (a, b) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
const subR = (a, b) => rational(a.n * b.d - b.n * a.d, a.d * b.d);
const mulR = (a, b) => rational(a.n * b.n, a.d * b.d);
const divR = (a, b) => {
  if(b.n === 0n)throw Error('Division by zero');
  return rational(a.n * b.d, a.d * b.n);
};
const isZero = a => a.n === 0n;
const sameR = (a, b) => a.n === b.n && a.d === b.d;

// Sparse polynomials: Map(degree -> rational).
function polyZero(){return new Map();}
function polyConst(r){const p = new Map(); if(!isZero(r))p.set(0, r); return p;}
function polyVar(){const p = new Map(); p.set(1, rational(1n)); return p;}
function polyDegree(p){
  let d = -1;
  for(const k of p.keys())if(k>d)d = k;
  return d;
}
function checkBounds(p){
  const d = polyDegree(p);
  if(d > LIMITS.degree)throw Object.assign(Error('degree-limit'), {code:'degree-limit'});
  if(p.size > LIMITS.terms)throw Object.assign(Error('term-limit'), {code:'term-limit'});
  for(const r of p.values()){
    if((r.n<0n?-r.n:r.n) > BigInt(LIMITS.rationalAbs) || r.d > BigInt(LIMITS.rationalAbs))
      throw Object.assign(Error('coefficient-limit'), {code:'coefficient-limit'});
  }
  return p;
}
function polyAdd(a, b){
  const out = new Map(a);
  for(const [k, r] of b){
    const next = addR(out.get(k) ?? rational(0n), r);
    if(isZero(next))out.delete(k); else out.set(k, next);
  }
  return checkBounds(out);
}
function polyNeg(a){
  const out = new Map();
  for(const [k, r] of a)out.set(k, rational(-r.n, r.d));
  return out;
}
function polySub(a, b){return polyAdd(a, polyNeg(b));}
function polyMul(a, b){
  const out = new Map();
  for(const [i, x] of a)for(const [j, y] of b){
    const k = i + j;
    if(k > LIMITS.degree)throw Object.assign(Error('degree-limit'), {code:'degree-limit'});
    const next = addR(out.get(k) ?? rational(0n), mulR(x, y));
    if(isZero(next))out.delete(k); else out.set(k, next);
  }
  return checkBounds(out);
}
function polyDivConstant(a, b){
  if(b.size > 1 || (b.has(0) === false && b.size > 0))throw Object.assign(Error('division-by-variable'), {code:'division-by-variable'});
  if(!b.has(0) || isZero(b.get(0)))throw Object.assign(Error('division-by-zero'), {code:'division-by-zero'});
  const c = b.get(0), out = new Map();
  for(const [k, r] of a)out.set(k, divR(r, c));
  return checkBounds(out);
}
function polyPow(a, exp){
  if(!Number.isInteger(exp) || exp < 0 || exp > LIMITS.degree)
    throw Object.assign(Error('exponent-limit'), {code:'exponent-limit'});
  let out = polyConst(rational(1n));
  for(let i = 0; i < exp; i++)out = polyMul(out, a);
  return out;
}
export function derivativeOf(p){
  const out = new Map();
  for(const [k, r] of p)if(k > 0)out.set(k - 1, mulR(r, rational(BigInt(k))));
  return checkBounds(out);
}
function evalAt(p, x){
  let total = rational(0n);
  for(const [k, r] of p){
    let power = rational(1n);
    for(let i = 0; i < k; i++)power = mulR(power, x);
    total = addR(total, mulR(r, power));
  }
  return total;
}
function samePoly(a, b){
  if(polyDegree(a) !== polyDegree(b))return false;
  for(const [k, r] of a)if(!b.has(k) || !sameR(b.get(k), r))return false;
  return true;
}
export function formatPoly(p){
  const d = polyDegree(p);
  if(d < 0)return '0';
  const parts = [];
  const strR = r => r.d === 1n ? String(r.n) : `${r.n}/${r.d}`;
  for(let k = d; k >= 0; k--){
    if(!p.has(k))continue;
    const r = p.get(k);
    const neg = r.n < 0n;
    const abs = rational(neg ? -r.n : r.n, r.d);
    const coeff = abs.d === 1n && abs.n === 1n ? '' : strR(abs);
    const term = k === 0 ? strR(abs) : (coeff + (k === 1 ? 'x' : 'x^' + k));
    parts.push((parts.length ? (neg ? ' - ' : ' + ') : (neg ? '-' : '')) + term);
  }
  return parts.join('');
}
function formatNumber(n, digits = 4){
  if(!Number.isFinite(n))return String(n);
  return String(Number(n.toFixed(digits)));
}
function evalNumber(p, x){
  let total = 0;
  for(const [k, r] of p)total += Number(r.n) / Number(r.d) * x ** k;
  return total;
}

function tokenize(text){
  const normalized = String(text)
    .replace(/[−–—]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4')
    .replace(/[×·]/g, '*').replace(/\s+/g, '');
  if(!normalized)throw Object.assign(Error('empty-expression'), {code:'syntax'});
  if(normalized.length > LIMITS.length)throw Object.assign(Error('length-limit'), {code:'length-limit'});
  if(/[^0-9x+\-*/^().]/.test(normalized))throw Object.assign(Error('unsupported-symbol'), {code:'unsupported'});
  const tokens = [];
  let i = 0;
  while(i < normalized.length){
    const ch = normalized[i];
    if(/\d/.test(ch) || ch === '.'){
      let j = i, dots = 0;
      while(j < normalized.length && (/\d/.test(normalized[j]) || normalized[j] === '.')){
        if(normalized[j] === '.')dots++;
        j++;
      }
      if(dots > 1)throw Object.assign(Error('bad-number'), {code:'syntax'});
      tokens.push({type:'num', text:normalized.slice(i, j)});
      i = j;
    }else if(ch === 'x' || ch === 'X'){
      tokens.push({type:'x', text:'x'}); i++;
    }else if('+-*/^()'.includes(ch)){
      tokens.push({type:ch, text:ch}); i++;
    }else throw Object.assign(Error('unexpected-char'), {code:'unsupported'});
    if(tokens.length > LIMITS.tokens)throw Object.assign(Error('token-limit'), {code:'token-limit'});
  }
  return tokens;
}

// Returns {ok:true, poly, source} or {ok:false, verdict:'unsupported'|'invalid', code, message}
export function parsePolynomial(source){
  const raw = String(source ?? '');
  if(/[|]|\b(?:abs|sqrt|sin|cos|tan|ln|log|exp)\b/i.test(raw))
    return {ok:false, verdict:'unsupported', code:'nonsmooth-or-nonpoly', message:'Only one-variable polynomials through degree four are supported; this expression contains a nonsmooth or non-polynomial term.'};
  if(/\bx\s*\/\s*x\b/i.test(raw) || /\/\s*\(?[^)]*x/i.test(raw))
    return {ok:false, verdict:'unsupported', code:'division-by-variable', message:'Division by a variable is outside the declared polynomial subset; cancellation is not used to verify it.'};
  let tokens;
  try{tokens = tokenize(raw);}catch(error){
    const unsupported = ['unsupported','length-limit','token-limit'].includes(error.code);
    return {ok:false, verdict:unsupported?'unsupported':'invalid', code:error.code ?? 'syntax', message:error.message};
  }
  if(tokens.length === 0 || tokens.length > LIMITS.tokens)
    return {ok:false, verdict:'unsupported', code:'token-limit', message:'Expression exceeds the token limit.'};

  let pos = 0;
  const peek = () => tokens[pos];
  const take = type => {
    const t = tokens[pos];
    if(!t || t.type !== type)throw Object.assign(Error('Expected '+type), {code:'syntax'});
    pos++; return t;
  };
  const startsPrimary = t => t && ['num','x','('].includes(t.type);

  function parseExpression(){
    let value = parseTerm();
    while(peek() && (peek().type === '+' || peek().type === '-')){
      const op = tokens[pos++].type;
      const rhs = parseTerm();
      value = op === '+' ? polyAdd(value, rhs) : polySub(value, rhs);
    }
    return value;
  }
  function parseTerm(){
    let value = parseUnary();
    while(true){
      const t = peek();
      if(!t)break;
      if(t.type === '*' || t.type === '/'){
        pos++;
        const rhs = parseUnary();
        value = t.type === '*' ? polyMul(value, rhs) : polyDivConstant(value, rhs);
      }else if(startsPrimary(t)){
        const rhs = parseUnary();
        value = polyMul(value, rhs);
      }else break;
    }
    return value;
  }
  function parseUnary(){
    if(peek()?.type === '+'){pos++; return parseUnary();}
    if(peek()?.type === '-'){pos++; return polyNeg(parseUnary());}
    return parsePower();
  }
  function parsePower(){
    let base = parsePrimary();
    if(peek()?.type === '^'){
      pos++;
      const t = peek();
      if(!t || t.type !== 'num' || !/^\d+$/.test(t.text))
        throw Object.assign(Error('Exponent must be a non-negative integer'), {code:'syntax'});
      const exp = Number(t.text);
      if(!Number.isInteger(exp) || exp > LIMITS.degree)
        throw Object.assign(Error('exponent-limit'), {code:'degree-limit'});
      pos++;
      base = polyPow(base, exp);
    }
    return base;
  }
  function parsePrimary(){
    const t = peek();
    if(!t)throw Object.assign(Error('Unexpected end of expression'), {code:'syntax'});
    if(t.type === 'num'){
      pos++;
      if(/^\d*\.\d+$|^\d+\.$/.test(t.text)){
        const [whole, frac = ''] = t.text.replace(/\.$/, '').split('.');
        const denominator = 10n ** BigInt(frac.length);
        const numerator = BigInt((whole || '0') + frac);
        return polyConst(rational(numerator, denominator));
      }
      return polyConst(rational(BigInt(t.text)));
    }
    if(t.type === 'x'){pos++; return polyVar();}
    if(t.type === '('){
      pos++;
      const value = parseExpression();
      take(')');
      return value;
    }
    throw Object.assign(Error('Unexpected token '+t.text), {code:'syntax'});
  }

  try{
    if(peek()?.type === ')')throw Object.assign(Error('Unexpected parenthesis'), {code:'syntax'});
    const poly = parseExpression();
    if(pos !== tokens.length)throw Object.assign(Error('Unexpected trailing input'), {code:'syntax'});
    checkBounds(poly);
    return {ok:true, poly, source:raw};
  }catch(error){
    const code = error.code ?? 'syntax';
    const unsupported = ['division-by-variable','degree-limit','term-limit','coefficient-limit','exponent-limit'].includes(code);
    return {ok:false, verdict:unsupported?'unsupported':'invalid', code, message:error.message || 'Invalid expression'};
  }
}

export function derivativeExpression(text){
  const parsed = parsePolynomial(text);
  if(!parsed.ok)return {ok:false, verdict:parsed.verdict, code:parsed.code, message:parsed.message};
  const expected = derivativeOf(parsed.poly);
  return {ok:true, original:formatPoly(parsed.poly), expected:formatPoly(expected), verified:true, topic:'poly', verdict:'verified',
    message:`Derivative of ${formatPoly(parsed.poly)} is ${formatPoly(expected)}.`};
}

// Compare an answer expression with the exact derivative of originalText.
export function checkDerivative(originalText, candidateText){
  const original = parsePolynomial(originalText);
  if(!original.ok)return {verdict:original.verdict, topic:'poly', code:original.code, message:`Original: ${original.message}`, verified:false};
  const candidate = parsePolynomial(candidateText);
  if(!candidate.ok)return {verdict:candidate.verdict, topic:'poly', code:candidate.code, message:`Candidate: ${candidate.message}`, verified:false};
  const expected = derivativeOf(original.poly);
  const result = {
    topic:'poly', original:formatPoly(original.poly), expected:formatPoly(expected),
    candidate:formatPoly(candidate.poly), verified:false
  };
  if(samePoly(expected, candidate.poly))
    return {...result, verdict:'verified', verified:true, message:`Exact match: d/dx(${result.original}) = ${result.expected}.`};
  // Find a concrete rational counterexample where the candidate disagrees.
  const probes = [1n,2n,0n,-1n,3n,-2n,4n,-3n];
  let witness = null;
  for(const p of probes){
    const x = rational(p);
    const expectedValue = evalAt(expected, x), got = evalAt(candidate.poly, x);
    if(!sameR(expectedValue, got)){
      witness = {
        x: Number(p),
        expected: formatNumber(Number(expectedValue.n)/Number(expectedValue.d)),
        got: formatNumber(Number(got.n)/Number(got.d))
      };
      break;
    }
  }
  if(!witness){
    for(let den = 2; den <= 12 && !witness; den++)for(let num = -12; num <= 12; num++){
      if(gcd(BigInt(num), BigInt(den)) !== 1n)continue;
      const x = rational(BigInt(num), BigInt(den));
      const expectedValue = evalAt(expected, x), got = evalAt(candidate.poly, x);
      if(!sameR(expectedValue, got)){
        witness = {x: formatNumber(num/den), expected: formatNumber(Number(expectedValue.n)/Number(expectedValue.d)), got: formatNumber(Number(got.n)/Number(got.d))};
        break;
      }
    }
  }
  return {...result, verdict:'mismatch', verified:false, witness,
    message:`Not the derivative. At x = ${witness?.x}, the derivative is ${witness?.expected} but the candidate gives ${witness?.got}.`};
}
