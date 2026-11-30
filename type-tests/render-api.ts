import { compile, getConfig, render, renderFile, templates } from '../src/index'
import { TemplateFunction } from '../src/compile'

const synchronous: TemplateFunction = () => 'hello'
const asynchronous: TemplateFunction = async () => 'hello'
render(synchronous, {})
render(asynchronous, {}, { async: true })
render(asynchronous, {}, (error, output) => {
  if (error) throw error
  if (output) output.toUpperCase()
})
renderFile('page.sqrl', {}, (error, output) => {
  if (error) throw error
  if (output) output.toUpperCase()
})
templates.define('asynchronous', asynchronous)
const result: string | Promise<string> = compile('hello', { async: true })({}, getConfig({}))
Promise.resolve(result).then(output => output.toUpperCase())
// @ts-expect-error Templates must return text or a promise of text.
render(() => 42, {})
