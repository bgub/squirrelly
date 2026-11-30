import { CallbackFn } from './file-handlers'

// Invoke the callback outside the try block so errors thrown by the callback
// propagate to the caller instead of causing a second callback invocation.
export default function handleCallback (render: () => string | Promise<string>, cb: CallbackFn): void | Promise<void> {
  var result
  try {
    result = render()
  } catch (err) {
    cb(err as Error)
    return
  }

  if (typeof result === 'string') {
    cb(null, result)
  } else {
    return result.then(
      function (value) {
        cb(null, value)
      },
      function (err: Error) {
        cb(err)
      }
    )
  }
}
