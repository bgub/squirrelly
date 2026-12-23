/* global it, expect, describe */

import * as Sqrl from '../src/index'

function resolveAfter2Seconds (val: string): Promise<string> {
  return new Promise(resolve => {
    setTimeout(() => {
      resolve(val)
    }, 20)
  })
}

async function asyncTest () {
  const result = await resolveAfter2Seconds('HI FROM ASYNC')
  return result
}

async function asyncFilter (val: string) {
  const result = await resolveAfter2Seconds(val.toUpperCase())
  return result
}

Sqrl.filters.define('upper', asyncFilter)

// TODO: update HelperFunction to allow async funcs

Sqrl.helpers.define('async-test', asyncTest)

describe('Async Render checks', () => {
  describe('Async works', () => {
    it('Simple template compiles asynchronously', async () => {
      expect(
        await Sqrl.render('Hi {{it.name}}', { name: 'Ada Lovelace' }, { async: true })
      ).toEqual('Hi Ada Lovelace')
    })
    it('Async helper works', async () => {
      expect(
        await Sqrl.render('{{@async async-test()/}}', { name: 'Ada Lovelace' }, { async: true })
      ).toEqual('HI FROM ASYNC')
    })

    it('Async filter works', async () => {
      expect(
        await Sqrl.render('{{it.val | async upper}}', { val: 'lowercase' }, { async: true })
      ).toEqual('LOWERCASE')
    })

    it('Async helper works with callback', done => {
      function cb (err: Error | null, res?: string) {
        try {
          expect(res).toBe('HI FROM ASYNC')
          done()
        } catch (error) {
          done(error)
        }
      }

      Sqrl.render('{{@async async-test()/}}', { name: 'Ada Lovelace' }, { async: true }, cb)
    })
  })
})

describe('Async Loops', () => {
  it('Looping over async array', async () => {
    var asyncLoopTemplate = `
{{@async each([1,2,3])}}
{{@async async-test() /}},
{{/each}}`
    expect(await Sqrl.render(asyncLoopTemplate, {}, { async: true })).toEqual(
      '\nHI FROM ASYNC,\nHI FROM ASYNC,\nHI FROM ASYNC,\n'
    )
  })

  it('Looping over object', async () => {
    var asyncLoopTemplate = `
{{@async foreach(it) => key, val}}
{{@async async-test() /}},{{key}},{{val}}

{{/foreach}}`
    expect(
      await Sqrl.render(asyncLoopTemplate, { key1: 'prop1', key2: 'prop2' }, { async: true })
    ).toEqual('\nHI FROM ASYNC,key1,prop1\nHI FROM ASYNC,key2,prop2\n')
  })

  // Stops a loop that runs past the end instead of letting it run forever
  async function failAfterFirstCall (calls: Array<unknown>) {
    calls.push(1)
    if (calls.length > 1) throw new Error('ran past the end')
    return ''
  }

  it('Looping over an empty array renders nothing', async () => {
    Sqrl.filters.define('count', failAfterFirstCall)
    var calls: Array<unknown> = []

    expect(
      await Sqrl.render(
        '[{{@async each(it.items) => item}}{{it.calls | async count}}{{/each}}]',
        { items: [], calls: calls },
        { async: true }
      )
    ).toEqual('[]')
    expect(calls.length).toEqual(0)
  })

  it('Looping over a value without a length renders nothing', async () => {
    Sqrl.filters.define('count', failAfterFirstCall)
    var calls: Array<unknown> = []

    expect(
      await Sqrl.render(
        '[{{@async each(it.items) => item}}{{it.calls | async count}}{{/each}}]',
        { items: new Set([1]), calls: calls },
        { async: true }
      )
    ).toEqual('[]')
    expect(calls.length).toEqual(0)
  })

  it('Looping over an empty object renders nothing', async () => {
    Sqrl.filters.define('count', failAfterFirstCall)
    var calls: Array<unknown> = []

    expect(
      await Sqrl.render(
        '[{{@async foreach(it.items) => key, val}}{{it.calls | async count}}{{/foreach}}]',
        { items: {}, calls: calls },
        { async: true }
      )
    ).toEqual('[]')
    expect(calls.length).toEqual(0)
  })

  it('An error in the body of an array loop rejects', async () => {
    await expect(
      Sqrl.render(
        '{{@async each(it.items) => item}}{{item.a.b}}{{/each}}',
        { items: [{ a: { b: 1 } }, {}] },
        { async: true }
      )
    ).rejects.toThrow(TypeError)
  })

  it('An error in the body of an object loop rejects', async () => {
    await expect(
      Sqrl.render(
        '{{@async foreach(it.items) => key, val}}{{val.a.b}}{{/foreach}}',
        { items: { x: { a: { b: 1 } }, y: {} } },
        { async: true }
      )
    ).rejects.toThrow(TypeError)
  })
})
