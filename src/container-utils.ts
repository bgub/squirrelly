import SqrlErr from './err'

export function errWithBlocksOrFilters(
  name: string,
  blocks: Array<any> | false, // false means don't check
  filters: Array<any> | false,
  native?: boolean
) {
  if (blocks && blocks.length > 0) {
    throw SqrlErr((native ? 'Native' : '') + "Helper '" + name + "' doesn't accept blocks")
  }
  if (filters && filters.length > 0) {
    throw SqrlErr((native ? 'Native' : '') + "Helper '" + name + "' doesn't accept filters")
  }
}

/* ASYNC LOOP FNs */
export function asyncArrLoop(
  arr: Array<any>,
  index: number,
  fn: Function,
  res: string,
  cb: Function,
  onError: Function
) {
  if (index < arr.length) {
    fn(arr[index], index)
      .then(function (val: string) {
        asyncArrLoop(arr, index + 1, fn, res + val, cb, onError)
      })
      .catch(onError)
  } else {
    cb(res)
  }
}

export function asyncObjLoop(
  obj: { [index: string]: any },
  keys: Array<string>,
  index: number,
  fn: Function,
  res: string,
  cb: Function,
  onError: Function
) {
  if (index < keys.length) {
    fn(keys[index], obj[keys[index]])
      .then(function (val: string) {
        asyncObjLoop(obj, keys, index + 1, fn, res + val, cb, onError)
      })
      .catch(onError)
  } else {
    cb(res)
  }
}

var escMap: EscapeMap = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

export function replaceChar(s: string): string {
  return escMap[s]
}

export function XMLEscape(str: unknown) {
  // To deal with XSS. Based on Escape implementations of Mustache.JS and Marko, then customized.
  var newStr = String(str)
  if (/[&<>"']/.test(newStr)) {
    return newStr.replace(/[&<>"']/g, replaceChar)
  } else {
    return newStr
  }
}

/* INTERFACES */
interface EscapeMap {
  '&': '&amp;'
  '<': '&lt;'
  '>': '&gt;'
  '"': '&quot;'
  "'": '&#39;'
  [index: string]: string
}
