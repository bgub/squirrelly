// express is set like: app.engine('html', require('squirrelly').renderFile)

import SqrlErr from './err'
import handleCallback from './render-callback'
import compile from './compile'
import { getConfig } from './config'
import { getPath, readFile, loadFile } from './file-utils'
import { promiseImpl } from './utils'

/* TYPES */

import { SqrlConfig, PartialConfig } from './config'
import { TemplateFunction } from './compile'

export type CallbackFn = (err: Error | null, str?: string) => void

interface FileOptions extends SqrlConfig {
  filename: string
}

interface DataObj {
  [key: string]: any
}

/* END TYPES */

/**
 * Get the template from a string or a file, either compiled on-the-fly or
 * read from cache (if enabled), and cache the template if needed.
 *
 * If `options.cache` is true, this function reads the file from
 * `options.filename` so it must be set prior to calling this function.
 *
 * @param {Options} options   compilation options
 * @return {(TemplateFunction|ClientFunction)}
 * Depending on the value of `options.client`, either type might be returned.
 * @static
 */

function handleCache (options: FileOptions): TemplateFunction {
  var filename = options.filename

  if (options.cache) {
    var func = options.storage.templates.get(filename)
    if (func) {
      return func
    } else {
      return loadFile(filename, options)
    }
  }

  return compile(readFile(filename), options)
}

/**
 * Try calling handleCache with the given options and data and call the
 * callback with the result. If an error occurs, call the callback with
 * the error. Used by renderFile().
 *
 * @param {Options} options    compilation options
 * @param {Object} data        template data
 * @param {RenderFileCallback} cb callback
 * @static
 */

function tryHandleCache (options: FileOptions, data: object, cb: CallbackFn) {
  var result
  if (!cb) {
    // No callback, try returning a promise
    if (typeof promiseImpl === 'function') {
      return new promiseImpl(function (resolve: Function, reject: Function) {
        try {
          result = handleCache(options)(data, options)
          resolve(result)
        } catch (err) {
          reject(err)
        }
      })
    } else {
      throw SqrlErr("Please provide a callback function, this env doesn't support Promises")
    }
  } else {
    return handleCallback(function () {
      return handleCache(options)(data, options)
    }, cb)
  }
}

/**
 * Get the template function.
 *
 * If `options.cache` is `true`, then the template is cached.
 *
 * @param {String}  path    path for the specified file
 * @param {Options} options compilation options
 * @return {(TemplateFunction|ClientFunction)}
 * Depending on the value of `options.client`, either type might be returned
 * @static
 */

function includeFile (path: string, options: SqrlConfig) {
  // the below creates a new options object, using the parent filepath of the old options object and the path
  var newFileOptions = getConfig({ filename: getPath(path, options) }, options)
  // TODO: make sure properties are currectly copied over
  return handleCache(newFileOptions as FileOptions)
}

function renderFile (
  filename: string,
  data: DataObj,
  configOrCb?: PartialConfig | CallbackFn,
  cb?: CallbackFn
) {
  if (typeof configOrCb === 'function') {
    cb = configOrCb
    configOrCb = undefined
  }

  var Config = getConfig(configOrCb || {}) as FileOptions
  Config.filename = filename

  return tryHandleCache(Config, data || {}, cb as CallbackFn)
}

export { includeFile, renderFile }
