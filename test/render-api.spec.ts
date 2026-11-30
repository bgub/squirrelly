import { render, renderFile, __express, templates, compile, getConfig } from '../src/index'
import { CallbackFn } from '../src/file-handlers'
import { PartialConfig } from '../src/config'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sqrl-api-'))
const filename = path.join(directory, 'page.sqrl')
const source = 'Hi {{it.name}}'
const data = {
  name: '<b>Ben</b>',
  autoEscape: false,
  cache: true,
  options: { autoEscape: false },
  settings: { 'view options': { autoEscape: false } }
}

beforeEach(() => {
  templates.reset()
  fs.writeFileSync(filename, source)
})
afterAll(() => {
  for (const file of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, file))
  fs.rmdirSync(directory)
})

for (const mode of ['string', 'file']) {
  const invoke = (
    text: string,
    values: object,
    options?: PartialConfig | CallbackFn,
    cb?: CallbackFn
  ) => {
    if (mode === 'string') return render(text, values, options, cb)
    fs.writeFileSync(filename, text)
    return renderFile(filename, values, options, cb)
  }

  describe(mode + ' rendering API', () => {
    it('keeps render data separate from options', async () => {
      expect(await invoke(source, data)).toBe('Hi &lt;b&gt;Ben&lt;/b&gt;')
      expect(await invoke(source, data, { autoEscape: false })).toBe('Hi <b>Ben</b>')
    })

    it('accepts a callback in the third position', () => {
      const cb = jest.fn()
      invoke(source, data, cb)
      expect(cb).toHaveBeenCalledTimes(1)
      expect(cb).toHaveBeenCalledWith(null, 'Hi &lt;b&gt;Ben&lt;/b&gt;')
    })

    it('accepts explicit options and a synchronous callback', () => {
      const cb = jest.fn()
      invoke(source, data, { autoEscape: false }, cb)
      expect(cb).toHaveBeenCalledWith(null, 'Hi <b>Ben</b>')
    })

    it('supports async promises and callbacks', async () => {
      const text = 'Hi {{await Promise.resolve(it.name)}}'
      expect(await invoke(text, data, { async: true })).toBe('Hi &lt;b&gt;Ben&lt;/b&gt;')
      const cb = jest.fn()
      await invoke(text, data, { async: true }, cb)
      expect(cb).toHaveBeenCalledTimes(1)
      expect(cb).toHaveBeenCalledWith(null, 'Hi &lt;b&gt;Ben&lt;/b&gt;')
    })

    it('delivers synchronous and asynchronous failures to callbacks once', async () => {
      for (const async of [false, true]) {
        const cb = jest.fn()
        await invoke('{{!throw new Error("failure")}}', {}, { async }, cb)
        expect(cb).toHaveBeenCalledTimes(1)
        expect(cb.mock.calls[0][0].message).toBe('failure')
      }
    })

    it('does not invoke a throwing callback twice', async () => {
      const error = new Error('callback failure')
      const cb = jest.fn(() => {
        throw error
      })
      expect(() => invoke(source, data, cb)).toThrow(error)
      expect(cb).toHaveBeenCalledTimes(1)
      cb.mockClear()
      await expect(invoke(source, data, { async: true }, cb)).rejects.toThrow(error)
      expect(cb).toHaveBeenCalledTimes(1)
    })

    it('rejects async rendering errors without a callback', async () => {
      await expect(invoke('{{!throw new Error("failure")}}', {}, { async: true })).rejects.toThrow(
        'failure'
      )
    })
  })
}

it('does not let data enable or poison the file cache', async () => {
  expect(await renderFile(filename, data)).toBe('Hi &lt;b&gt;Ben&lt;/b&gt;')
  expect(templates.get(filename)).toBeUndefined()
  expect(await renderFile(filename, data, { cache: true })).toBe('Hi &lt;b&gt;Ben&lt;/b&gt;')
  expect(templates.get(filename)).toBeTruthy()
  fs.writeFileSync(filename, 'different')
  expect(await renderFile(filename, { name: '<i>Ada</i>' }, { cache: true })).toBe(
    'Hi &lt;i&gt;Ada&lt;/i&gt;'
  )
})

it('keeps the Express callback contract and supports a trusted wrapper', () => {
  const cb = jest.fn()
  __express(filename, data, cb)
  expect(cb).toHaveBeenCalledWith(null, 'Hi &lt;b&gt;Ben&lt;/b&gt;')
  const engine = (file: string, values: object, callback: CallbackFn) =>
    renderFile(file, values, { cache: true }, callback)
  engine(filename, data, cb)
  expect(templates.get(filename)).toBeTruthy()
})

it('keeps includes and layouts on trusted configuration', async () => {
  fs.writeFileSync(path.join(directory, 'partial.sqrl'), '{{it.name}}')
  fs.writeFileSync(path.join(directory, 'layout.sqrl'), '<main>{{it.name}}</main>')
  fs.writeFileSync(
    filename,
    '{{@includeFile("partial", it)/}}{{@extendsFile("layout", it)}}{{/extendsFile}}'
  )
  expect(await renderFile(filename, data)).toBe(
    '&lt;b&gt;Ben&lt;/b&gt;<main>&lt;b&gt;Ben&lt;/b&gt;</main>'
  )
  expect(await renderFile(filename, data, { autoEscape: false })).toBe(
    '<b>Ben</b><main><b>Ben</b></main>'
  )
})

for (const async of [false, true]) {
  it('keeps useWith callback lookup outside render data (async=' + async + ')', async () => {
    const values = { name: '<b>Ben</b>', cb: 'ordinary data' }
    const options = { useWith: true, async }
    const text = 'Hi {{name}} {{cb}}'
    const expected = 'Hi &lt;b&gt;Ben&lt;/b&gt; ordinary data'
    fs.writeFileSync(filename, text)
    expect(await render(text, values, options)).toBe(expected)
    expect(await renderFile(filename, values, options)).toBe(expected)
    const direct = compile(text, options)
    for (const invoke of [
      (cb: CallbackFn) => render(text, values, options, cb),
      (cb: CallbackFn) => renderFile(filename, values, options, cb),
      (cb: CallbackFn) => direct(values, getConfig(options), cb)
    ]) {
      const cb = jest.fn()
      await invoke(cb)
      expect(cb).toHaveBeenCalledTimes(1)
      expect(cb).toHaveBeenCalledWith(null, expected)
    }
  })
}

it('does not read a data callback when delivering a compiled callback', () => {
  const values = { get cb (): never { throw new Error('data callback accessed') } }
  const cb = jest.fn()
  expect(compile('Hi', { useWith: true })(values, getConfig({ useWith: true }), cb)).toBe('Hi')
  expect(cb).toHaveBeenCalledWith(null, 'Hi')
})

it('supports custom return-based sync and async templates', async () => {
  for (const template of [() => 'custom', async () => 'custom']) {
    const cb = jest.fn()
    expect(await render(template, {})).toBe('custom')
    await render(template, {}, cb)
    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith(null, 'custom')
  }
  const cb = jest.fn()
  await render(async () => { throw new Error('custom failure') }, {}, cb)
  expect(cb).toHaveBeenCalledTimes(1)
  expect(cb.mock.calls[0][0].message).toBe('custom failure')
})
