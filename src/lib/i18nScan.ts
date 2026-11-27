import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !/(pt|i18nScan|i18n)\.ts$/.test(name)) out.push(p)
  }
  return out
}

/** The first argument of a call whose "(" is at `open`: everything up to the top-level "," or ")". */
function firstArgument(src: string, open: number): string {
  let depth = 0
  let quote: string | null = null
  for (let i = open + 1; i < src.length; i++) {
    const c = src[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = null
      continue
    }
    if (c === "'" || c === '"' || c === '`') quote = c
    else if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) return src.slice(open + 1, i)
      depth--
    } else if (c === ',' && depth === 0) return src.slice(open + 1, i)
  }
  return src.slice(open + 1)
}

/** Every string literal inside `expr` (single, double, or template without ${}). */
function literals(expr: string): string[] {
  const found: string[] = []
  const re = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|`((?:\\.|[^`\\$])*)`/g
  for (let m = re.exec(expr); m; m = re.exec(expr)) {
    found.push((m[1] ?? m[2] ?? m[3]).replace(/\\(['"`\\])/g, '$1'))
  }
  return found
}

/** All English strings passed to `t(...)` / `tt(...)` in the app source. */
export function scanTranslationKeys(srcDir = 'src'): Map<string, string[]> {
  const keys = new Map<string, string[]>()
  for (const file of walk(srcDir)) {
    const src = readFileSync(file, 'utf8')
    const re = /(?<![\w.$])tt?\(/g
    for (let m = re.exec(src); m; m = re.exec(src)) {
      for (const lit of literals(firstArgument(src, m.index + m[0].length - 1))) {
        if (!keys.has(lit)) keys.set(lit, [])
        keys.get(lit)!.push(file)
      }
    }
  }
  return keys
}
