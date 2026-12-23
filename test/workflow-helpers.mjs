// Helpers for the tests that read a workflow as text. No test dependency parses
// YAML. The workflows of this repository have a fixed indentation: a job id has
// two spaces, a key of a job has four and a step has six.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ROOT } from './helpers.mjs';

export const WORKFLOWS = '.github/workflows';

export const readWorkflow = (file) => readFileSync(resolve(ROOT, WORKFLOWS, file), 'utf8');

/**
 * The text without the lines and the ends of lines that are a comment, and
 * without empty lines. A `#` inside a script must not follow a space.
 *
 * @param {string} text
 *
 * @return {string}
 */
export function withoutComments(text) {
  return text.split('\n')
    .map((line) => line.replace(/(^|\s+)#.*$/, ''))
    .filter((line) => line.trim())
    .join('\n') + '\n';
}

/**
 * The text of each job by its id, without comments.
 *
 * @param {string} workflow
 *
 * @return {Map<string, string>}
 */
export function jobsOf(workflow) {
  const code = withoutComments(workflow);

  return new Map(
    code.slice(code.indexOf('\njobs:\n') + '\njobs:\n'.length)
      .split(/^(?= {2}\S)/m)
      .map((text) => [ /^ {2}([\w-]+):\n/.exec(text)[1], text ])
  );
}

/**
 * The value of a key of the job itself, for example `needs`.
 *
 * @param {string} job
 * @param {string} key
 *
 * @return {string | undefined}
 */
export function jobKey(job, key) {
  return new RegExp(`^ {4}${key}: (.+)$`, 'm').exec(job)?.[1];
}

/**
 * The jobs that a job needs.
 *
 * @param {string} job
 *
 * @return {string[]}
 */
export function needsOf(job) {
  return (jobKey(job, 'needs') || '').replace(/^\[ | \]$/g, '').split(', ').filter(Boolean);
}

/**
 * The text of each step of a job.
 *
 * @param {string} job
 *
 * @return {string[]}
 */
export function stepsOf(job) {
  return job.split(/^(?= {6}- )/m).slice(1);
}

/**
 * The shell script of a step, or undefined for a step that uses an action.
 *
 * @param {string} step
 *
 * @return {string | undefined}
 */
export function scriptOf(step) {
  const [ , line ] = /^ {6}(?:- | {2})run: ([^|\n].*)$/m.exec(step) || [];
  const [ , lines ] = /^ {6}(?:- | {2})run: \|\n((?: {10}.*\n)+)/m.exec(step) || [];

  return line ?? lines?.replace(/^ {10}/gm, '');
}

/**
 * The entries of a block with the given indentation of its key, for example
 * `permissions` or `env`. A missing block has no entries.
 *
 * @param {string} text
 * @param {string} key
 * @param {number} indent
 *
 * @return {Record<string, string>}
 */
export function blockOf(text, key, indent) {
  const pattern = new RegExp(`^ {${indent}}${key}:\\n((?: {${indent + 2}}[\\w-]+: [^\\n]+\\n)+)`, 'm');
  const [ , entries ] = pattern.exec(text) || [];

  return Object.fromEntries(
    (entries || '').trim().split('\n').filter(Boolean).map((line) => line.trim().split(/: (.*)/s).slice(0, 2))
  );
}
