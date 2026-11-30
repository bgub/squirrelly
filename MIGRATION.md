# Rendering API migration (unreleased)

This breaking change separates file-rendering data from engine configuration and
aligns callback conventions between `render` and `renderFile`.

## Move file options out of data

Before:

```js
Sqrl.renderFile(file, { name: 'Ben', async: true, cache: true }, callback)
```

After:

```js
Sqrl.renderFile(file, { name: 'Ben' }, { async: true, cache: true }, callback)
await Sqrl.renderFile(file, { name: 'Ben' }, { cache: true })
```

All configuration fields must move, including `autoEscape`, `async`, `cache`,
`views`, `root`, `tags`, `plugins`, `storage`, and `useWith`. Fields left in data
remain available to templates as ordinary values but no longer configure the
engine. Nested `data.options` and `data.settings` do not configure it either.
The filename argument always determines the file being rendered.

Explicit options override `Sqrl.defaultConfig`. Only application-controlled values
belong in either location. Templates, helpers, plugins, and executable options
must be trusted; Squirrelly is not a sandbox for untrusted templates.

## Matching argument conventions

Both APIs accept these forms:

```js
Sqrl.render(template, data, options, callback)
Sqrl.render(template, data, callback)
Sqrl.renderFile(file, data, options, callback)
Sqrl.renderFile(file, data, callback)
```

Options and callbacks are optional. `render` already accepted separate options;
existing calls using that form need no migration.

Previously, a callback passed to `render` was used only with `async: true`, and
had to be the fourth argument. Now callbacks work with both synchronous and
asynchronous templates, including in the third position:

```js
// Before: enable async mode to receive a callback.
Sqrl.render('Hi {{it.name}}', data, { async: true }, callback)

// After: a synchronous template can use a callback directly.
Sqrl.render('Hi {{it.name}}', data, callback)
```

Callbacks receive `(error, output)` and are invoked once on rendering success or
failure, including asynchronous rejection. Synchronous templates call back
synchronously; asynchronous templates call back after completion. Exceptions
thrown by callbacks propagate (or reject the async completion promise); they are
not reported by invoking the callback a second time. Do not rely on callback-form
return values for rendered output.

Without a callback, return behavior remains:

| API | Return/error behavior |
| --- | --- |
| `render` with default synchronous options | String; throws on rendering failure |
| `render` with `async: true` | Promise; rejects on rendering failure |
| `renderFile` | Promise; rejects on rendering failure |

When passing a custom template function to `render`, return its output as a string
or promise. The rendering API now delivers the callback itself instead of passing
it into the template function. Functions produced by `Sqrl.compile` already
return their output. Direct calls to compiled functions are unchanged.

For custom templates that previously called the supplied callback, return the
output instead:

```js
// Before
const template = (data, config, callback) => {
  const output = 'Hi ' + data.name
  callback(null, output)
  return output
}
Sqrl.render(template, { name: 'Ben' }, { async: true }, callback)

// After: the rendering API delivers the callback.
const template = (data, config) => 'Hi ' + data.name
Sqrl.render(template, { name: 'Ben' }, callback)

// Async custom templates return a promise; rejection reaches the callback.
const asyncTemplate = async (data, config) => await loadTrustedMarkup(data.id)
Sqrl.render(asyncTemplate, { id: 1 }, { async: true }, callback)
```

`TemplateFunction` now correctly returns `string | Promise<string>`. This also
corrects the return type of direct compiled-template calls and file helpers.
TypeScript callers that assumed every compiled template returned a string must
resolve or narrow that result (for example, `const html = await template(data,
config)`). Runtime return behavior is unchanged. Custom async functions are now
accepted by the public types as well as at runtime.

## Callback names with `useWith`

Previously, a data property named `cb` could shadow the generated callback lookup
when `useWith: true`, causing an error such as `cb is not a function`. Callback
delivery now occurs outside the `with` scope, including for direct compiled-template
calls. The data field remains accessible to template expressions:

```js
Sqrl.render('{{cb}}', { cb: 'ordinary data' }, { useWith: true }, callback)
// callback(null, 'ordinary data')
```

This fixes the callback-name collision, not every possible name collision inside
`with`. Existing internal names such as `c` and `tR` can still collide with data;
avoid `useWith` for arbitrary data objects and prefer explicit `it.field` access.

The `async` option still controls whether template code can use `await`; supplying
a callback does not enable it.

## Express

Default registration still works; `__express` remains an alias of `renderFile`:

```js
app.engine('sqrl', Sqrl.renderFile)
```

Express render locals, including `cache` and `settings`, no longer configure the
Squirrelly engine. To configure engine caching and include lookup, register a
wrapper that supplies trusted application settings separately:

```js
app.engine('sqrl', (filename, data, callback) => {
  Sqrl.renderFile(filename, data, {
    cache: app.enabled('view cache'),
    views: [].concat(app.get('views'))
  }, callback)
})
```

Do not spread request bodies, query parameters, or render locals into this options
object. Express's own view lookup cache and Squirrelly's compiled-template cache
are distinct. Includes and layouts inherit the engine configuration, not options
from the values passed to those templates.

Compiled templates are cached by filename (or `name` for string rendering), not
by all compilation options. Use consistent trusted options for each cache key;
clear `Sqrl.templates` with `reset()` when changing compilation settings or restart
the application on upgrade.

## Unchanged APIs

`compile`, `parse`, `compileToString`, `loadFile`, and direct compiled-template
calls keep their existing signatures. This change does not redesign their
configuration or return types.
